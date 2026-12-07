"use server";

import { createServerSupabase } from "@/lib/supabase-server";
import { fetchOrderDetailView, fetchOrderViews } from "@/lib/orders-queries";
import { OrderProducts } from "@/utils/products";
import { fetchGAData } from "@/lib/ga-utils";
import {
  mapProduct,
  mapStore,
  parseJsonValue,
} from "@/lib/schema-compat";

async function getServerSupabase() {
  return createServerSupabase();
}

// Pedidos para paneles: se leen de `orders` + tablas hijas y se proyectan al
// formato que ya consumen Ventas/Home. No se toca la tabla heredada `Events`.
async function loadOrderViews(supabase, storeId) {
  try {
    return {
      orders: await fetchOrderViews(supabase, storeId, { from: 0, to: 9999 }),
      error: null,
    };
  } catch (error) {
    return { orders: [], error };
  }
}

// Selección completa de tienda con sus relaciones en el esquema normalizado.
// Las relaciones se aliasan a los nombres que ya consume la UI.
const STORE_FULL_SELECT = `
  *,
  regions(country_code,region_code,countries(code,name)),
  horarios(*),
  categorias:categories(*),
  Products:products(*, coment:product_comments(*), product_variants(*, quantity_discounts(*))),
  codeDiscount:discount_codes(*),
  monedas(*),
  blogs(*)
`;

// Selección determinista de la tienda del usuario. Antes se usaba
// .maybeSingle() directamente: con más de una tienda (multi-tienda),
// PostgREST devuelve error "multiple rows" y el panel completo falla.
// Con order+limit(1) la resolución es estable: la membresía/tienda
// más reciente gana.
function latestMembership(supabase, userId) {
  return supabase
    .from("store_members")
    .select("store_role, store_id")
    .eq("user_id", userId)
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
}

function latestLegacyStore(supabase, userId) {
  return supabase
    .from("stores")
    .select("id_uuid")
    .eq("editor_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
}

async function getStoreAccess(supabase, userId) {
  const { data: membership, error: memberError } =
    await latestMembership(supabase, userId);

  if (memberError) return { membership: null, memberError };

  if (membership) return { membership, memberError: null };

  const { data: legacyStore, error: legacyError } =
    await latestLegacyStore(supabase, userId);

  if (legacyError) return { membership: null, memberError: legacyError };

  return {
    membership: legacyStore
      ? { store_id: legacyStore.id_uuid, store_role: "owner" }
      : null,
    memberError: null,
  };
}

export async function fetchStoreShellData(userId) {
  const supabase = await getServerSupabase();
  const [{ data: user, error: userError }, access] = await Promise.all([
    supabase.from("user").select("*").eq("id", userId).maybeSingle(),
    getStoreAccess(supabase, userId),
  ]);

  if (userError) return { data: null, error: userError };
  if (access.memberError) return { data: null, error: access.memberError };
  if (!access.membership) {
    return { data: { user, store: null, store_role: null }, error: null };
  }

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, name, plan_id, plan_expires_at, stock_enabled, marketing, monedas(*)",
    )
    .eq("id_uuid", access.membership.store_id)
    .single();

  if (storeError) return { data: null, error: storeError };

  return {
    data: {
      user,
      store: mapStore(store),
      store_role: access.membership.store_role,
    },
    error: null,
  };
}

