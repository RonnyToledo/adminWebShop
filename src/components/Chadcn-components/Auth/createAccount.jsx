"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authService, getSupabaseClient } from "@/lib/supabase";
import {
  buildAuthCallbackUrl,
  isTransientAuthError,
} from "@/lib/auth/auth-utils";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Eye, EyeOff, Check, X, User, Mail, Lock } from "lucide-react";
import Link from "next/link";
import { AuthShell, UnderlineField } from "../Auth/AuthKit";
import VerifyStep from "../Auth/VerifyStep";

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function fetchUserSession() {
  try {
    const res = await fetch("/api/login");
    if (!res.ok) return null;
    const data = await res.json();
    return data?.user?.id || data?.user?.user?.id || null;
  } catch (error) {
    console.error("Error al obtener la sesión del usuario:", error);
    return null;
  }
}

const PW_RULES = [
  { id: "len", label: "Mínimo 8 caracteres", test: (v) => v.length >= 8 },
  { id: "upper", label: "Una letra mayúscula", test: (v) => /[A-Z]/.test(v) },
  { id: "lower", label: "Una letra minúscula", test: (v) => /[a-z]/.test(v) },
  { id: "number", label: "Un número", test: (v) => /[0-9]/.test(v) },
  {
    id: "special",
    label: "Un carácter especial",
    test: (v) => /[^A-Za-z0-9]/.test(v),
  },
];

const validatePassword = (pw) => {
  for (const rule of PW_RULES) {
    if (!rule.test(pw)) return rule.label + ".";
  }
  return null;
};

function getSafeAuthErrorDetails(error) {
  const message =
    typeof error?.message === "string"
      ? error.message
          .replace(
            /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
            "[redacted email]",
          )
          .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
          .replace(
            /\b(password|token|secret|api[_-]?key)\b\s*[:=]\s*\S+/gi,
            "$1=[redacted]",
          )
          .slice(0, 240)
      : "Unknown error";

  return {
    name: typeof error?.name === "string" ? error.name : "UnknownError",
    status: Number.isInteger(error?.status) ? error.status : null,
    code: typeof error?.code === "string" ? error.code : null,
    message,
  };
}

