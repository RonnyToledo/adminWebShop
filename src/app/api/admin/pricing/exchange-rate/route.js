import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/server-auth";
import { getAdminClient } from "@/lib/server/supabase-admin";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

async function getAuthorizedAdmin() {
  const session = await getServerUser();
  const userId = session?.userId ?? session?.user?.id;
  const email = (session?.email ?? session?.user?.email ?? "").toLowerCase();
  if (!userId) return null;

  const adminClient = getAdminClient();
  const { data: profile } = await adminClient
    .from("user")
    .select("id,role,email")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.role !== "admin" && !ADMIN_EMAILS.includes(email)) return null;
  return { userId, adminClient };
}

export async function GET() {
  try {
    const auth = await getAuthorizedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const { data, error } = await auth.adminClient
      .from("platform_pricing_settings")
      .select("usd_to_cup_rate,updated_at")
      .eq("id", "default")
      .maybeSingle();

    if (error) throw error;
    return NextResponse.json({
      usd_to_cup_rate: data?.usd_to_cup_rate ?? null,
      updated_at: data?.updated_at ?? null,
    });
  } catch (error) {
    console.error("[admin/pricing/exchange-rate][GET]", error);
    return NextResponse.json({ error: "No se pudo consultar la tasa" }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const auth = await getAuthorizedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const body = await request.json();
    const rate = Number(body?.usd_to_cup_rate);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1_000_000) {
      return NextResponse.json(
        { error: "La tasa debe ser un número positivo válido" },
        { status: 400 },
      );
    }

    const { data, error } = await auth.adminClient
      .from("platform_pricing_settings")
      .upsert({
        id: "default",
        usd_to_cup_rate: rate,
        updated_by: auth.userId,
        updated_at: new Date().toISOString(),
      })
      .select("usd_to_cup_rate,updated_at")
      .single();

    if (error) throw error;
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    console.error("[admin/pricing/exchange-rate][PUT]", error);
    return NextResponse.json({ error: "No se pudo guardar la tasa" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const auth = await getAuthorizedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    const { error } = await auth.adminClient
      .from("platform_pricing_settings")
      .update({ usd_to_cup_rate: null, updated_by: auth.userId, updated_at: new Date().toISOString() })
      .eq("id", "default");
    if (error) throw error;
    return NextResponse.json({ ok: true, usd_to_cup_rate: null });
  } catch (error) {
    console.error("[admin/pricing/exchange-rate][DELETE]", error);
    return NextResponse.json({ error: "No se pudo desactivar la conversión" }, { status: 500 });
  }
}
