"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext } from "react";
import { ArrowLeft, Settings2 } from "lucide-react";
import { ThemeContext } from "@/context/useContext";
import { can } from "@/lib/permissions";
import SectionsGroup from "@/components/Chadcn-components/Settings/SectionsGroup";

export default function SettingsShell({ children }) {
  const context = useContext(ThemeContext);
  const role =
    context?.webshop?.store_role ??
    (context?.webshop?.is_store_owner === true ? "owner" : null);
  const hasSettingsAccess = can(role, "settings");
  const allowed = hasSettingsAccess;
  const pathname = usePathname();
  const isHome = pathname === "/settings";
  if (!allowed) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Settings2 className="size-5" />
        </span>
        <h1 className="text-xl font-semibold text-foreground">
          Configuración restringida
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Tu rol no tiene permiso para administrar la configuración de esta
          tienda. Contacta con su propietario o administrador.
        </p>
        <Link
          href="/"
          className="mt-5 text-sm font-medium text-primary hover:underline"
        >
          Volver al panel
        </Link>
      </main>
    );
  }

  return (
    <div className="min-h-[calc(100svh-3.5rem)] bg-background">
      <header className="border-b border-border/80 bg-background">
        <div className="mx-auto flex max-w-360 items-center gap-3 px-2 py-2 sm:px-6 lg:px-8">
          {/* Móvil: en subpáginas vuelve al menú; en home vuelve al panel */}
          <Link
            href={isHome ? "/" : "/settings"}
            aria-label={isHome ? "Volver al panel" : "Volver a configuración"}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
          >
            <ArrowLeft className="size-4" />
          </Link>
          {/* Tablet/PC: siempre vuelve al panel */}
          <Link
            href="/"
            aria-label="Volver al panel"
            className="hidden size-9 shrink-0 items-center justify-center rounded-xl border  text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:flex"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              Configuración
            </h1>
          </div>
          <span className="ml-auto hidden rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline-flex">
            Preferencias de la tienda
          </span>
        </div>
      </header>

      {/* Barra sticky: solo tablet/PC y solo dentro de una sección */}
      {!isHome && (
        <div className="sticky top-14 z-30 hidden border-b border-border/80 bg-background/90 backdrop-blur md:block">
          <div className="mx-auto max-w-360 px-3 sm:px-6 lg:px-8">
            <SectionsGroup variant="bar" />
          </div>
        </div>
      )}

      <main className="mx-auto min-w-0 max-w-360 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
