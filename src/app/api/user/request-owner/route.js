import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";

function err(msg, status = 400) {
  return NextResponse.json({ error: true, message: msg }, { status });
}

function getRequestedBilling(planValue, periodValue) {
  const plan =
    planValue === "basico"
      ? "starter"
      : planValue === "anual"
        ? "pro"
        : planValue;
  const validPlans = ["trial", "starter", "growth", "pro", "business"];
  if (planValue != null && !validPlans.includes(plan)) {
    return { error: "El plan solicitado no es válido." };
  }
  if (planValue == null) {
    return periodValue == null
      ? { plan: null, period: null }
      : { error: "No se puede indicar periodicidad sin seleccionar un plan." };
  }

  const period =
    plan === "trial"
      ? "trial"
      : periodValue === "yearly" || planValue === "anual"
        ? "yearly"
        : periodValue == null || periodValue === "monthly"
          ? "monthly"
          : null;
  if (!period) {
    return { error: "La periodicidad del plan solicitado no es válida." };
  }
  return { plan, period };
}

/**
 * POST /api/user/request-owner
 *
 * Usuario solicita ser owner de una nueva tienda.
 * Sus datos se guardan en una tabla "owner_requests" para que admin los apruebe.
 *
 * Body:
 * {
 *   store_name: "Mi Tienda",
 *   store_type: "Cafetería",
 *   country: "Cuba",
 *   provincia: "La Habana",
 *   phone: "5352489105"
 * }
 */
export async function POST(request) {
  try {
    const { supabase, user } = await requireRouteUser();
    const body = await request.json();

    const { store_name, store_type, country, provincia, phone } = body;
    if (
      body.trial_requested !== undefined &&
      typeof body.trial_requested !== "boolean"
    ) {
      return err("La solicitud de prueba gratuita no es válida.");
    }
    const trialRequested = body.trial_requested === true;
    const requestedPlan =
      body.requested_plan ?? user.user_metadata?.requested_plan ?? null;
    const requestedPeriod =
      body.requested_billing_period ??
      user.user_metadata?.requested_billing_period ??
      null;
    const requestedBilling = getRequestedBilling(
      requestedPlan,
      requestedPeriod,
    );
    if (requestedBilling.error) return err(requestedBilling.error);

    if (!store_name || !store_type || !country || !provincia) {
      return err("Faltan campos: store_name, store_type, country, provincia");
    }

    // Verificar que el usuario no sea ya owner
    const { data: existingOwner, error: checkError } = await supabase
      .from("store_members")
      .select("store_id")
      .eq("user_id", user.id)
      .eq("store_role", "owner")
      .eq("active", true)
      .maybeSingle();

    if (checkError) return err(checkError.message, 500);
    if (existingOwner) {
      return err("Ya eres owner de una tienda. No puedes solicitar otra.", 403);
    }

    // Buscar solicitud pendiente
    const { data: pendingRequest, error: pendingError } = await supabase
      .from("owner_requests")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "pending")
      .maybeSingle();

    if (pendingError) return err(pendingError.message, 500);
    if (pendingRequest) {
      return err(
        "Ya tienes una solicitud pendiente. Espera a que sea revisada.",
        409,
      );
    }

    // Obtener email del usuario
    const { data: userData, error: userError } = await supabase
      .from("user")
      .select("email")
      .eq("id", user.id)
      .maybeSingle();

    if (userError) return err(userError.message, 500);

    // Crear solicitud
    const { data: newRequest, error: insertError } = await supabase
      .from("owner_requests")
      .insert({
        user_id: user.id,
        email: userData?.email,
        store_name,
        store_type,
        country,
        provincia,
        phone,
        requested_plan: requestedBilling.plan,
        requested_billing_period: requestedBilling.period,
        trial_requested: trialRequested,
        status: "pending",
        created_at: new Date().toISOString(),
      })
      .select();

    if (insertError) return err(insertError.message, 500);

    const requestId = newRequest?.[0]?.id;
    if (trialRequested) {
      const { error: reserveError } = await supabase.rpc(
        "reserve_owner_trial",
        { p_request_id: requestId },
      );
      if (reserveError) {
        const { error: cleanupError } = await supabase
          .from("owner_requests")
          .delete()
          .eq("id", requestId)
          .eq("user_id", user.id);
        if (cleanupError) {
          console.error(
            "[request-owner] No se pudo limpiar la solicitud sin trial:",
            cleanupError,
          );
        }
        return err(
          reserveError.message?.includes("ya fue solicitada")
            ? reserveError.message
            : "No se pudo reservar la prueba gratuita. Inténtalo nuevamente.",
          reserveError.code === "23505" ? 409 : 503,
        );
      }
    }

    // Auditar
    await supabase.from("audit_log").insert({
      user_id: user.id,
      action: "owner.requested",
      entity: "owner_requests",
      entity_id: requestId,
      payload: {
        store_name,
        store_type,
        country,
        provincia,
        requested_plan: requestedBilling.plan,
        requested_billing_period: requestedBilling.period,
        trial_requested: trialRequested,
      },
    });

    return NextResponse.json({
      message: "Solicitud enviada. Un administrador la revisará pronto.",
      request_id: requestId,
    });
  } catch (e) {
    return err(e.message, 500);
  }
}

/**
 * GET /api/user/request-owner
 *
 * Obtener el estado de la solicitud del usuario.
 */
export async function GET(request) {
  try {
    const { supabase, user } = await requireRouteUser();

    const [{ data: requests, error }, { data: trialClaim, error: trialError }] =
      await Promise.all([
        supabase
          .from("owner_requests")
          .select(
            "id, status, created_at, rejection_reason, requested_plan, requested_billing_period, trial_requested",
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("store_trial_claims")
          .select("owner_user_id")
          .eq("owner_user_id", user.id)
          .maybeSingle(),
      ]);

    if (error) return err(error.message, 500);
    if (trialError) {
      console.error(
        "[request-owner] No se pudo consultar la elegibilidad del trial:",
        trialError,
      );
    }

    return NextResponse.json({
      requests,
      trial_available: trialError ? null : !trialClaim,
      trial_status_error: trialError
        ? "No se pudo comprobar la elegibilidad de la prueba gratuita."
        : null,
    });
  } catch (e) {
    return err(e.message, 500);
  }
}