export default function CreateAccount() {
  const router = useRouter();

  const [step, setStep] = useState("form"); // "form" | "verify"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [requestedPlan, setRequestedPlan] = useState("");
  const [requestedBillingPeriod, setRequestedBillingPeriod] = useState("");

  // Reglas de contraseña en tiempo real
  const pwRules = PW_RULES.map((r) => ({ ...r, ok: r.test(password) }));
  const pwStarted = password.length > 0;

  const nextPath = requestedPlan
    ? `/welcome?${new URLSearchParams({
        plan: requestedPlan,
        billing_period: requestedBillingPeriod,
      }).toString()}`
    : "/welcome";

  useEffect(() => {
    fetchUserSession().then((id) => {
      if (id) router.refresh();
    });
  }, [router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const plan = params.get("plan") || "";
    const billingPeriod = params.get("billing_period") || "";
    if (!/^[a-z0-9_-]{1,40}$/i.test(plan)) return;

    const canonicalPlan =
      plan === "basico" ? "starter" : plan === "anual" ? "pro" : plan;
    const validPeriod =
      canonicalPlan === "trial"
        ? "trial"
        : billingPeriod === "yearly"
          ? "yearly"
          : "monthly";

    setRequestedPlan(canonicalPlan);
    setRequestedBillingPeriod(validPeriod);
  }, []);

  const performSignup = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      throw new Error("Ingresa un correo electrónico válido.");
    }
    if (!name || name.trim().length < 2) {
      throw new Error("Ingresa tu nombre completo.");
    }
    const pwErr = validatePassword(password);
    if (pwErr) throw new Error(pwErr);
    if (password !== confirmPassword) {
      throw new Error("Las contraseñas no coinciden.");
    }
    if (!acceptTerms)
      throw new Error("Debes aceptar la política y los términos.");

    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("El servicio de autenticación no está disponible.");
    }

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        emailRedirectTo: buildAuthCallbackUrl(
          window.location.origin,
          nextPath,
          "signup",
        ),
        data: {
          full_name: name.trim(),
          ...(requestedPlan ? { requested_plan: requestedPlan } : {}),
          ...(requestedBillingPeriod
            ? { requested_billing_period: requestedBillingPeriod }
            : {}),
        },
      },
    });
    if (error) throw error;
    return data;
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSignupError("");
    try {
      const data = await performSignup();
      if (data?.session) {
        window.location.assign(nextPath);
      } else if (data?.user?.identities?.length === 0) {
        setSignupError(
          "No se pudo iniciar un nuevo registro. Si ya tienes una cuenta, inicia sesión con el método que utilizaste anteriormente.",
        );
      } else {
        setStep("verify");
      }
    } catch (error) {
      console.warn(
        "[auth/signup] SDK error",
        JSON.stringify(getSafeAuthErrorDetails(error)),
      );
      if (isTransientAuthError(error)) {
        setSignupError(
          "El servicio de autenticación no respondió a tiempo. No podemos confirmar si el registro se completó. Antes de volver a registrarte, intenta iniciar sesión; si tu cuenta quedó pendiente, podrás reenviar el enlace.",
        );
      } else {
        setSignupError(
          error instanceof Error &&
            (/^(Ingresa|Debes|Las contraseñas|Mínimo|Una letra|Un carácter)/.test(
              error.message,
            ) ||
              error.message ===
                "El servicio de autenticación no está disponible.")
            ? error.message
            : "No se pudo iniciar el registro. Revisa los datos e inténtalo de nuevo.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoadingGoogle(true);
    try {
      await authService.signInWithGoogle(nextPath);
    } catch (err) {
      toast.error("Error con Google", {
        description: err.message || "Error inesperado.",
      });
      setLoadingGoogle(false);
    }
  };

  return (
    <AuthShell
      greeting={step === "form" ? "Bienvenido a RouAdmin" : "Un paso más"}
      title={step === "form" ? "Crear cuenta" : "Verifica tu correo"}
    >
      {step === "verify" ? (
        <VerifyStep
          email={email}
          nextPath={nextPath}
          onBack={() => setStep("form")}
        />
      ) : (
        <>
          <form
            method="post"
            onSubmit={handleSignup}
            className="space-y-5"
            noValidate
          >
            <UnderlineField
              id="name"
              label="Nombre completo"
              icon={User}
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tu nombre"
              valid={name.trim().length >= 2}
            />

            <UnderlineField
              id="email"
              label="Email"
              icon={Mail}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              valid={/^\S+@\S+\.\S+$/.test(email)}
            />

            <div>
              <UnderlineField
                id="password"
                label="Contraseña"
                icon={Lock}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Crea una contraseña"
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
              <div className="mt-4">
                <UnderlineField
                  id="confirmPassword"
                  label="Confirmar contraseña"
                  icon={Lock}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  valid={
                    confirmPassword.length > 0 &&
                    password === confirmPassword
                  }
                />
              </div>

              {/* Indicador de reglas en tiempo real */}
              <AnimatePresence>
                {pwStarted && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-3 px-1">
                      {pwRules.map((r) => (
                        <div key={r.id} className="flex items-center gap-1.5">
                          <div
                            className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200 ${
                              r.ok ? "bg-primary/20" : "bg-muted"
                            }`}
                          >
                            {r.ok ? (
                              <Check size={8} className="text-primary" />
                            ) : (
                              <X
                                size={8}
                                className="text-muted-foreground/50"
                              />
                            )}
                          </div>
                          <span
                            className={`text-[11px] transition-colors duration-200 ${
                              r.ok ? "text-primary" : "text-muted-foreground/60"
                            }`}
                          >
                            {r.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Términos */}
            <label className="flex items-start gap-2 cursor-pointer select-none pt-1 text-xs text-muted-foreground">
              <input
                type="checkbox"
                required
                checked={acceptTerms}
                onChange={(event) => setAcceptTerms(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:ring-2 focus-visible:ring-primary"
              />
              <span>
                Acepto la{" "}
                <Link
                  href="/conditions-of-service"
                  className="underline underline-offset-2 hover:text-primary"
                >
                  política de privacidad
                </Link>{" "}
                y las{" "}
                <Link
                  href="/teams-of-service"
                  className="underline underline-offset-2 hover:text-primary"
                >
                  condiciones del servicio
                </Link>
              </span>
            </label>

            {signupError && (
              <p role="alert" className="text-sm text-destructive">
                {signupError}
              </p>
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
                  : "bg-linear-to-r from-slate-800 to-slate-600 text-white hover:shadow-xl hover:shadow-primary/40 cursor-pointer"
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
                      transition={{
                        duration: 1,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                      className="inline-block w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white"
                    />
                    Creando cuenta...
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    Crear cuenta
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </form>

          {/* Google */}
          <div className="flex items-center justify-center gap-4 mt-6">
            <motion.button
              whileHover={{ scale: 1.1, y: -2 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || loadingGoogle}
              aria-label="Continuar con Google"
              className="w-full min-h-11 rounded-full border border-border bg-background text-foreground flex items-center justify-center gap-2 text-sm font-medium shadow-sm hover:bg-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {loadingGoogle ? (
                <span className="w-4 h-4 rounded-full border-2 border-border border-t-primary animate-spin" />
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="font-bold text-base text-[#4285F4]"
                  >
                    G
                  </span>
                  Continuar con Google
                </>
              )}
            </motion.button>
          </div>

          {/* Link login */}
          <div className="mt-5 flex justify-center">
            <Link
              href="/login"
              className="text-xs text-muted-foreground hover:text-primary transition-colors duration-200"
            >
              ¿Ya tienes cuenta?{" "}
              <span className="text-primary font-medium">Inicia sesión →</span>
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
