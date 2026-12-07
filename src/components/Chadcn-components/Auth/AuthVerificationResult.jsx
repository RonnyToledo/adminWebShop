"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { buildAuthCallbackUrl } from "@/lib/auth/auth-utils";
import { AuthShell, UnderlineField } from "./AuthKit";

export default function AuthVerificationResult({
  status,
  flow,
  reason,
  nextPath,
}) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const isSuccess = status === "success";
  const canResend = !isSuccess && flow === "signup";

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(
      () => setCooldown((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const resend = async (event) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("No se pudo conectar con el servicio de autenticación.");
      return;
    }

    setSending(true);
    setNotice("");
    setError("");
    try {
      const { error: resendError } = await supabase.auth.resend({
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
      if (resendError) throw resendError;
      setNotice(
        "Si hay una cuenta pendiente para este correo, enviaremos un nuevo enlace. Revisa también spam.",
      );
      setCooldown(45);
    } catch (resendError) {
      console.error(
        "No se pudo reenviar la confirmación:",
        resendError?.message || "Unknown error",
      );
      setError(
        "No se pudo solicitar otro enlace ahora. Espera un momento e inténtalo de nuevo.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell
      greeting={isSuccess ? "Cuenta activada" : "Acceso protegido"}
      title={isSuccess ? "Correo confirmado" : "No se pudo verificar"}
    >
      <div className="space-y-5">
        <div
          role={isSuccess ? "status" : "alert"}
          className={`rounded-2xl p-4 ${
            isSuccess
              ? "border border-emerald-700/20 bg-emerald-700/5"
              : "border border-destructive/20 bg-destructive/5"
          }`}
        >
          <div className="flex items-start gap-3">
            {isSuccess ? (
              <CheckCircle2
                className="mt-0.5 size-5 shrink-0 text-emerald-700"
                aria-hidden
              />
            ) : (
              <AlertCircle
                className="mt-0.5 size-5 shrink-0 text-destructive"
                aria-hidden
              />
            )}
            <p className="text-sm leading-6 text-foreground">
              {isSuccess
                ? "Tu correo quedó confirmado. Ya puedes continuar con el acceso a RouAdmin."
                : flow === "recovery"
                  ? "El enlace para restablecer la contraseña venció o no es válido. Solicita uno nuevo para continuar."
                  : reason === "expired"
                    ? "El enlace de verificación venció. Solicita uno nuevo para activar tu cuenta."
                    : reason === "invalid"
                      ? "El enlace ya se utilizó o no es válido. Si tu cuenta aún no está activa, solicita otro enlace."
                      : "No pudimos completar la verificación. Inténtalo de nuevo o contacta con soporte si el problema continúa."}
            </p>
          </div>
        </div>

        {isSuccess ? (
          <Link
            href={nextPath}
            className="flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Continuar al panel
          </Link>
        ) : (
          <>
            {canResend && (
              <form method="post" onSubmit={resend} className="space-y-4">
                <UnderlineField
                  id="verification-email"
                  label="Correo de registro"
                  icon={Mail}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="tu@correo.com"
                />
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                {notice && (
                  <p role="status" className="text-sm leading-5 text-emerald-700">
                    {notice}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={sending || cooldown}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sending && <Loader2 className="size-4 animate-spin" />}
                  {sending
                    ? "Solicitando enlace…"
                    : cooldown > 0
                      ? `Puedes reenviar en ${cooldown}s`
                      : "Reenviar correo de verificación"}
                </button>
              </form>
            )}

            {flow === "recovery" && (
              <Link
                href="/forgotPassword"
                className="flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Solicitar otro enlace
              </Link>
            )}

            <Link
              href="/login"
              className="block text-center text-sm text-muted-foreground underline underline-offset-2 transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Volver a iniciar sesión
            </Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}
