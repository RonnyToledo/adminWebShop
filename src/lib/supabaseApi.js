"use server";

import { cache } from "react";
import { cookies } from "next/headers";
import { createServerSupabase } from "@/lib/supabase-server";
import { fetchOrderDetailView, fetchOrderViews } from "@/lib/orders-queries";
import { orderToLegacyShape } from "@/lib/orders-adapter";
import { OrderProducts } from "@/utils/products";
import { fetchGAData } from "@/lib/ga-utils";
import { can } from "@/lib/permissions";
import { calcularGranosClientes } from "@/utils/granos";
import {
  mapNotification,
  mapProduct,
  mapStore,
  parseJsonValue,
} from "@/lib/schema-compat";
import {
  SELECTED_STORE_COOKIE,
  SELECTED_STORE_COOKIE_MAX_AGE,
} from "@/lib/store-context";
import {
  loadStoreContexts,
  resolveStoreAccess,
} from "@/lib/store-access";

async function getServerSupabase() {
  return createServerSupabase();
}

// Reutiliza el contexto de tienda entre layout y page durante este render.
// React cache no persiste entre peticiones ni mezcla datos de usuarios.
const getCachedStoreAccess = cache(async (userId) => {
  const supabase = await getServerSupabase();
  return resolveStoreAccess(supabase, userId);
});

// Pedidos para paneles: se leen de `orders` + tablas hijas y se proyectan al
// formato que ya consumen Ventas/Home. No se toca la tabla heredada `Events`.
async function loadOrderViews(supabase, storeId, { to = 9999 } = {}) {
  try {
    return {
      orders: await fetchOrderViews(supabase, storeId, { from: 0, to }),
      error: null,
    };
  } catch (error) {
    return { orders: [], error };
  }
}

// Inicio solo necesita los campos de cabecera para sus métricas, actividad y
// fidelización. No debe cargar order_items, shipping ni payments de todo el
// histórico; el detalle completo se consulta únicamente al abrir un pedido.
async function loadDashboardOrderViews(supabase, storeId) {
  const { data, error } = await supabase
    .from("orders")
    .select("id, store_id, external_order_id, legacy_event_id, event_type, is_seen, status, customer_name, customer_phone, created_at, updated_at, description, buyer_user_id, total, currency, discount_amount, order_code, legacy_desc, item_count, source, shipping_cost, shipping_address, fulfillment_location, shipping_zone, payment_method")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []).map((order) => orderToLegacyShape(order));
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

// ─────────────────────────────────────────────────────────────────────────────
// Resolvedor central de accesos multi-tienda (ver lib/store-access.js).
// ─────────────────────────────────────────────────────────────────────────────

function accessResult(access) {
  return {
    has_store_access: Boolean(access.context),
    available_store_contexts: access.contexts,
    selected_store_context: access.context,
    needs_store_selection: access.needsSelection,
    store_role: access.context?.store_role ?? null,
    access_source: access.accessSource ?? null,
    store_active: access.context?.store_active ?? null,
  };
}

// Cambia la tienda de trabajo. No se confía en el store_id enviado por el
// navegador: primero se valida que exista entre los contextos habilitados.
export async function setSelectedStoreContext(storeId) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, error: "Sesión no válida." };
  }

  const { contexts, error } = await loadStoreContexts(supabase, user.id);
  if (error) {
    return { ok: false, error: "No se pudieron validar tus tiendas." };
  }

  const context = contexts.find(
    (item) => item.store_id === String(storeId) && item.access_enabled,
  );

  if (!context) {
    return { ok: false, error: "No tienes acceso a esa tienda." };
  }

  const cookieStore = await cookies();
  cookieStore.set(SELECTED_STORE_COOKIE, context.store_id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SELECTED_STORE_COOKIE_MAX_AGE,
  });

  return { ok: true, context, contexts };
}

