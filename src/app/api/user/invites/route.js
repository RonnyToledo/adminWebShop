// api/user/invites/route.js
// Buzón de invitaciones del usuario actual (invitaciones recibidas, pendientes).
// Flujo: owner invita → filas team_invites con email del invitado y status 'pending'
//        → aquí el invitado las lee (security definer) y las acepta/declina.
import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";

function err(msg, status = 400) {
  return NextResponse.json({ error: true, message: msg }, { status });
}

export async function GET() {
  try {
    const { supabase } = await requireRouteUser();

    // Seguridad definer en BD: devuelve filas propias y nombre de la tienda.
    const { data, error } = await supabase.rpc("get_my_team_invites");
    if (error) {
      // RPC no instalado o fallo transitorio: la UI cae en "sin invitaciones".
      console.warn("[user/invites] get_my_team_invites error:", error.message);
      return NextResponse.json({ invites: [] });
    }

    const invites = (data ?? []).map((row) => ({
      id: Number(row.id),
      store_id: row.store_id,
      store_name: row.store_name ?? "Tienda",
      email: row.email,
      role: row.role,
      status: row.status,
      created_at: row.created_at,
    }));

    return NextResponse.json({ invites });
  } catch (e) {
    return err(e.message || "Error interno", 500);
  }
}

export async function POST(request) {
  try {
    const { supabase } = await requireRouteUser();
    const body = await request.json();

    const action = String(body?.action ?? "").trim().toLowerCase();
    const id = Number(body?.id);

    if (!Number.isInteger(id) || id <= 0) {
      return err("El id de la invitación es requerido");
    }
    if (action !== "accept" && action !== "decline") {
      return err("Acción inválida. Use 'accept' o 'decline'.");
    }

    if (action === "accept") {
      const { data, error } = await supabase.rpc("accept_team_invite", {
        p_invite_id: id,
      });
      if (error) return err(error.message, 400);
      return NextResponse.json({
        message: "Invitación aceptada. Ya eres parte del equipo.",
        store_id: data,
      });
    }

    const { error } = await supabase.rpc("decline_team_invite", {
      p_invite_id: id,
    });
    if (error) return err(error.message, 400);
    return NextResponse.json({ message: "Invitación rechazada correctamente." });
  } catch (e) {
    return err(e.message || "Error interno", 500);
  }
}
