// app/api/admin/planes/route.js
// ─── Activa un plan para una tienda (uso interno del admin) ──────────────────
// GET  /api/admin/planes  → lista de todas las tiendas con su plan
// POST /api/admin/planes  { sitio_uuid, plan, notas? }

import { getServerUser } from "@/lib/server-auth"; // ← ya no importamos supa.js
import { NextResponse } from "next/server";
import { createRouteSupabase } from "@/lib/route-handler-auth";

const PLANES_VALIDOS = ["trial", "starter", "growth", "pro", "business"];

async function checkIsAdmin(userData, supabase) {
  if (!userData) return false;
  const userId = userData.userId ?? userData.user?.id ?? null;
  if (!userId || !supabase) return false;
  const { data, error } = await supabase
    .from("user")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.error("[GET /api/admin/planes] No se pudo comprobar el rol:", error);
    return false;
  }
  return data?.role === "admin";
}

// ── GET: dashboard de planes ──────────────────────────────────────────────────
export async function GET() {
  const userData = await getServerUser();
  const supabase = await createRouteSupabase();
  if (!(await checkIsAdmin(userData, supabase))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const [storesResult, pricesResult] = await Promise.all([
    supabase
      .from("plan_status")
      .select("*")
      .order("dias_restantes", { ascending: true, nullsFirst: false }),
    supabase
      .from("plan_prices")
      .select(
        "plan_id, billing_period, currency_code, amount, duration_days, discount_percent",
      )
      .eq("currency_code", "USD")
      .eq("is_active", true),
  ]);

  const error = storesResult.error ?? pricesResult.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    data: storesResult.data,
    prices: pricesResult.data ?? [],
  });
}

// ── POST: activar plan para una tienda ────────────────────────────────────────
export async function POST(request) {
  const userData = await getServerUser();
  const supabase = await createRouteSupabase();
  if (!(await checkIsAdmin(userData, supabase))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body?.sitio_uuid || !body?.plan) {
    return NextResponse.json(
      { error: "Faltan campos: sitio_uuid, plan" },
      { status: 400 },
    );
  }

  if (!PLANES_VALIDOS.includes(body.plan)) {
    return NextResponse.json(
      { error: `Plan inválido. Debe ser: ${PLANES_VALIDOS.join(", ")}` },
      { status: 400 },
    );
  }

  if (body.plan === "trial") {
    return NextResponse.json(
      {
        error:
          "La prueba gratuita se solicita una sola vez desde Welcome al crear la tienda.",
      },
      { status: 400 },
    );
  }

  const billingPeriod =
    body.plan === "trial" ? "trial" : body.billing_period;
  if (
    (body.plan === "trial" && body.billing_period !== "trial") ||
    (body.plan !== "trial" &&
      !["monthly", "yearly"].includes(billingPeriod))
  ) {
    return NextResponse.json(
      { error: "Selecciona un período válido para el plan." },
      { status: 400 },
    );
  }

  const { data, error } = await supabase.rpc(
    "admin_activate_store_subscription",
    {
      p_store_id: body.sitio_uuid,
      p_plan_id: body.plan,
      p_billing_period: billingPeriod,
      p_notes: body.notas || null,
    },
  );

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, data });
}
