"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { buildAuthCallbackUrl } from "@/lib/auth/auth-utils";

export default function VerifyStep({ email, nextPath, onBack }) {
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(
      () => setCooldown((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("No se pudo conectar con el servicio de autenticación.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email,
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
        "Si hay una cuenta pendiente para este correo, enviaremos un nuevo enlace. Revisa también la carpeta de spam.",
      );
      setCooldown(45);
    } catch (resendError) {
      console.error(
        "No se pudo reenviar la verificación:",
        resendError?.message || "Unknown error",
      );
      setError(
        "No se pudo solicitar otro enlace ahora. Espera un momento e inténtalo de nuevo.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div
        role="status"
        className="rounded-2xl border border-primary/20 bg-primary/5 p-4"
      >
        <div className="flex items-start gap-3">
          <Mail className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">
              Te hemos enviado un correo de verificación. Abre el enlace que
              recibiste para activar tu cuenta.
            </p>
            <p className="break-all text-sm text-muted-foreground">{email}</p>
            <p className="text-xs leading-5 text-muted-foreground">
              Si no aparece, revisa spam o solicita un nuevo enlace. No podrás
              acceder al panel hasta confirmar el correo.
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <p role="status" className="text-sm leading-5 text-emerald-700">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm leading-5 text-destructive">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={resend}
        disabled={loading || cooldown > 0}
        className="w-full rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading
          ? "Solicitando enlace…"
          : cooldown > 0
            ? `Puedes reenviar en ${cooldown}s`
            : "Reenviar correo de verificación"}
      </button>

      <div className="flex items-center justify-between gap-4 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="text-muted-foreground underline underline-offset-2 transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Cambiar correo
        </button>
        <Link
          href="/login"
          className="text-muted-foreground underline underline-offset-2 transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Volver a iniciar sesión
        </Link>
      </div>
    </div>
  );
}