const getCachedStoreShellData = cache(async (userId) => {
  const supabase = await getServerSupabase();
  const [{ data: user, error: userError }, access] = await Promise.all([
    supabase.from("user").select("*").eq("id", userId).maybeSingle(),
    getCachedStoreAccess(userId),
  ]);

  if (userError) return { data: null, error: userError };
  if (access.error) return { data: null, error: access.error };

  const selectedContext = access.context;

  if (!selectedContext) {
    return {
      data: {
        user,
        store: null,
        server_now: new Date().toISOString(),
        ...accessResult(access),
      },
      error: null,
    };
  }

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, name, editor_id, plan_id, plan_expires_at, stock_enabled, marketing, timezone_name, monedas(*)",
    )
    .eq("id_uuid", selectedContext.store_id)
    .single();

  if (storeError) return { data: null, error: storeError };

  return {
    data: {
      user,
      store: mapStore(store),
      server_now: new Date().toISOString(),
      ...accessResult(access),
      // Solo el propietario titular (stores.editor_id) puede moderar opiniones.
      is_store_owner:
        selectedContext.access_source === "owner" &&
        String(store.editor_id ?? "") === String(userId),
    },
    error: null,
  };
});

export async function fetchStoreShellData(userId) {
  return getCachedStoreShellData(userId);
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

export async function fetchOrdersData(userId) {
  const access = await getCachedStoreAccess(userId);
  if (access.error) return { data: null, error: access.error };
  if (!access.context) return { data: { orders: [] }, error: null };

  const supabase = await getServerSupabase();
  try {
    const orders = await fetchOrderViews(supabase, access.context.store_id, {
      from: 0,
      to: 19,
    });
    return {
      data: {
        orders,
        hasMore: orders.length === 20,
        ...accessResult(access),
      },
      error: null,
    };
  } catch (error) {
    return { data: null, error };
  }
}
export async function fetchProductsData(userId) {
  const supabase = await getServerSupabase();
  const access = await getCachedStoreAccess(userId);
  if (access.error) return { data: null, error: access.error };
  if (!access.context) return { data: { store: null }, error: null };

  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, categorias:categories(*), Products:products(*, coment:product_comments(*), product_variants(*, quantity_discounts(*)))",
    )
    .eq("id_uuid", access.context.store_id)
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
      ...accessResult(access),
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

export async function fetchEventsData(userId) {
  const shell = await fetchStoreShellData(userId);
  if (shell.error || !shell.data?.store?.UUID) return shell;
  const supabase = await getServerSupabase();
  const { data: events, error } = await supabase
    .from("events")
    .select("*")
    .eq("store_id", shell.data.store.UUID)
    .order("starts_at", { ascending: true });
  if (error) return { data: null, error };
  return {
    data: { ...shell.data, store: { ...shell.data.store, events: events ?? [] } },
    error: null,
  };
}

export async function fetchAnalyticsData(userId) {
  const supabase = await getServerSupabase();
  const access = await getCachedStoreAccess(userId);
  if (access.error) return { data: null, error: access.error };
  if (!access.context) return { data: { store: null }, error: null };
  const { data: store, error } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, categorias:categories(*), Products:products(product_id, title, created_at, visitas)",
    )
    .eq("id_uuid", access.context.store_id)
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
      ...accessResult(access),
    },
    error: null,
  };
}

