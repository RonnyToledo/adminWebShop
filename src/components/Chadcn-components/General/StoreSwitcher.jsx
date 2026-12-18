"use client";

import { useContext, useMemo } from "react";
import { Check, ChevronsUpDown, Loader2, Store } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const ROLE_LABELS = {
  owner: "Propietario",
  admin: "Administrador",
  editor: "Editor",
  analyst: "Analista",
  support: "Soporte",
};

export function storeRoleLabel(context) {
  const role = ROLE_LABELS[context?.store_role] ?? context?.store_role ?? "—";
  return context?.access_source === "owner" ? "Propietario" : role;
}

// Superficie compartida: misma "píldora" para tienda única y selector
const PILL =
  "flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white/70 text-left";

/**
 * Selector de tienda de trabajo. Con una sola tienda muestra solo la
 * etiqueta; con varias, un menú. El cambio se valida en el servidor antes de
 * guardar la preferencia.
 */
export default function StoreSwitcher({ ThemeContext }) {
  const { webshop, switchStore, switchingStore } = useContext(ThemeContext);

  const contexts = useMemo(
    () =>
      (webshop?.available_store_contexts ?? []).filter(
        (context) => context.access_enabled,
      ),
    [webshop?.available_store_contexts],
  );

  const selected = useMemo(() => {
    const selectedId =
      webshop?.selected_store_context?.store_id ?? webshop?.store?.UUID;
    return (
      contexts.find((context) => context.store_id === selectedId) ??
      contexts[0] ??
      null
    );
  }, [contexts, webshop?.selected_store_context, webshop?.store?.UUID]);

  if (!selected) return null;

  const label = storeRoleLabel(selected);
  const multiple = contexts.length > 1;

  const details = (
    <span className="hidden min-w-0 sm:block">
      <span className="block max-w-36 truncate text-xs font-semibold leading-tight text-slate-800 lg:max-w-48">
        {selected.store_name}
      </span>
      <span className="block truncate text-[11px] leading-tight text-slate-500">
        {label}
        {selected.store_active === false ? " · Inactiva" : ""}
      </span>
    </span>
  );

  if (!multiple) {
    return (
      <div className={cn(PILL, "hidden px-2.5 py-1.5 sm:flex")}>
        <Store
          size={15}
          strokeWidth={1.9}
          aria-hidden="true"
          className="shrink-0 text-slate-500"
        />
        {details}
      </div>
    );
  }

  const handleSelect = async (storeId) => {
    const result = await switchStore(storeId);
    if (result?.ok) {
      toast.success("Tienda cambiada");
    } else {
      toast.error(result?.error ?? "No se pudo cambiar de tienda");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          PILL,
          "size-10 justify-center transition-colors duration-150 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 sm:size-auto sm:justify-start sm:px-2.5 sm:py-1.5",
          switchingStore && "opacity-60",
        )}
        aria-label={`Tienda de trabajo: ${selected.store_name}. Cambiar de tienda`}
        title={`Tienda de trabajo: ${selected.store_name}`}
        disabled={switchingStore}
      >
        {switchingStore ? (
          <Loader2
            size={15}
            aria-hidden="true"
            className="shrink-0 animate-spin text-slate-500"
          />
        ) : (
          <Store
            size={15}
            strokeWidth={1.9}
            aria-hidden="true"
            className="shrink-0 text-slate-500"
          />
        )}
        {details}
        <ChevronsUpDown
          size={14}
          aria-hidden="true"
          className="hidden shrink-0 text-slate-400 sm:block"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Cambiar de tienda
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {contexts.map((context) => {
          const active = context.store_id === selected.store_id;
          return (
            <DropdownMenuItem
              key={context.store_id}
              onClick={() => {
                if (!active) handleSelect(context.store_id);
              }}
              aria-current={active ? "true" : undefined}
              className="gap-2.5 py-2"
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg",
                  active
                    ? "bg-slate-800 text-white"
                    : "bg-slate-100 text-slate-500",
                )}
              >
                <Store size={15} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {context.store_name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {storeRoleLabel(context)}
                  {context.access_source === "owner"
                    ? " · Tienda propia"
                    : " · Miembro del equipo"}
                  {context.store_active === false ? " · Inactiva" : ""}
                </span>
              </span>
              {active ? (
                <Check
                  size={16}
                  aria-hidden="true"
                  className="shrink-0 text-slate-700"
                />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
