// app/api/login/route.js
// ─── Auth Route Handler ───────────────────────────────────────────────────────
// GET    → usuario actual
// POST   → sign in
// PUT    → sign up
// DELETE → sign out

import { cookies } from "next/headers";
import { createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";
import { mapStore } from "@/lib/schema-compat";
import { resolveStoreAccess } from "@/lib/store-access";
import {
  buildAuthCallbackUrl,
  classifySignInError,
  isInvalidSessionError,
  isMissingSessionError,
  isTransientAuthError,
} from "@/lib/auth/auth-utils";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// ─── Respuestas de error tipadas ──────────────────────────────────────────────
const ERRORS = {
  NO_AUTH: { code: "NO_AUTH", message: "No autenticado", status: 401 },
  BAD_CREDENTIALS: {
    code: "BAD_CREDENTIALS",
    message: "Email o contraseña incorrectos",
    status: 401,
  },
  EMAIL_NOT_CONFIRMED: {
    code: "EMAIL_NOT_CONFIRMED",
    message: "Confirma tu correo para iniciar sesión.",
    status: 403,
  },
  ACCOUNT_DISABLED: {
    code: "ACCOUNT_DISABLED",
    message: "Esta cuenta está deshabilitada. Contacta con soporte.",
    status: 403,
  },
  AUTH_TEMPORARY_ERROR: {
    code: "AUTH_TEMPORARY_ERROR",
    message: "No se pudo conectar con el servicio de autenticación. Inténtalo de nuevo.",
    status: 503,
  },
  MISSING_FIELDS: {
    code: "MISSING_FIELDS",
    message: "Email y contraseña son requeridos",
    status: 400,
  },
  NO_STORE: {
    code: "NO_STORE",
    message: "El usuario no tiene una tienda asociada",
    status: 403,
  },
  STORE_INACTIVE: {
    code: "STORE_INACTIVE",
    message: "La tienda está desactivada",
    status: 403,
  },
  PLAN_VENCIDO: {
    code: "PLAN_VENCIDO",
    message: "El plan ha vencido. Contacta al soporte para renovarlo.",
    status: 403,
  },
  PLAN_TRIAL_END: {
    code: "PLAN_TRIAL_END",
    message:
      "El período de prueba ha finalizado. Elige un plan para continuar.",
    status: 403,
  },
  SERVER_ERROR: {
    code: "SERVER_ERROR",
    message: "Error interno del servidor",
    status: 500,
  },
};

function errorResponse(type, extra = {}) {
  const { status, ...body } = ERRORS[type];
  return NextResponse.json({ error: true, ...body, ...extra }, { status });
}

function isAuthTokenCookie(name) {
  return (
    name.startsWith("sb-") &&
    (name.includes("-auth-token") || name.includes("-auth-token-code-verifier"))
  );
}

function getAuthCookieNames(cookieStore) {
  return cookieStore
    .getAll()
    .map(({ name }) => name)
    .filter(isAuthTokenCookie);
}

function clearAuthCookiesOnResponse(response, names = []) {
  const namesToClear = new Set([
    ...names,
    "sb-access-token",
    "sb-refresh-token",
  ]);

  namesToClear.forEach((name) => response.cookies.delete(name));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function noAuthResponse() {
  return errorResponse("NO_AUTH");
}

// ─── Helper: crear cliente con cookies ───────────────────────────────────────
// ─── Helper: validar estado del plan ─────────────────────────────────────────
function checkPlanStatus(sitio) {
  if (!sitio) return "NO_STORE";
  if (!sitio.active) return "STORE_INACTIVE";

  const plan_vence = sitio.plan_vence ?? null;
  if (!plan_vence) return null; // sin fecha → no expira

  const vencido = new Date(plan_vence) < new Date();
  if (!vencido) return null;

  return (sitio.plan ?? "trial") === "trial"
    ? "PLAN_TRIAL_END"
    : "PLAN_VENCIDO";
}

// Limitador best-effort por instancia. Supabase Auth debe seguir siendo la
// barrera distribuida principal; esta capa reduce ráfagas dentro de una instancia.
const RATE_WINDOW_MS = 5 * 60_000;
const RATE_LIMIT = 10;
const MAX_RATE_KEYS = 5000;
const loginAttempts = new Map();

function isLoginRateLimited(request, email) {
  const ip =
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const key = `${ip}:${email}`;
  const now = Date.now();
  const recent = (loginAttempts.get(key) ?? []).filter(
    (timestamp) => now - timestamp < RATE_WINDOW_MS,
  );

  if (recent.length >= RATE_LIMIT) {
    loginAttempts.set(key, recent);
    return true;
  }

  recent.push(now);
  loginAttempts.set(key, recent);

  if (loginAttempts.size > MAX_RATE_KEYS) {
    for (const [storedKey, timestamps] of loginAttempts) {
      if (timestamps.every((timestamp) => now - timestamp >= RATE_WINDOW_MS)) {
        loginAttempts.delete(storedKey);
      }
      if (loginAttempts.size <= MAX_RATE_KEYS) break;
    }
    while (loginAttempts.size > MAX_RATE_KEYS) {
      const oldestKey = loginAttempts.keys().next().value;
      if (!oldestKey) break;
      loginAttempts.delete(oldestKey);
    }
  }

  return false;
}

// ─── GET: usuario autenticado actual ─────────────────────────────────────────
export async function GET() {
  try {
    const supabase = await createServerSupabase();

    // Permite que SSR renueve el JWT cuando se aproxima a su expiración.
    await supabase.auth.getClaims();

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      if (isInvalidSessionError(error) || isMissingSessionError(error)) {
        const authCookieNames = getAuthCookieNames(await cookies());
        return clearAuthCookiesOnResponse(noAuthResponse(), authCookieNames);
      }

      if (isTransientAuthError(error)) {
        console.warn(
          "[GET /api/login] Error temporal validando sesión:",
          error.message,
        );
        return NextResponse.json(
          {
            error: true,
            code: "AUTH_TEMPORARY_ERROR",
            message: "No se pudo validar la sesión",
            retryable: true,
          },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }

      return NextResponse.json(
        {
          error: true,
          code: "AUTH_ERROR",
          message: error.message,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!user) {
      const authCookieNames = getAuthCookieNames(await cookies());
      return clearAuthCookiesOnResponse(noAuthResponse(), authCookieNames);
    }

    return NextResponse.json(
      { userId: user.id, email: user.email, user },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (isInvalidSessionError(err) || isMissingSessionError(err)) {
      const authCookieNames = getAuthCookieNames(await cookies());
      return clearAuthCookiesOnResponse(noAuthResponse(), authCookieNames);
    }

    if (isTransientAuthError(err)) {
      console.warn(
        "[GET /api/login] Error temporal validando sesión:",
        err?.message ?? err,
      );
      return NextResponse.json(
        {
          error: true,
          code: "AUTH_TEMPORARY_ERROR",
          message: "No se pudo validar la sesión",
          retryable: true,
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    console.error("[GET /api/login]", err?.message ?? err);
    return errorResponse("SERVER_ERROR");
  }
}

// ─── POST: sign in ────────────────────────────────────────────────────────────
export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body?.email || !body?.password) return errorResponse("MISSING_FIELDS");

    const email = String(body.email).trim().toLowerCase();
    const { password } = body;

    if (isLoginRateLimited(request, email)) {
      return NextResponse.json(
        {
          error: true,
          code: "RATE_LIMITED",
          message: "Demasiados intentos. Espera unos minutos e intenta de nuevo.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(RATE_WINDOW_MS / 1000),
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const supabase = await createServerSupabase();

    // 1. Autenticar
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({ email, password });
    if (authError) {
      return errorResponse(classifySignInError(authError));
    }
    if (!authData.user) return errorResponse("BAD_CREDENTIALS");

    // 2. Resolver la tienda activa. Con pluripropiedad no se puede usar
    //    maybeSingle sobre editor_id: se usa el contexto seleccionado y solo
    //    se valida el plan cuando la tienda es inequívoca.
    let sitio = null;
    const access = await resolveStoreAccess(supabase, authData.user.id);
    if (!access.error && access.context && !access.needsSelection) {
      const { data: sitioRow, error: sitioError } = await supabase
        .from("stores")
        .select("id_uuid, slug, active, plan_id, plan_expires_at, name")
        .eq("id_uuid", access.context.store_id)
        .maybeSingle();
      if (!sitioError) sitio = mapStore(sitioRow);
    }

    // Bloquear solo si la tienda activa está en mal estado
    if (sitio) {
      const planError = checkPlanStatus(sitio);
      if (planError) {
        await supabase.auth.signOut();
        return errorResponse(planError, {
          plan: sitio.plan,
          plan_vence: sitio.plan_vence,
          sitioweb: sitio.sitioweb,
        });
      }
    }

    return NextResponse.json({
      message: "Inicio de sesión exitoso",
      userId: authData.user.id,
      user: authData.user,
      plan: sitio?.plan ?? null,
      plan_vence: sitio?.plan_vence ?? null,
      sitioweb: sitio?.sitioweb ?? null,
    });
  } catch (err) {
    console.error("[POST /api/login]", err.message);
    return errorResponse("SERVER_ERROR", { detail: err.message });
  }
}

// ─── PUT: sign up ─────────────────────────────────────────────────────────────
export async function PUT(request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body?.email || !body?.password) return errorResponse("MISSING_FIELDS");

    const email = String(body.email).trim().toLowerCase();
    const { password } = body;
    const metadata = body.metadata && typeof body.metadata === "object"
      ? body.metadata
      : {};
    const plans = new Set(["trial", "starter", "growth", "pro", "business"]);
    const rawRequestedPlan = String(metadata.requested_plan ?? "");
    const requestedPlan =
      rawRequestedPlan === "basico"
        ? "starter"
        : rawRequestedPlan === "anual"
          ? "pro"
          : rawRequestedPlan;
    const requestedBillingPeriod = String(
      metadata.requested_billing_period ?? "",
    );

    if (requestedPlan && !plans.has(requestedPlan)) {
      return NextResponse.json(
        { error: true, code: "INVALID_PLAN", message: "Plan inválido" },
        { status: 400 },
      );
    }
    if (
      requestedBillingPeriod &&
      !["trial", "monthly", "yearly"].includes(requestedBillingPeriod)
    ) {
      return NextResponse.json(
        {
          error: true,
          code: "INVALID_BILLING_PERIOD",
          message: "Período de facturación inválido",
        },
        { status: 400 },
      );
    }

    const safeMetadata = {
      ...(typeof metadata.full_name === "string"
        ? { full_name: metadata.full_name.trim().slice(0, 120) }
        : {}),
      ...(requestedPlan ? { requested_plan: requestedPlan } : {}),
      ...(requestedBillingPeriod
        ? { requested_billing_period: requestedBillingPeriod }
        : {}),
    };
    const next = new URLSearchParams({
      ...(requestedPlan ? { plan: requestedPlan } : {}),
      ...(requestedBillingPeriod
        ? { billing_period: requestedBillingPeriod }
        : {}),
    }).toString();
    const nextPath = next ? `/welcome?${next}` : "/welcome";
    const supabase = await createServerSupabase();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: buildAuthCallbackUrl(
          new URL(request.url).origin,
          nextPath,
          "signup",
        ),
        data: safeMetadata,
      },
    });

    if (error) {
      return NextResponse.json(
        {
          error: true,
          code: "SIGNUP_ERROR",
          message:
            "No se pudo iniciar el registro. Revisa los datos e inténtalo de nuevo.",
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      message: data.session
        ? "Registro completado"
        : "Te hemos enviado un correo de verificación. Abre el enlace que recibiste para activar tu cuenta.",
      userId: data.user?.id,
      user: data.user,
    });
  } catch (err) {
    console.error("[PUT /api/login]", err.message);
    return errorResponse("SERVER_ERROR", { detail: err.message });
  }
}

// ─── DELETE: sign out ─────────────────────────────────────────────────────────
export async function DELETE() {
  let authCookieNames = [];
  try {
    authCookieNames = getAuthCookieNames(await cookies());

    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.warn("[DELETE /api/login] signOut failed:", error.message);
      const response = errorResponse("SERVER_ERROR", {
        detail: "Logout incompleto: " + error.message,
      });
      return clearAuthCookiesOnResponse(response, authCookieNames);
    }

    const response = NextResponse.json({
      message: "Cierre de sesión exitoso",
      timestamp: new Date().toISOString(),
    });
    return clearAuthCookiesOnResponse(response, authCookieNames);
  } catch (err) {
    console.error("[DELETE /api/login] Exception:", err.message);
    const response = errorResponse("SERVER_ERROR", {
      detail: "Error durante logout: " + err.message,
    });
    return clearAuthCookiesOnResponse(response, authCookieNames);
  }
}