async function fetchStoreDomainData(userId, select) {
  const supabase = await getServerSupabase();
  const access = await getCachedStoreAccess(userId);
  if (access.error) return { data: null, error: access.error };
  if (!access.context) return { data: { store: null }, error: null };

  const { data: store, error } = await supabase
    .from("stores")
    .select(select)
    .eq("id_uuid", access.context.store_id)
    .single();
  if (error) return { data: null, error };

  return {
    data: {
      store: normalizeStoreData(store),
      ...accessResult(access),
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
  const normalized = { ...mapped };

  const hasCountrySource =
    Object.prototype.hasOwnProperty.call(store, "country_code") ||
    Object.prototype.hasOwnProperty.call(store, "country") ||
    Object.prototype.hasOwnProperty.call(store, "regions");
  if (hasCountrySource) {
    normalized.country =
      relatedCountry?.code ??
      store.regions?.country_code ??
      store.country ??
      mapped.country ??
      "";
    normalized.country_name = relatedCountry?.name ?? mapped.country_name ?? null;
  }

  if (
    Object.prototype.hasOwnProperty.call(mapped, "envios") ||
    Object.prototype.hasOwnProperty.call(store, "shipping_config") ||
    Object.prototype.hasOwnProperty.call(store, "envios")
  ) {
    normalized.envios = safeJsonParse(mapped.envios, []);
  }

  return normalized;
}

export async function fetchConfigurationData(userId, view = "all") {
  // Cada subruta recibe solo sus campos editables y las relaciones necesarias.
  // La vista legacy "all" conserva el contrato amplio anterior.
  const selects = {
    general:
      "id_uuid, slug, name, active, description, history, banner_url, poster_url",
    business:
      "id_uuid, slug, name, active, local_enabled, phone, email, address, municipality, region_code, country_code, location, cart_enabled, stock_enabled, delivery_enabled, accept_orders_when_closed, regions(country_code,region_code,countries(code,name))",
    schedule: "id_uuid, slug, name, active, horarios(*)",
    payments: "id_uuid, slug, name, active, monedas(*)",
    all:
      "*, regions(country_code,region_code,countries(code,name)), categorias:categories(*), horarios(*), monedas(*), Products:products(product_id, default_currency_id, visible)",
  };
  const select = selects[view] ?? selects.all;
  const result = await fetchStoreDomainData(userId, select);
  if (result.error || !result.data?.store) return result;

  return {
    data: {
      ...result.data,
      ...(view === "all" ? { products: result.data.store.Products ?? [] } : {}),
    },
    error: null,
  };
}

export async function fetchThemeData(userId) {
  return fetchStoreDomainData(
    userId,
    "id_uuid, slug, color, color_automatic, catalog_layout, minimalist, show_news, hide_category_bar",
  );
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
    "id_uuid, slug, name, plan_id, plan_expires_at, monedas(nombre,defecto)",
  );
  if (result.error || !result.data?.store) return result;

  const supabase = await getServerSupabase();
  const storeId = result.data.store.UUID;

  const [analyticsResult, gaResult] = await Promise.all([
    supabase.rpc("get_store_sales_dashboard", { p_store_id: storeId }),
    result.data.store.sitioweb
      ? fetchGAData(result.data.store.sitioweb).then(
          (data) => ({ data, error: null }),
          (error) => ({ data: null, error }),
        )
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (gaResult.error) {
    return {
      data: null,
      error:
        gaResult.error instanceof Error
          ? gaResult.error
          : new Error("No se pudieron cargar las analíticas de Google."),
    };
  }

  const missingAnalyticsRpc =
    analyticsResult.error &&
    (["PGRST202", "42883"].includes(analyticsResult.error.code) ||
      /get_store_sales_dashboard.*(not found|does not exist)|could not find the function/i.test(
        analyticsResult.error.message ?? "",
      ));

  if (!analyticsResult.error) {
    const {
      customerHistory = [],
      ...analytics
    } = analyticsResult.data ?? {};

    return {
      data: {
        ...result.data,
        ga: gaResult.data,
        analytics,
        clientes: calcularGranosClientes(customerHistory),
      },
      error: null,
    };
  }

  if (!missingAnalyticsRpc) {
    return { data: null, error: analyticsResult.error };
  }

  // Compatibilidad temporal: mientras la migración RPC no esté aplicada,
  // mantenemos el loader anterior para que la ruta no deje de funcionar.
  const [codeResult, orderViews] = await Promise.all([
    supabase
      .from("discount_codes")
      .select("code, visits")
      .eq("store_id", storeId),
    loadOrderViews(supabase, storeId, { to: 9999 }),
  ]);

  if (codeResult.error) return { data: null, error: codeResult.error };
  if (orderViews.error) return { data: null, error: orderViews.error };

  return {
    data: {
      ...result.data,
      ga: gaResult.data,
      orders: orderViews.orders,
      events: orderViews.orders,
      code: (codeResult.data ?? []).map((row) => ({
        ...row,
        visitas: row.visits ?? 0,
      })),
      clientes: calcularGranosClientes(orderViews.orders),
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

export async function fetchNotificationsData(userId) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .abortSignal(AbortSignal.timeout(8000));

  if (error) return { data: null, error };
  return { data: (data ?? []).map(mapNotification), error: null };
}

export async function fetchInventoryAuditData(userId) {
  const access = await getCachedStoreAccess(userId);
  if (access.error) return { data: null, error: access.error };
  if (!access.context) return { data: { audits: [] }, error: null };

  if (!can(access.context.store_role, "write")) {
    return { data: null, error: new Error("Tu rol no tiene permiso para realizar auditorías de inventario.") };
  }

  const supabase = await getServerSupabase();
  const storeId = access.context.store_id;
  const { data: featureEnabled, error: featureError } = await supabase.rpc(
    "inventory_store_has_feature",
    { p_store_id: storeId },
  );
  if (featureError) return { data: null, error: featureError };
  if (featureEnabled !== true) {
    return { data: { audits: [], featureEnabled: false }, error: null };
  }

  const { data: audits, error } = await supabase
    .from("inventory_audits")
    .select("id, status, created_by, created_at, started_at, completed_at, notes, items:inventory_audit_items(id, product_id, variant_id, product_title, variant_label, initial_stock, counted_stock, counted_at, expected_stock_at_count, difference_at_count, applied_delta, variant_missing)")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return { data: null, error };
  return {
    data: { audits: audits ?? [], featureEnabled: true },
    error: null,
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
  const orderViews = await loadDashboardOrderViews(supabase, result.data.store.UUID);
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
  const access = await getCachedStoreAccess(userId);
  if (access.error) return { data: null, error: access.error };
  if (!access.context) return { data: { store: null }, error: null };

  const [
    { data: store, error: storeError },
    { data: product, error: productError },
  ] = await Promise.all([
    supabase
      .from("stores")
      .select(
        "id_uuid, slug, categorias:categories(*), monedas(*), stock_enabled",
      )
      .eq("id_uuid", access.context.store_id)
      .single(),
    supabase
      .from("products")
      .select(
        "*, coment:product_comments(*), product_variants(*, quantity_discounts(*))",
      )
      .eq("store_id", access.context.store_id)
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
      ...accessResult(access),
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
  const access = await getCachedStoreAccess(userId);

  if (access.error) return { data: null, error: access.error };
  if (!access.context) {
    return { data: { store: null }, error: null };
  }

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select(
      "id_uuid, slug, categorias:categories(*), Products:products(category_id)",
    )
    .eq("id_uuid", access.context.store_id)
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
      ...accessResult(access),
    },
    error: null,
  };
}

export async function fetchStoreData(userId) {
  const supabase = await getServerSupabase();

  const [{ data: user, error: userError }, access] = await Promise.all([
    supabase.from("user").select("*").eq("id", userId).maybeSingle(),
    getCachedStoreAccess(userId),
  ]);

  if (userError) return { data: null, error: userError };
  if (access.error) return { data: null, error: access.error };

  if (!access.context) {
    return {
      data: {
        user,
        store: null,
        ...accessResult(access),
      },
      error: null,
    };
  }

  const { data: storeRow, error } = await supabase
    .from("stores")
    .select(STORE_FULL_SELECT)
    .eq("id_uuid", access.context.store_id)
    .single();

  if (error || !storeRow) return { data: null, error };

  const store = mapStore(storeRow);
  const orderViews = await loadOrderViews(supabase, access.context.store_id, { to: 9999 });
  if (orderViews.error) return { data: null, error: orderViews.error };

  return {
    data: {
      user,
      store,
      orders: orderViews.orders,
      events: orderViews.orders,
      ...accessResult(access),
      is_store_owner:
        access.context.access_source === "owner" &&
        String(store.Editor ?? "") === String(userId),
    },
    error: null,
  };
}

export async function fetchStoreAccessData(userId) {
  const supabase = await getServerSupabase();

  const [{ data: user, error: userError }, access] = await Promise.all([
    supabase.from("user").select("*").eq("id", userId).maybeSingle(),
    getCachedStoreAccess(userId),
  ]);

  if (userError) return { data: null, error: userError };
  if (access.error) return { data: null, error: access.error };

  return {
    data: {
      user,
      contexts: access.contexts,
      store_id: access.context?.store_id ?? null,
      store_role: access.context?.store_role ?? null,
      access_source: access.context?.access_source ?? null,
      store_active: access.context?.store_active ?? null,
      membership_active: access.context?.membership_active ?? null,
      needs_selection: access.needsSelection,
      has_store_access: Boolean(access.context),
    },
    error: null,
  };
}
