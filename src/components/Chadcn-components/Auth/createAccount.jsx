"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authService } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import axios from "axios";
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

export default function CreateAccount() {
  const router = useRouter();

  const [step, setStep] = useState("form"); // "form" | "verify"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [requestedPlan, setRequestedPlan] = useState("");
  const [requestedBillingPeriod, setRequestedBillingPeriod] = useState("monthly");

  // Reglas de contraseña en tiempo real
  const pwRules = PW_RULES.map((r) => ({ ...r, ok: r.test(password) }));
  const pwStarted = password.length > 0;

  const nextPath = requestedPlan
    ? `/welcome?plan=${encodeURIComponent(requestedPlan)}&billing_period=${requestedBillingPeriod}`
    : "/welcome";

  useEffect(() => {
    fetchUserSession().then((id) => {
      if (id) router.refresh();
    });
  }, [router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const plan = params.get("plan") || "";
    const period = params.get("billing_period") || "monthly";
    if (/^[a-z0-9_-]{1,40}$/i.test(plan)) setRequestedPlan(plan);
    if (["monthly", "yearly"].includes(period)) setRequestedBillingPeriod(period);
  }, []);

  const performSignup = async () => {
    if (!email) throw new Error("Ingresa un email válido.");
    if (!name || name.trim().length < 2) throw new Error("Ingresa tu nombre.");
    const pwErr = validatePassword(password);
    if (pwErr) throw new Error(pwErr);
    if (!acceptTerms)
      throw new Error("Debes aceptar la política y los términos.");

    const res = await axios.put("/api/login", {
      email,
      password,
      metadata: {
        full_name: name.trim(),
        ...(requestedPlan ? { requested_plan: requestedPlan } : {}),
        ...(requestedPlan ? { requested_billing_period: requestedBillingPeriod } : {}),
      },
    });

    if (!res?.data) throw new Error("No se recibió respuesta del servidor.");
    return res;
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await toast.promise(performSignup(), {
        loading: "Creando cuenta...",
        success: (res) => ({
          message: "Cuenta creada",
          description: res?.data?.message ?? "Cuenta creada correctamente.",
        }),
        error: (err) => {
          console.error("Signup error:", err);
          return {
            message: "Error al crear cuenta",
            description:
              err.response?.data?.message ||
              err.message ||
              "Error al crear la cuenta.",
          };
        },
      });

      if (response?.data?.session) {
        // Navegación dura: sustituye el DOM viejo (sesión anterior) por la
        // pantalla de bienvenida con la sesión recién creada.
        window.location.assign(nextPath);
      } else {
        // Sin sesión = falta confirmar el correo → pedimos el código
        setStep("verify");
      }
    } catch (error) {
      console.error("Signup error:", error);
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
      greeting={step === "form" ? "Hola," : "Casi listo,"}
      title={step === "form" ? "Sign Up!" : "Verifica tu correo"}
    >
      {step === "verify" ? (
        <VerifyStep
          email={email}
          nextPath={nextPath}
          onBack={() => setStep("form")}
        />
      ) : (
        <>
          <form onSubmit={handleSignup} className="space-y-5" noValidate>
            <UnderlineField
              id="name"
              label="Nombre"
              icon={User}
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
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
            <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
              <button
                type="button"
                onClick={() => setAcceptTerms((v) => !v)}
                className={`w-4 h-4 rounded-full flex items-center justify-center transition-all duration-200 shrink-0 ${
                  acceptTerms
                    ? "bg-slate-700 border-slate-500"
                    : "bg-slate-200 border border-border"
                }`}
                aria-pressed={acceptTerms}
                aria-label="Aceptar términos"
              >
                <AnimatePresence>
                  {acceptTerms && (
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
              <span className="text-xs text-muted-foreground">
                Acepto la política y los términos
              </span>
            </label>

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
                    Sign up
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
              aria-label="Google"
              className="w-10 h-10 rounded-full bg-[#EA4335] text-white flex items-center justify-center shadow-md hover:shadow-lg transition-shadow disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingGoogle ? (
                <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M21.35 11.1H12v3.2h5.35c-.5 2.4-2.55 3.7-5.35 3.7-3.25 0-5.9-2.65-5.9-5.9s2.65-5.9 5.9-5.9c1.45 0 2.75.5 3.8 1.5L18.1 5.3C16.45 3.85 14.35 3 12 3 6.95 3 3 6.95 3 12s3.95 9 9 9c4.45 0 8.5-3.25 8.5-9 0-.45-.05-.9-.15-1.4z" />
                </svg>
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
