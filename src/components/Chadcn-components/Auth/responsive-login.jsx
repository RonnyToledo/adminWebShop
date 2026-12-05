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
import { AuthShell, UnderlineField } from "../Auth/AuthKit";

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await authService.signIn(email, password);

      // Obtener la sesión real de Supabase para tener los tokens
      const supabase = getSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session && data.user) {
        registerAccount(
          session,
          data.user,
          {
            name: data.user.user_metadata?.name ?? null,
            avatar: data.user.user_metadata?.avatar_url ?? null,
            store_name: data.sitioweb ?? null,
          },
          remember,
        );
      }

      const requestedPlan =
        searchParams.get("plan") || data.user?.user_metadata?.requested_plan;
      const requestedPeriod =
        searchParams.get("billing_period") ||
        data.user?.user_metadata?.requested_billing_period;
      const nextParams = new URLSearchParams();
      if (/^[a-z0-9_-]{1,40}$/i.test(requestedPlan || "")) {
        nextParams.set("plan", requestedPlan);
        if (["monthly", "yearly"].includes(requestedPeriod)) {
          nextParams.set("billing_period", requestedPeriod);
        }
      }
      const nextPath = nextParams.size ? `/welcome?${nextParams.toString()}` : "/";
      window.location.assign(nextPath);
    } catch (err) {
      console.error(err);
      toast.error("Error al iniciar sesión", {
        description: err.message || "Error inesperado.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoadingGoogle(true);
    try {
      const requestedPlan = searchParams.get("plan");
      const requestedPeriod = searchParams.get("billing_period");
      const nextParams = new URLSearchParams();
      if (/^[a-z0-9_-]{1,40}$/i.test(requestedPlan || "")) {
        nextParams.set("plan", requestedPlan);
        if (["monthly", "yearly"].includes(requestedPeriod)) {
          nextParams.set("billing_period", requestedPeriod);
        }
      }
      const nextPath = nextParams.size ? `/welcome?${nextParams.toString()}` : "/";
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
      title="Log In!"
      caption={storeName}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <UnderlineField
          id="username"
          name="username"
          label="Email"
          icon={Mail}
          type="text"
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
                {isAddMode ? "Añadir cuenta" : "Log in"}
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

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading || loadingGoogle}
          aria-label="Iniciar sesión con Google"
          className="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center shadow-md hover:shadow-lg transition-shadow disabled:opacity-50 disabled:cursor-not-allowed"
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
