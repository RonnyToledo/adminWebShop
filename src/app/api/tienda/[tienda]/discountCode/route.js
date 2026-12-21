import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";
import { mapDiscountCode } from "@/lib/schema-compat";
import { resolveStoreAccess } from "@/lib/store-access";

// Tienda por defecto cuando la petición no indica una: el mismo contexto
// seleccionado que usa el panel (cookie validada contra la RPC), nunca "la
// primera membresía" ni "la más reciente".
async function activeStoreForUser(supabase, userId) {
  const access = await resolveStoreAccess(supabase, userId);
  return access.context?.store_id ?? null;
}

async function assertDiscountFeature(supabase, storeId) {
  const { data, error } = await supabase.rpc("store_has_feature", {
    p_store_id: storeId,
    p_feature_key: "discount_codes",
  });
  if (error) {
    console.error("[discount-codes] Could not verify plan feature:", error);
    return NextResponse.json({ message: "No se pudo verificar el plan de la tienda." }, { status: 503 });
  }
  if (data !== true) {
    return NextResponse.json({ message: "Los códigos de descuento no están incluidos en el plan activo." }, { status: 403 });
  }
  return null;
}

export async function GET(request) {
  let supabase;
  let user;
  try {
    ({ supabase, user } = await requireRouteUser());
  } catch {
    return NextResponse.json({ message: "No autenticado" }, { status: 401 });
  }

  const targetStore = new URL(request.url).searchParams.get("storeId");
  const storeId = targetStore ?? (await activeStoreForUser(supabase, user.id));
  if (!storeId) {
    return NextResponse.json([], { status: 200 });
  }

  const access = await requireStoreAccess(supabase, user.id, storeId, "read");
  if (!access.granted) {
    return NextResponse.json({ message: access.message }, { status: access.status });
  }
  const featureResponse = await assertDiscountFeature(supabase, storeId);
  if (featureResponse) return featureResponse;

  const { data, error } = await supabase
    .from("discount_codes")
    .select("*")
    .eq("store_id", storeId);

  if (error) {
    console.error(error);
    return NextResponse.json(
      { message: "No se pudieron cargar los códigos" },
      { status: 500 },
    );
  }
  return NextResponse.json((data ?? []).map(mapDiscountCode));
}

export async function POST(request) {
  let supabase;
  let user;
  try {
    ({ supabase, user } = await requireRouteUser());
  } catch {
    return NextResponse.json({ message: "No autenticado" }, { status: 401 });
  }

  const data1 = await request.formData();
  const storeId = String(data1.get("uid") ?? "");
  if (!storeId) {
    return NextResponse.json({ message: "Falta storeID" }, { status: 400 });
  }

  const access = await requireStoreAccess(supabase, user.id, storeId, "write");
  if (!access.granted) {
    return NextResponse.json({ message: access.message }, { status: access.status });
  }
  const featureResponse = await assertDiscountFeature(supabase, storeId);
  if (featureResponse) return featureResponse;

  const { data: codeDiscount, error1 } = await supabase
    .from("discount_codes")
    .select("id")
    .eq("store_id", storeId);
  if (error1) {
    console.error(error1);
    return NextResponse.json(
      { message: "No se pudieron cargar los códigos" },
      { status: 500 },
    );
  }

  const arrayOfNumbers = (codeDiscount ?? []).map((obj) => obj.id);
  const { data, error } = await supabase
    .from("discount_codes")
    .insert([
      {
        id: findFirstMissingValue(arrayOfNumbers),
        code: data1.get("code"),
        discount: Number(data1.get("discount")),
        expires_at: new Date(String(data1.get("expiresAt"))),
        store_id: storeId,
      },
    ])
    .select();

  if (error) {
    console.error(error);
    return NextResponse.json(
      { message: "No se pudo crear el código" },
      { status: 500 },
    );
  }
  return NextResponse.json((data ?? []).map(mapDiscountCode));
}

export async function DELETE(request) {
  let supabase;
  let user;
  try {
    ({ supabase, user } = await requireRouteUser());
  } catch {
    return NextResponse.json({ message: "No autenticado" }, { status: 401 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ message: "Falta el id del código" }, { status: 400 });
  }

  const { data: codeRow, error: findError } = await supabase
    .from("discount_codes")
    .select("id, store_id")
    .eq("id", id)
    .maybeSingle();

  if (findError || !codeRow) {
    return NextResponse.json({ message: "Código no encontrado" }, { status: 404 });
  }

  const access = await requireStoreAccess(
    supabase,
    user.id,
    codeRow.store_id,
    "write",
  );
  if (!access.granted) {
    return NextResponse.json({ message: access.message }, { status: access.status });
  }
  const featureResponse = await assertDiscountFeature(supabase, codeRow.store_id);
  if (featureResponse) return featureResponse;

  const { error } = await supabase.from("discount_codes").delete().eq("id", id);
  if (error) {
    console.error(error);
    return NextResponse.json({ message: "No se pudo eliminar el código" }, { status: 500 });
  }
  return NextResponse.json({ message: "Código eliminado" });
}

function findFirstMissingValue(arr) {
  let i = 0;
  while (true) {
    if (!arr.includes(i)) {
      return i;
    }
    i++;
  }
}
