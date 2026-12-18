"use client";

import { useContext, useMemo, useState } from "react";
import { ChevronRight, Loader2, Store } from "lucide-react";
import { toast } from "sonner";
import { storeRoleLabel } from "./StoreSwitcher";

/**
 * Con varias tiendas habilitadas y sin preferencia guardada se exige una
 * selección explícita antes de seguir trabajando.
 */
export default function StoreSelectionGate({ ThemeContext }) {
  const { webshop, switchStore, switchingStore } = useContext(ThemeContext);
  const [pendingStoreId, setPendingStoreId] = useState(null);

  const contexts = useMemo(
    () =>
      (webshop?.available_store_contexts ?? []).filter(
        (context) => context.access_enabled,
      ),
    [webshop?.available_store_contexts],
  );

  const isOpen =
    webshop?.needs_store_selection === true && contexts.length > 1;

  if (!isOpen) return null;

  const handleSelect = async (storeId) => {
    setPendingStoreId(storeId);
    const result = await switchStore(storeId);
    setPendingStoreId(null);
    if (!result?.ok) {
      toast.error(result?.error ?? "No se pudo seleccionar la tienda");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-selection-title"
        aria-describedby="store-selection-description"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/20 animate-in fade-in-0 zoom-in-95 duration-200 motion-reduce:animate-none sm:p-6"
      >
        <div className="mb-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
            RouAdmin
          </p>
          <h2
            id="store-selection-title"
            className="mt-1.5 text-lg font-semibold tracking-[-0.01em] text-slate-900"
          >
            Elige una tienda para continuar
          </h2>
          <p
            id="store-selection-description"
            className="mt-1.5 text-sm leading-relaxed text-slate-500"
          >
            Tu cuenta tiene acceso a varias tiendas. Puedes cambiar de tienda
            cuando quieras desde la barra superior.
          </p>
        </div>

        <ul className="grid max-h-[50vh] gap-2 overflow-y-auto overscroll-contain">
          {contexts.map((context) => {
            const pending = pendingStoreId === context.store_id;
            return (
              <li key={context.store_id}>
                <button
                  type="button"
                  onClick={() => handleSelect(context.store_id)}
                  disabled={switchingStore}
                  className="group/option flex min-h-14 w-full items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-left transition-[border-color,background-color,transform] duration-150 hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 active:scale-[0.99] disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Store size={17} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {context.store_name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {storeRoleLabel(context)}
                      {context.access_source === "owner"
                        ? " · Tienda propia"
                        : " · Miembro del equipo"}
                      {context.store_active === false ? " · Inactiva" : ""}
                    </span>
                  </span>
                  {pending ? (
                    <Loader2
                      size={16}
                      className="shrink-0 animate-spin text-slate-500"
                      aria-label="Seleccionando"
                    />
                  ) : (
                    <ChevronRight
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-slate-300 transition-[color,transform] group-hover/option:translate-x-0.5 group-hover/option:text-slate-500 motion-reduce:transition-none"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
