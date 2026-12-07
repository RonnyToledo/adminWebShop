"use client";
import React, { useContext, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Mail, Lock, Check } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import Loading from "../../component/loading";
import { ThemeContext } from "@/context/useContext";
import { authService } from "@/lib/supabase";
import { getSupabaseClient } from "@/lib/supabase";
import { useAccountSwitcher } from "@/lib/useAccountSwitcher";
import {
  buildAuthCallbackUrl,
  safeAuthRedirect,
} from "@/lib/auth/auth-utils";
import { AuthShell, UnderlineField } from "../Auth/AuthKit";

function getPlanContinuation(rawPlan, rawBillingPeriod) {
  const plan =
    rawPlan === "basico" ? "starter" : rawPlan === "anual" ? "pro" : rawPlan;
  if (!["trial", "starter", "growth", "pro", "business"].includes(plan)) {
    return "/";
  }
  const billingPeriod =
    plan === "trial"
      ? "trial"
      : rawBillingPeriod === "yearly" || rawPlan === "anual"
        ? "yearly"
        : "monthly";
  return `/welcome?plan=${encodeURIComponent(plan)}&billing_period=${billingPeriod}`;
}

function getLoginContinuation(searchParams, user, fallback = "/") {
  const requestedNext = searchParams.get("next");
  if (requestedNext) {
    const safeNext = safeAuthRedirect(requestedNext, "");
    if (safeNext) return safeNext;
  }

  const requestedPlan =
    searchParams.get("plan") || user?.user_metadata?.requested_plan;
  if (!requestedPlan) return fallback;

  return getPlanContinuation(
    requestedPlan,
    searchParams.get("billing_period") ||
      user?.user_metadata?.requested_billing_period,
  );
}

