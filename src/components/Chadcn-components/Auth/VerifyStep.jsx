"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getSupabaseClient } from "@/lib/supabase";
import { OtpInput } from "./AuthKit";

export default function VerifyStep({ email, nextPath, onBack }) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(30);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const verify = async (token) => {
    setLoading(true);
    const { error } = await getSupabaseClient().auth.verifyOtp({
      email,
      token,
      type: "signup",
    });
    if (error) {
      toast.error("Código inválido o expirado", { description: error.message });
      setCode("");
      setLoading(false);
      return;
    }
    window.location.assign(nextPath);
  };

  const resend = async () => {
    const { error } = await getSupabaseClient().auth.resend({
      type: "signup",
      email,
    });
    if (error) {
      return toast.error("No se pudo reenviar", { description: error.message });
    }
    toast.success("Código reenviado");
    setCooldown(30);
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Enviamos un código de 6 dígitos a{" "}
        <span className="text-foreground font-medium">{email}</span>
      </p>

      <OtpInput
        value={code}
        disabled={loading}
        onChange={(v) => {
          setCode(v);
          if (v.length === 6) verify(v);
        }}
      />

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={onBack}
          className="text-muted-foreground hover:text-primary transition-colors"
        >
          ← Cambiar correo
        </button>
        <button
          type="button"
          onClick={resend}
          disabled={cooldown > 0}
          className="text-primary font-medium disabled:text-muted-foreground disabled:cursor-not-allowed"
        >
          {cooldown > 0 ? `Reenviar en ${cooldown}s` : "Reenviar código"}
        </button>
      </div>
    </div>
  );
}
