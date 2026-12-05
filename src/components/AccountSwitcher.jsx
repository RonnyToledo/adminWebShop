"use client";
// ─── components/AccountSwitcher.jsx ──────────────────────────────────────────
// Dropdown de multi-cuenta integrado en el footer del AppSidebar.
// La misma UI se reutiliza en modo `inline` dentro del panel de configuración
// de la navegación móvil, para no duplicar la gestión de cuentas.

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Plus, LogOut, Check, X, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useAccountSwitcher } from "@/lib/useAccountSwitcher";
import { toast } from "sonner";

// Iniciales a partir del nombre o email
function initials(name, email) {
  if (name) {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }
  return (email?.[0] ?? "U").toUpperCase();
}

// Estado y acciones compartidas por el dropdown de escritorio y el inline móvil.
function useAccountPanel() {
  const { accounts, activeId, switching, switchTo, removeAccount } =
    useAccountSwitcher();
  const [removing, setRemoving] = useState(null); // id de la cuenta en proceso de remove

  const handleSwitch = async (id) => {
    if (switching) return;
    try {
      await switchTo(id);
    } catch (err) {
      toast.error("No se pudo cambiar de cuenta", { description: err.message });
    }
  };

  const handleRemove = async (e, id) => {
    e.stopPropagation();
    setRemoving(id);
    try {
      await removeAccount(id);
    } catch (err) {
      toast.error("Error al eliminar cuenta", { description: err.message });
    } finally {
      setRemoving(null);
    }
  };

  return {
    accounts,
    activeId,
    switching,
    removing,
    handleSwitch,
    handleRemove,
  };
}

// Contenido del panel de cuentas. `onClose` añade el botón de cerrar del modo
// inline; en el dropdown flotante se omite porque ya cierra al hacer click fuera.
function AccountPanel({
  accounts,
  activeId,
  switching,
  removing,
  webshop,
  onSwitch,
  onRemove,
  onSignOut,
  onClose,
  showCloseButton = Boolean(onClose),
}) {
  const otherAccounts = accounts.filter((a) => a.id !== activeId);
  const hasOthers = otherAccounts.length > 0;

  return (
    <>
      {/* Header del panel */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-slate-200">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Cuentas
        </p>
        {showCloseButton && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de cuentas"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors duration-150"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Cuenta activa */}
      <div className="px-3 py-2">
        <ActiveAccountRow
          account={accounts.find(
            (a) => a.id === (activeId || webshop?.user?.id),
          )}
          webshop={webshop}
        />
      </div>

      {/* Otras cuentas */}
      {hasOthers && (
        <>
          <div className="mx-3 border-t border-slate-200" />
          <div className="px-3 py-2 space-y-0.5">
            {otherAccounts
              .filter((a) => a.id !== (activeId || webshop?.user?.id))
              .map((account) => (
                <OtherAccountRow
                  key={account.id}
                  account={account}
                  loading={switching && activeId !== account.id}
                  removing={removing === account.id}
                  onSwitch={() => onSwitch(account.id)}
                  onRemove={(e) => onRemove(e, account.id)}
                />
              ))}
          </div>
        </>
      )}

      {/* Footer acciones */}
      <div className="mx-3 border-t border-slate-200" />
      <div className="px-3 py-2 space-y-0.5">
        {/* Añadir cuenta */}
        <Link
          href="/login?add=true"
          onClick={onClose}
          className={cn(
            "flex items-center gap-3 px-3 py-2.5 rounded-xl",
            "text-sm text-slate-600 hover:bg-slate-200 hover:text-slate-900",
            "transition-colors duration-150",
          )}
        >
          <span className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center shrink-0">
            <Plus size={14} className="text-slate-600" />
          </span>
          <span>Añadir cuenta</span>
        </Link>

        {/* Cerrar sesión de la cuenta activa */}
        <button
          type="button"
          onClick={() => {
            onClose?.();
            onSignOut?.();
          }}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl",
            "text-sm text-red-500 hover:bg-red-50",
            "transition-colors duration-150",
          )}
        >
          <span className="w-7 h-7 rounded-full bg-red-50 flex items-center justify-center shrink-0">
            <LogOut size={14} className="text-red-400" />
          </span>
          <span>Cerrar sesión</span>
        </button>
      </div>
    </>
  );
}