export default function ResponsiveLogin({ user }) {
  const { webshop } = useContext(ThemeContext);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { registerAccount } = useAccountSwitcher();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingCharge] = useState(false);
  const [authFeedback, setAuthFeedback] = useState(null);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // MyProvider ya recibe isAddMode desde el layout (server) y no redirige.
  // Aquí lo leemos con useSearchParams (SSR-safe) para adaptar la UI del form.
  const isAddMode = searchParams.get("add") === "true";

  const storeName = webshop?.store?.name ?? "Roumenu";

  // Solo redirige si hay sesión activa Y no estamos en modo "añadir cuenta".
  useEffect(() => {
    if (user && !isAddMode) {
      router.replace("/");
      router.refresh();
    }
  }, [user, router, isAddMode]);

  useEffect(() => {
    if (searchParams.get("error") === "oauth") {
      setAuthFeedback({
        code: "OAUTH_ERROR",
        message:
          "No se pudo completar el acceso con Google. Inténtalo de nuevo.",
      });
    }
  }, [searchParams]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setTimeout(
      () => setResendCooldown((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAuthFeedback(null);
    try {
      const data = await authService.signIn(email.trim().toLowerCase(), password);
      if (!data.session || !data.user) {
        throw Object.assign(new Error("No se pudo iniciar una sesión."), {
          code: "AUTH_TEMPORARY_ERROR",
        });
      }

      // Obtener la sesión real de Supabase para tener los tokens
      const supabase = getSupabaseClient();
      const { data: sessionData, error: sessionError } = supabase
        ? await supabase.auth.getSession()
        : { data: { session: null }, error: null };
      if (sessionError) {
        throw Object.assign(
          new Error("No se pudo validar la sesión. Inténtalo de nuevo."),
          { code: "AUTH_TEMPORARY_ERROR" },
        );
      }
      if (sessionData.session && data.user) {
        registerAccount(
          sessionData.session,
          data.user,
          {
            name: data.user.user_metadata?.name ?? null,
            avatar: data.user.user_metadata?.avatar_url ?? null,
            store_name: data.sitioweb ?? null,
          },
          remember,
        );
      }

      const nextPath = getLoginContinuation(searchParams, data.user);
      window.location.assign(nextPath);
    } catch (err) {
      console.error("Error al iniciar sesión:", err?.message || "Unknown error");
      const messages = {
        EMAIL_NOT_CONFIRMED:
          "Confirma tu correo para acceder al panel. Puedes solicitar otro enlace aquí.",
        ACCOUNT_DISABLED:
          "Esta cuenta está deshabilitada. Contacta con soporte para recibir ayuda.",
        AUTH_TEMPORARY_ERROR:
          "El servicio de autenticación no responde ahora. Comprueba tu conexión e inténtalo de nuevo.",
        OAUTH_ERROR:
          "No se pudo completar el acceso con Google. Inténtalo de nuevo.",
      };
      setAuthFeedback({
        code: err?.code || "BAD_CREDENTIALS",
        message:
          messages[err?.code] ||
          "El correo o la contraseña no son correctos.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setAuthFeedback({
        code: "EMAIL_NOT_CONFIRMED",
        message: "Escribe un correo válido para solicitar la confirmación.",
      });
      return;
    }

    const nextPath = getLoginContinuation(searchParams, null, "/welcome");
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthFeedback({
        code: "AUTH_TEMPORARY_ERROR",
        message: "No se pudo conectar con el servicio de autenticación.",
      });
      return;
    }

    setResending(true);
    setAuthFeedback(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: {
          emailRedirectTo: buildAuthCallbackUrl(
            window.location.origin,
            nextPath,
            "signup",
          ),
        },
      });
      if (error) throw error;
      setAuthFeedback({
        code: "RESEND_SENT",
        message:
          "Si hay una cuenta pendiente para este correo, enviaremos un nuevo enlace. Revisa también spam.",
      });
      setResendCooldown(45);
    } catch (error) {
      console.error(
        "No se pudo reenviar la confirmación:",
        error?.message || "Unknown error",
      );
      setAuthFeedback({
        code: "RESEND_ERROR",
        message:
          "No se pudo solicitar otro enlace ahora. Espera un momento e inténtalo de nuevo.",
      });
    } finally {
      setResending(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoadingGoogle(true);
    try {
      const nextPath = getLoginContinuation(searchParams);
      await authService.signInWithGoogle(nextPath);
    } catch (err) {
      toast.error("Error con Google", {
        description: err.message || "Error inesperado.",
      });
      setLoadingGoogle(false);
    }
  };

  if (loadingCharge) return <Loading />;

  return (
    <AuthShell
      greeting={isAddMode ? "Añadir otra cuenta" : "Bienvenido de vuelta,"}
      title="Iniciar sesión"
      caption={storeName}
    >
      <form method="post" onSubmit={handleSubmit} className="space-y-5">
        <UnderlineField
          id="username"
          name="username"
          label="Email"
          icon={Mail}
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="usuario@ejemplo.com"
          valid={/^\S+@\S+\.\S+$/.test(email)}
        />

        <UnderlineField
          id="password"
          name="password"
          label="Contraseña"
          icon={Lock}
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          right={
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
        />

        {/* Remember + Forgot */}
        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <button
              type="button"
              onClick={() => setRemember((v) => !v)}
              className={`w-4 h-4 rounded-full flex items-center justify-center transition-all duration-200 ${
                remember
                  ? "bg-primary border-primary"
                  : "bg-secondary border border-border"
              }`}
              aria-pressed={remember}
              aria-label="Recordarme"
            >
              <AnimatePresence>
                {remember && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    <Check size={10} className="text-primary-foreground" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
            <span className="text-muted-foreground">
              Recordarme
              {remember && (
                <span className="ml-1 text-primary font-medium">
                  · guarda la cuenta
                </span>
              )}
            </span>
          </label>

          <Link
            href="/forgotPassword"
            className="text-muted-foreground hover:text-primary transition-colors duration-200"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        </div>

        {authFeedback && (
          <div
            role={authFeedback.code === "RESEND_SENT" ? "status" : "alert"}
            className={`space-y-3 rounded-xl p-3 text-sm leading-5 ${
              authFeedback.code === "RESEND_SENT"
                ? "bg-emerald-500/10 text-emerald-800"
                : "bg-destructive/10 text-destructive"
            }`}
          >
            <p>{authFeedback.message}</p>
            {authFeedback.code === "EMAIL_NOT_CONFIRMED" && (
              <button
                type="button"
                onClick={handleResendConfirmation}
                disabled={resending || resendCooldown > 0}
                className="font-semibold underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {resending
                  ? "Solicitando enlace…"
                  : resendCooldown > 0
                    ? `Reenviar en ${resendCooldown}s`
                    : "Reenviar correo de verificación"}
              </button>
            )}
          </div>
        )}

        {/* Submit */}
        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: loading ? 1 : 1.02 }}
          whileTap={{ scale: loading ? 1 : 0.97 }}
          className={`w-full rounded-full py-3.5 px-6 text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 mt-2 shadow-lg shadow-primary/30 ${
            loading
              ? "bg-muted text-muted-foreground cursor-not-allowed shadow-none"
              : "bg-primary text-primary-foreground hover:shadow-xl hover:shadow-primary/40 cursor-pointer"
          }`}
        >
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.span
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2"
              >
                <motion.span
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="inline-block w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white"
                />
                Iniciando...
              </motion.span>
            ) : (
              <motion.span
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {isAddMode ? "Añadir cuenta" : "Iniciar sesión"}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </form>

      <div className="mt-6 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" aria-hidden="true" />
        <span>O</span>
        <div className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      <div className="mt-6">
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading || loadingGoogle}
          aria-label="Continuar con Google"
          className="w-full min-h-11 rounded-full border border-border bg-background text-foreground flex items-center justify-center gap-2 text-sm font-medium shadow-sm hover:bg-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {loadingGoogle ? (
            <span className="w-4 h-4 rounded-full border-2 border-border border-t-primary animate-spin" />
          ) : (
            <span aria-hidden="true" className="font-bold text-base text-[#4285F4]">
              G
            </span>
          )}
          Continuar con Google
        </button>
      </div>

      {!isAddMode && (
        <div className="mt-6 flex justify-center">
          <Link
            href="/createAccount"
            className="text-xs text-muted-foreground hover:text-primary transition-colors duration-200"
          >
            ¿Primera vez aquí?{" "}
            <span className="text-primary font-medium">Crear cuenta →</span>
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
