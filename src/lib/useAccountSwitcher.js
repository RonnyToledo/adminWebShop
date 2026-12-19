"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const STORAGE_KEY = "rmu_accounts";
const MAX_ACCOUNTS = 5;

/**
 * Solo se persiste información identificativa no sensible.
 * Los access_token y refresh_token que existían en versiones anteriores
 * se descartan al leer el almacenamiento legado.
 */
function sanitizeAccount(account) {
  if (!account || typeof account !== "object") return null;
  const id = typeof account.id === "string" ? account.id : "";
  const email = typeof account.email === "string" ? account.email : "";
  if (!id || !email) return null;

  return {
    id,
    email,
    name: typeof account.name === "string" ? account.name : null,
    avatar: typeof account.avatar === "string" ? account.avatar : null,
    store_name: typeof account.store_name === "string" ? account.store_name : null,
    addedAt: Number.isFinite(account.addedAt) ? account.addedAt : Date.now(),
  };
}

function writeAccounts(accounts) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts.map(sanitizeAccount).filter(Boolean)));
  } catch {
    // La lista de cuentas es una comodidad; no debe bloquear el acceso.
  }
}

function readAccounts() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    const safe = parsed.map(sanitizeAccount).filter(Boolean).slice(0, MAX_ACCOUNTS);
    // Sobrescribe el formato legado para eliminar tokens que estuvieran guardados.
    if (JSON.stringify(parsed) !== JSON.stringify(safe)) writeAccounts(safe);
    return safe;
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    return [];
  }
}

export function useAccountSwitcher() {
  const [accounts, setAccounts] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [switching, setSwitching] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setAccounts(readAccounts());
  }, []);

  const registerAccount = useCallback((user, extra = {}, remember = true) => {
    if (!user?.id || !user?.email) return;

    setActiveId(user.id);
    if (!remember) {
      setAccounts((previous) => {
        const next = previous.filter((item) => item.id !== user.id);
        writeAccounts(next);
        return next;
      });
      return;
    }

    const account = sanitizeAccount({
      id: user.id,
      email: user.email,
      name: extra.name ?? user.user_metadata?.name ?? null,
      avatar: extra.avatar ?? user.user_metadata?.avatar_url ?? null,
      store_name: extra.store_name ?? null,
      addedAt: Date.now(),
    });
    if (!account) return;

    setAccounts((previous) => {
      const existing = previous.filter((item) => item.id !== account.id);
      const next = [account, ...existing].slice(0, MAX_ACCOUNTS);
      writeAccounts(next);
      return next;
    });
  }, []);

  /**
   * Cambiar de identidad requiere volver a autenticarse con sus credenciales.
   * No se restauran refresh tokens desde localStorage ni se cambia la sesión
   * de Supabase con secretos almacenados en el navegador.
   */
  const switchTo = useCallback((accountId) => {
    const account = accounts.find((item) => item.id === accountId);
    if (!account) throw new Error("Cuenta no encontrada");
    if (account.id === activeId) return;

    setSwitching(true);
    router.push(`/login?add=true&email=${encodeURIComponent(account.email)}`);
  }, [accounts, activeId, router]);

  const removeAccount = useCallback((accountId) => {
    setAccounts((previous) => {
      const next = previous.filter((item) => item.id !== accountId);
      writeAccounts(next);
      return next;
    });
  }, []);

  return {
    accounts,
    activeId,
    switching,
    registerAccount,
    switchTo,
    removeAccount,
  };
}