export default function AccountSwitcher({ webshop, onSignOut }) {
  const {
    accounts,
    activeId,
    switching,
    removing,
    handleSwitch,
    handleRemove,
  } = useAccountPanel();

  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const toggleRef = useRef(null);

  // Cerrar al hacer click fuera
  useEffect(() => {
    if (!open) return;
    function handleClick(e) {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target) &&
        !toggleRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div className="relative">
      {/* ── Panel flotante ── */}
      {open && (
        <div
          ref={panelRef}
          className={cn(
            "absolute bottom-full left-0 right-0 mb-2 z-60",
            "bg-slate-50 border border-slate-200 rounded-2xl shadow-xl shadow-slate-300/60",
            "overflow-hidden",
          )}
        >
          <AccountPanel
            accounts={accounts}
            activeId={activeId}
            switching={switching}
            removing={removing}
            webshop={webshop}
            onSwitch={(id) => {
              setOpen(false);
              handleSwitch(id);
            }}
            onRemove={handleRemove}
            onSignOut={onSignOut}
            onClose={() => setOpen(false)}
          />
        </div>
      )}

      {/* ── Botón trigger (reemplaza la fila de usuario del sidebar) ── */}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={switching}
        aria-expanded={open}
        aria-label="Cambiar de cuenta"
        className={cn(
          "w-full flex items-center gap-3 px-2 py-2 rounded-xl",
          "hover:bg-slate-200 transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400",
        )}
      >
        {switching ? (
          <span className="w-8 h-8 flex items-center justify-center shrink-0">
            <Loader2 size={18} className="animate-spin text-slate-600" />
          </span>
        ) : (
          <Avatar className="w-8 h-8 shrink-0">
            <AvatarImage
              src={webshop?.user?.image || ""}
              alt={webshop?.user?.name || "Usuario"}
            />
            <AvatarFallback className="bg-slate-200 text-slate-700 text-xs font-semibold">
              {initials(webshop?.user?.name, webshop?.user?.email)}
            </AvatarFallback>
          </Avatar>
        )}

        <div className="flex-1 min-w-0 text-left">
          <p className="text-sm font-semibold text-slate-800 truncate leading-tight">
            {switching ? "Cambiando cuenta…" : webshop?.user?.name || "Usuario"}
          </p>
          <p className="text-[11px] text-slate-500 truncate leading-tight">
            {webshop?.store_role ?? "owner"}
            {accounts.length > 1 && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 text-slate-600 font-medium">
                · {accounts.length} cuentas
              </span>
            )}
          </p>
        </div>

        <ChevronDown
          size={14}
          className={cn(
            "text-slate-400 shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>
    </div>
  );
}

// Variante sin trigger ni panel flotante: se embebe dentro del popover de
// configuración de la barra móvil. Incluye su propio botón de cerrar.
export function AccountSwitcherInline({
  webshop,
  onSignOut,
  onClose,
  showCloseButton = true,
}) {
  const {
    accounts,
    activeId,
    switching,
    removing,
    handleSwitch,
    handleRemove,
  } = useAccountPanel();

  return (
    <div className="bg-slate-50">
      <AccountPanel
        accounts={accounts}
        activeId={activeId}
        switching={switching}
        removing={removing}
        webshop={webshop}
        onSwitch={(id) => {
          onClose?.();
          handleSwitch(id);
        }}
        onRemove={handleRemove}
        onSignOut={onSignOut}
        onClose={onClose}
        showCloseButton={showCloseButton}
      />
    </div>
  );
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function ActiveAccountRow({ account, webshop }) {
  const name = account?.name ?? webshop?.user?.name ?? "Usuario";
  const email = account?.email ?? webshop?.user?.email ?? "";
  const image = account?.avatar ?? webshop?.user?.image ?? "";

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-100">
      <Avatar className="w-8 h-8 shrink-0 ring-2 ring-slate-200">
        <AvatarImage src={image} alt={name} />
        <AvatarFallback className="bg-slate-200 text-slate-700 text-xs font-semibold">
          {initials(name, email)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-800 truncate leading-tight">
          {name}
        </p>
        <p className="text-[11px] text-slate-500 truncate">{email}</p>
        {webshop?.store?.name && (
          <p className="text-[11px] text-slate-600 font-medium truncate">
            {webshop.store.name}
          </p>
        )}
      </div>
      <Check size={14} className="text-slate-600 shrink-0" />
    </div>
  );
}

function OtherAccountRow({ account, loading, removing, onSwitch, onRemove }) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-xl transition-colors duration-150",
        loading || removing ? "opacity-50" : "hover:bg-slate-200",
      )}
    >
      <button
        type="button"
        onClick={onSwitch}
        disabled={loading || removing}
        className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors duration-150 disabled:cursor-not-allowed"
      >
        <Avatar className="w-8 h-8 shrink-0">
          <AvatarImage src={account.avatar || ""} alt={account.name || ""} />
          <AvatarFallback className="bg-slate-200 text-slate-600 text-xs font-semibold">
            {initials(account.name, account.email)}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-700 truncate leading-tight">
            {account.name || account.email}
          </p>
          {account.name && (
            <p className="text-[11px] text-slate-500 truncate">
              {account.email}
            </p>
          )}
          {account.store_name && (
            <p className="text-[11px] text-slate-500 truncate">
              {account.store_name}
            </p>
          )}
        </div>
      </button>

      {/* Quitar cuenta (sin cerrar sesión) — fuera del botón principal */}
      <button
        type="button"
        onClick={onRemove}
        disabled={removing}
        aria-label="Quitar cuenta de la lista"
        className="p-2 rounded-lg text-slate-300 hover:text-red-400 hover:bg-red-50 transition-colors duration-150 shrink-0"
      >
        {removing ? (
          <Loader2 size={12} className="animate-spin" />
        ) : (
          <X size={12} />
        )}
      </button>
    </div>
  );
}