export async function fetchPlanData(userId) {
  const shell = await fetchStoreShellData(userId);
  if (shell.error || !shell.data?.store?.UUID) return shell;

  const supabase = await getServerSupabase();
  const [{ count, error }, subscriptionResult] = await Promise.all([
    supabase
    .from("products")
    .select("product_id", { count: "exact", head: true })
      .eq("store_id", shell.data.store.UUID),
    supabase
      .from("store_subscriptions")
      .select(
        "id, plan_id, billing_period, status, starts_at, expires_at, price_amount, currency_code",
      )
      .eq("store_id", shell.data.store.UUID)
      .in("status", ["active", "trial"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (error) return { data: null, error };
  if (subscriptionResult.error) {
    console.error(
      "[fetchPlanData] No se pudo leer la suscripción normalizada:",
      subscriptionResult.error,
    );
  }

  return {
    data: {
      ...shell.data,
      productCount: count ?? 0,
      subscription: subscriptionResult.data ?? null,
      subscriptionError: subscriptionResult.error?.message ?? null,
    },
    error: null,
  };
}

export async function fetchProductsData(userId) {
  const supabase = await getServerSupabase();
  const access = await getStoreAccess(supabase, userId);
  if (access.memberError) return { data: null, error: access.memberError };
  if (!access.membership) return { data: { store: null }, error: null };

  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, categorias:categories(*), Products:products(*, coment:product_comments(*), product_variants(*, quantity_discounts(*)))",
    )
    .eq("id_uuid", access.membership.store_id)
    .single();
  if (error) return { data: null, error };

  const mapped = mapStore(store);
  const categories = [...(mapped.categorias ?? [])].sort(
    (first, second) => (first.order ?? 0) - (second.order ?? 0),
  );
  const products = OrderProducts(
    [...(mapped.Products ?? [])].sort(
      (first, second) => (first.order ?? 0) - (second.order ?? 0),
    ),
    categories,
  ).map((product) => ({
    ...product,
    visitas: product.visitas ?? 0,
    caracteristicas: safeJsonParse(product?.caracteristicas, []),
  }));

  return {
    data: {
      store: {
        UUID: mapped.UUID,
        sitioweb: mapped.sitioweb,
        categoria: categories,
      },
      products,
      store_role: access.membership.store_role,
    },
    error: null,
  };
}

export async function fetchDiscountData(userId) {
  const shell = await fetchStoreShellData(userId);
  if (shell.error || !shell.data?.store?.UUID) return shell;
  const supabase = await getServerSupabase();
  const { data: code, error } = await supabase
    .from("discount_codes")
    .select("*")
    .eq("store_id", shell.data.store.UUID);
  if (error) return { data: null, error };
  return { data: { ...shell.data, code: code ?? [] }, error: null };
}

export async function fetchBlogData(userId) {
  const shell = await fetchStoreShellData(userId);
  if (shell.error || !shell.data?.store?.UUID) return shell;
  const supabase = await getServerSupabase();
  const { data: blogs, error } = await supabase
    .from("blogs")
    .select("*")
    .eq("ui_store", shell.data.store.UUID)
    .order("created_at", { ascending: false });
  if (error) return { data: null, error };
  return {
    data: { ...shell.data, store: { ...shell.data.store, blogs: blogs ?? [] } },
    error: null,
  };
}

export async function fetchAnalyticsData(userId) {
  const supabase = await getServerSupabase();
  const access = await getStoreAccess(supabase, userId);
  if (access.memberError) return { data: null, error: access.memberError };
  if (!access.membership) return { data: { store: null }, error: null };
  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, categorias:categories(*), Products:products(product_id, title, created_at, visitas)",
    )
    .eq("id_uuid", access.membership.store_id)
    .single();
  if (error) return { data: null, error };
  const mapped = mapStore(store);
  let ga = null;
  if (mapped.sitioweb) {
    try {
      ga = await fetchGAData(mapped.sitioweb);
    } catch (error) {
      return {
        data: null,
        error:
          error instanceof Error
            ? error
            : new Error("No se pudieron cargar las analíticas de Google."),
      };
    }
  }
  return {
    data: {
      store: {
        UUID: mapped.UUID,
        sitioweb: mapped.sitioweb,
        categoria: mapped.categorias ?? [],
      },
      products: mapped.Products ?? [],
      ga,
      store_role: access.membership.store_role,
    },
    error: null,
  };
}

async function fetchStoreDomainData(userId, select) {
  const supabase = await getServerSupabase();
  const access = await getStoreAccess(supabase, userId);
  if (access.memberError) return { data: null, error: access.memberError };
  if (!access.membership) return { data: { store: null }, error: null };

  const { data: store, error } = await supabase
    .from("stores")
    .select(select)
    .eq("id_uuid", access.membership.store_id)
    .single();
  if (error) return { data: null, error };

  return {
    data: {
      store: normalizeStoreData(store),
      store_role: access.membership.store_role,
    },
    error: null,
  };
}

function normalizeStoreData(store) {
  if (!store) return store;
  const relatedCountry = Array.isArray(store.regions?.countries)
    ? store.regions.countries[0]
    : store.regions?.countries;
  const mapped = mapStore(store);
  return {
    ...mapped,
    country:
      relatedCountry?.code ??
      store.regions?.country_code ??
      store.country ??
      "",
    country_name: relatedCountry?.name ?? null,
    envios: safeJsonParse(mapped.envios, []),
  };
}

export async function fetchConfigurationData(userId) {
  const result = await fetchStoreDomainData(
    userId,
    "*, regions(country_code,region_code,countries(code,name)), categorias:categories(*), horarios(*), monedas(*), Products:products(product_id, default_currency_id, visible)",
  );
  if (result.error || !result.data?.store) return result;
  return {
    data: {
      ...result.data,
      products: result.data.store.Products ?? [],
    },
    error: null,
  };
}

export async function fetchThemeData(userId) {
  return fetchStoreDomainData(userId, "*");
}

export async function fetchSocialData(userId) {
  return fetchStoreDomainData(
    userId,
    "id_uuid, slug, email, phone, social_links, contacts",
  );
}

export async function fetchSalesData(userId) {
  const result = await fetchStoreDomainData(
    userId,
    "id_uuid, slug, name, plan_id, plan_expires_at",
  );
  if (result.error || !result.data?.store) return result;

  const supabase = await getServerSupabase();
  const [codeResult, gaResult, orderViews] = await Promise.all([
    supabase
      .from("discount_codes")
      .select("*")
      .eq("store_id", result.data.store.UUID)
      .then(({ data, error }) => ({ data, error })),
    result.data.store.sitioweb
      ? fetchGAData(result.data.store.sitioweb).then(
          (data) => ({ data, error: null }),
          (error) => ({ data: null, error }),
        )
      : Promise.resolve({ data: null, error: null }),
    loadOrderViews(supabase, result.data.store.UUID),
  ]);

  if (codeResult.error) return { data: null, error: codeResult.error };
  if (gaResult.error) {
    return {
      data: null,
      error:
        gaResult.error instanceof Error
          ? gaResult.error
          : new Error("No se pudieron cargar las analíticas de Google."),
    };
  }
  if (orderViews.error) return { data: null, error: orderViews.error };

  return {
    data: {
      ...result.data,
      ga: gaResult.data,
      orders: orderViews.orders,
      events: orderViews.orders,
      code: codeResult.data ?? [],
    },
    error: null,
  };
}

export async function fetchNewProductData(userId) {
  const result = await fetchStoreDomainData(
    userId,
    "id_uuid, slug, stock_enabled, categorias:categories(*), monedas(*)",
  );
  if (result.error || !result.data?.store) return result;

  return {
    ...result,
    data: {
      ...result.data,
      store: {
        ...result.data.store,
        categoria: result.data.store.categorias ?? [],
      },
    },
  };
}

export async function fetchDeliveryData(userId) {
  return fetchStoreDomainData(userId, "id_uuid, slug, name, shipping_config");
}

export async function fetchPremiumData(userId) {
  return fetchStoreDomainData(userId, "id_uuid, slug");
}

export async function fetchGuideData(userId) {
  return fetchStoreDomainData(userId, "id_uuid, slug, name");
}

export async function fetchDashboardData(userId) {
  const result = await fetchStoreDomainData(
    userId,
    "*, categorias:categories(*), horarios(*), monedas(*), Products:products(*, product_variants(*)), codeDiscount:discount_codes(*)",
  );
  if (result.error || !result.data?.store) return result;

  const supabase = await getServerSupabase();
  const orderViews = await loadOrderViews(supabase, result.data.store.UUID);
  if (orderViews.error) return { data: null, error: orderViews.error };
  let ga = null;
  if (result.data.store.sitioweb) {
    try {
      ga = await fetchGAData(result.data.store.sitioweb);
    } catch (error) {
      return {
        data: null,
        error:
          error instanceof Error
            ? error
            : new Error("No se pudieron cargar las analíticas de Google."),
      };
    }
  }

  return {
    data: {
      ...result.data,
      products: result.data.store.Products ?? [],
      orders: orderViews.orders,
      events: orderViews.orders,
      code: result.data.store.codeDiscount ?? [],
      ga,
    },
    error: null,
  };
}

export async function fetchProductSpecificData(userId, productId) {
  const supabase = await getServerSupabase();
  const access = await getStoreAccess(supabase, userId);
  if (access.memberError) return { data: null, error: access.memberError };
  if (!access.membership) return { data: { store: null }, error: null };

  const [
    { data: store, error: storeError },
    { data: product, error: productError },
  ] = await Promise.all([
    supabase
      .from("stores")
      .select(
        "id_uuid, slug, categorias:categories(*), monedas(*), stock_enabled",
      )
      .eq("id_uuid", access.membership.store_id)
      .single(),
    supabase
      .from("products")
      .select(
        "*, coment:product_comments(*), product_variants(*, quantity_discounts(*))",
      )
      .eq("store_id", access.membership.store_id)
      .eq("product_id", productId)
      .single(),
  ]);
  if (storeError) return { data: null, error: storeError };
  if (productError) return { data: null, error: productError };
  const mappedStore = mapStore(store);
  return {
    data: {
      store: { ...mappedStore, categoria: mappedStore.categorias ?? [] },
      products: [
        {
          ...mapProduct(product),
          caracteristicas: safeJsonParse(product.characteristics, []),
        },
      ],
      store_role: access.membership.store_role,
    },
    error: null,
  };
}

export async function fetchOrderSpecificData(userId, orderId) {
  const result = await fetchStoreDomainData(userId, "id_uuid, slug, name");
  if (result.error || !result.data?.store) return result;
  const supabase = await getServerSupabase();
  try {
    const order = await fetchOrderDetailView(
      supabase,
      result.data.store.UUID,
      orderId,
    );
    return { data: { ...result.data, order }, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export async function fetchCategorySpecificData(userId, categoryId) {
  const result = await fetchStoreDomainData(
    userId,
    "id_uuid, slug, categorias:categories(*)",
  );
  if (result.error || !result.data?.store) return result;
  return {
    data: {
      ...result.data,
      store: {
        ...result.data.store,
        categoria: (result.data.store.categorias ?? []).filter(
          (category) => String(category.id) === String(categoryId),
        ),
      },
    },
    error: null,
  };
}

function safeJsonParse(value, fallback = []) {
  return parseJsonValue(value, fallback);
}

export async function fetchCategoryData(userId) {
  const supabase = await getServerSupabase();
  const access = await getStoreAccess(supabase, userId);

  if (access.memberError) return { data: null, error: access.memberError };
  if (!access.membership) {
    return { data: { store: null, store_role: null }, error: null };
  }

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, categorias:categories(*), Products:products(category_id)",
    )
    .eq("id_uuid", access.membership.store_id)
    .single();

  if (storeError) return { data: null, error: storeError };

  const mapped = mapStore(store);
  const categories = [...(mapped.categorias ?? [])].sort(
    (first, second) => (first.order ?? 0) - (second.order ?? 0),
  );

  return {
    data: {
      store: { ...mapped, categoria: categories },
      products: mapped.Products ?? [],
      store_role: access.membership.store_role,
    },
    error: null,
  };
}

export async function fetchStoreData(userId) {
  const supabase = await getServerSupabase();

  const [
    { data: membership, error: memberError },
    { data: user, error: userError },
  ] = await Promise.all([
    latestMembership(supabase, userId),
    supabase.from("user").select("*").eq("id", userId).maybeSingle(),
  ]);

  if (memberError) return { data: null, error: memberError };
  if (userError) return { data: null, error: userError };

  if (!membership) {
    const { data: legacyStore, error: legacyError } =
      await latestLegacyStore(supabase, userId);

    if (legacyError || !legacyStore) {
      return {
        data: { user, store: null, store_role: null },
        error: legacyError,
      };
    }

    const { data: storeRow, error: storeError } = await supabase
      .from("stores")
      .select(STORE_FULL_SELECT)
      .eq("id_uuid", legacyStore.id_uuid)
      .single();

    if (storeError || !storeRow) {
      return {
        data: { user, store: null, store_role: null },
        error: storeError,
      };
    }

    const store = mapStore(storeRow);
    const orderViews = await loadOrderViews(supabase, store.UUID);
    if (orderViews.error) return { data: null, error: orderViews.error };

    return {
      data: {
        user,
        store,
        orders: orderViews.orders,
        events: orderViews.orders,
        store_role: "owner",
      },
      error: null,
    };
  }

  const { data: storeRow, error } = await supabase
    .from("stores")
    .select(STORE_FULL_SELECT)
    .eq("id_uuid", membership.store_id)
    .single();

  if (error || !storeRow) return { data: null, error };

  const store = mapStore(storeRow);
  const orderViews = await loadOrderViews(supabase, membership.store_id);
  if (orderViews.error) return { data: null, error: orderViews.error };

  return {
    data: {
      user,
      store,
      orders: orderViews.orders,
      events: orderViews.orders,
      store_role: membership.store_role,
    },
    error: null,
  };
}

export async function fetchStoreAccessData(userId) {
  const supabase = await getServerSupabase();

  const [
    { data: membership, error: memberError },
    { data: user, error: userError },
  ] = await Promise.all([
    latestMembership(supabase, userId),
    supabase.from("user").select("*").eq("id", userId).maybeSingle(),
  ]);

  if (memberError) return { data: null, error: memberError };
  if (userError) return { data: null, error: userError };

  if (membership) {
    return {
      data: {
        user,
        store_id: membership.store_id,
        store_role: membership.store_role,
      },
      error: null,
    };
  }

  const { data: legacyStore, error: legacyError } =
    await latestLegacyStore(supabase, userId);

  if (legacyError) {
    return {
      data: { user, store_id: null, store_role: null },
      error: legacyError,
    };
  }

  return {
    data: {
      user,
      store_id: legacyStore?.id_uuid ?? null,
      store_role: legacyStore?.id_uuid ? "owner" : null,
    },
    error: null,
  };
}
