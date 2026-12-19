import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase-server";
import { safeAuthRedirect } from "@/lib/auth/auth-utils";

function getVerificationReason(code, description) {
  const detail = `${code ?? ""} ${description ?? ""}`.toLowerCase();
  if (/expired|otp_expired|token_expired/.test(detail)) return "expired";
  if (/invalid|already used|flow_state_expired/.test(detail)) return "invalid";
  return "failed";
}

function redirectToLogin(requestUrl, next) {
  const loginUrl = new URL("/login", requestUrl.origin);
  loginUrl.searchParams.set("error", "oauth");
  loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}

function redirectToVerification(requestUrl, next, flow, reason) {
  const verificationUrl = new URL("/auth/verification", requestUrl.origin);
  verificationUrl.searchParams.set("status", "error");
  verificationUrl.searchParams.set("flow", flow);
  verificationUrl.searchParams.set("reason", reason);
  verificationUrl.searchParams.set("next", next);
  return NextResponse.redirect(verificationUrl);
}

export async function GET(request) {
  const requestUrl = new URL(request.url);
  const requestedFlow = requestUrl.searchParams.get("flow");
  const flow = ["oauth", "signup", "recovery"].includes(requestedFlow)
    ? requestedFlow
    : "oauth";
  const next = safeAuthRedirect(
    requestUrl.searchParams.get("next"),
    flow === "oauth" ? "/" : "/welcome",
  );
  const providerError =
    requestUrl.searchParams.get("error_code") ||
    requestUrl.searchParams.get("error");

  if (providerError) {
    const reason = getVerificationReason(
      providerError,
      requestUrl.searchParams.get("error_description"),
    );
    return flow === "oauth"
      ? redirectToLogin(requestUrl, next)
      : redirectToVerification(requestUrl, next, flow, reason);
  }

  const code = requestUrl.searchParams.get("code");
  if (!code) {
    return flow === "oauth"
      ? redirectToLogin(requestUrl, next)
      : redirectToVerification(requestUrl, next, flow, "invalid");
  }

  let supabase;
  try {
    supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error(
        "[auth/callback] Error intercambiando código:",
        error.message,
      );
      const reason = getVerificationReason(error.code, error.message);
      return flow === "oauth"
        ? redirectToLogin(requestUrl, next)
        : redirectToVerification(requestUrl, next, flow, reason);
    }
  } catch (error) {
    console.error(
      "[auth/callback] No se pudo completar el intercambio:",
      error?.message || "Unknown error",
    );
    return flow === "oauth"
      ? redirectToLogin(requestUrl, next)
      : redirectToVerification(requestUrl, next, flow, "failed");
  }

  const nextUrl = new URL(next, requestUrl.origin);
  const rawPlan = nextUrl.searchParams.get("plan");
  const requestedPlan =
    rawPlan === "basico" ? "starter" : rawPlan === "anual" ? "pro" : rawPlan;
  const requestedPeriod = nextUrl.searchParams.get("billing_period");
  if (
    nextUrl.pathname === "/welcome" &&
    ["trial", "starter", "growth", "pro", "business"].includes(
      requestedPlan || "",
    )
  ) {
    const billingPeriod =
      requestedPlan === "trial"
        ? "trial"
        : requestedPeriod === "yearly"
          ? "yearly"
          : "monthly";
    try {
      const { error: metadataError } = await supabase.auth.updateUser({
        data: {
          requested_plan: requestedPlan,
          requested_billing_period: billingPeriod,
        },
      });
      if (metadataError) throw metadataError;
    } catch (metadataError) {
      console.error(
        "[auth/callback] No se pudo guardar el plan solicitado:",
        metadataError?.message || "Unknown error",
      );
      nextUrl.searchParams.set("plan_save_error", "1");
    }
  }

  if (flow === "signup") {
    const verificationUrl = new URL("/auth/verification", requestUrl.origin);
    verificationUrl.searchParams.set("status", "success");
    verificationUrl.searchParams.set("flow", "signup");
    verificationUrl.searchParams.set(
      "next",
      `${nextUrl.pathname}${nextUrl.search}`,
    );
    return NextResponse.redirect(verificationUrl);
  }

  return NextResponse.redirect(nextUrl);
}
