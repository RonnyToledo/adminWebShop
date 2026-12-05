// Activa una suscripción para una tienda. Plan y periodicidad son dimensiones independientes.
import { getServerUser } from "@/lib/server-auth";
import { NextResponse } from "next/server";
import { createRouteSupabase } from "@/lib/route-handler-auth";

const ADMIN_EMAILS = [process.env.ADMIN_EMAIL].filter(Boolean);
const PLANES_VALIDOS = ["starter", "growth", "pro", "business"];
const PERIODOS_VALIDOS = ["monthly", "yearly"];

async function checkIsAdmin(userData, supabase) {
  if (!userData) return false;
  if (userData.email && ADMIN_EMAILS.includes(userData.email)) return true;
  const userId = userData.userId ?? userData.user?.id ?? null;
  if (!userId || !supabase) return false;
  const { data } = await supabase.from("user").select("role").eq("id", userId).maybeSingle();
  return data?.role === "admin";
}

export async function GET() {
  const userData = await getServerUser();
  const supabase = await createRouteSupabase();
  if (!(await checkIsAdmin(userData, supabase))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { data, error } = await supabase
    .from("plan_status")
    .select("*")
    .order("dias_restantes", { ascending: true, nullsFirst: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(request) {
  const userData = await getServerUser();
  const supabase = await createRouteSupabase();
  if (!(await checkIsAdmin(userData, supabase))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body?.sitio_uuid || !body?.plan) {
    return NextResponse.json({ error: "Faltan campos: sitio_uuid, plan" }, { status: 400 });
  }
  if (!PLANES_VALIDOS.includes(body.plan)) {
    return NextResponse.json({ error: `Plan inválido. Debe ser: ${PLANES_VALIDOS.join(", ")}` }, { status: 400 });
  }
  const billingPeriod = body.billing_period ?? "monthly";
  if (!PERIODOS_VALIDOS.includes(billingPeriod)) {
    return NextResponse.json({ error: "Periodicidad inválida. Usa monthly o yearly." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("activate_store_subscription", {
    p_store_uuid: body.sitio_uuid,
    p_plan_id: body.plan,
    p_billing_period: billingPeriod,
    p_admin_id: userData.userId ?? userData.user?.id,
    p_notes: body.notas || null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, data });
}
