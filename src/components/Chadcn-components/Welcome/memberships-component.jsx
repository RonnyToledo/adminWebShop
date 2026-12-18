"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { LogOut, ExternalLink, Users, Store, User } from "lucide-react";
import { setSelectedStoreContext } from "@/lib/supabaseApi";

const ROLE_LABELS = {
  owner: "Propietario",
  admin: "Administrador",
  editor: "Editor",
  analyst: "Analista",
  support: "Soporte",
};

const TILE =
  "flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground";

export default function MembershipsComponent({ user, memberships }) {
  const router = useRouter();
  const [isRemoving, setIsRemoving] = useState(false);
  const [selectedMembership, setSelectedMembership] = useState(null);
  const [showDialog, setShowDialog] = useState(false);

  const handleRemoveMembership = (membership) => {
    setSelectedMembership(membership);
    setShowDialog(true);
  };

  const confirmRemove = async () => {
    if (!selectedMembership) return;

    setIsRemoving(true);
    try {
      const res = await fetch(
        `/api/team?store_id=${selectedMembership.store_id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
        },
      );

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.message || "Error al desvincularse");
        return;
      }

      toast.success("Te has desvinculado correctamente");
      setShowDialog(false);
      router.refresh();
    } catch (err) {
      toast.error("Error inesperado");
      console.error(err);
    } finally {
      setIsRemoving(false);
    }
  };

  const handleAccessStore = async (membership) => {
    if (!membership.access_enabled) {
      toast.error("Esta membresía está inactiva y no concede acceso.");
      return;
    }
    const result = await setSelectedStoreContext(membership.store_id);
    if (!result?.ok) {
      toast.error(result?.error ?? "No se pudo abrir la tienda.");
      return;
    }
    router.push("/");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header */}
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
            Cuenta
          </p>
          <h1 className="text-2xl font-normal italic text-foreground">
            Mis equipos
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Bienvenido,{" "}
            <span className="font-medium text-foreground">
              {user?.name || user?.email}
            </span>
          </p>
        </div>

        {/* Lista de membresías */}
        {memberships.length > 0 ? (
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
              Tiendas
            </p>

            {memberships.map((membership) => (
              <div
                key={membership.id}
                className="flex flex-col gap-4 rounded-xl border border-border bg-secondary/30 p-4 transition-colors hover:border-primary/30 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className={TILE}>
                    <Store className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {membership.store?.name || "Tienda sin nombre"}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {ROLE_LABELS[membership.store_role] ??
                          membership.store_role}
                      </span>
                      {membership.access_source === "owner" ? (
                        <span>Tienda propia</span>
                      ) : membership.active ? (
                        <span>Miembro del equipo</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          Membresía inactiva
                        </span>
                      )}
                      <span>
                        · Desde{" "}
                        {new Date(membership.created_at).toLocaleDateString(
                          "es-ES",
                        )}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleAccessStore(membership)}
                    disabled={!membership.access_enabled}
                    className="gap-2"
                    title={
                      membership.access_enabled
                        ? undefined
                        : "Membresía inactiva"
                    }
                  >
                    <ExternalLink className="h-4 w-4" />
                    {membership.access_enabled ? "Acceder" : "Sin acceso"}
                  </Button>
                  {membership.access_source === "membership" &&
                  membership.active ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRemoveMembership(membership)}
                      className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <LogOut className="h-4 w-4" />
                      Desvincularse
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-4 py-16">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary">
              <Users size={22} className="text-muted-foreground" />
            </div>
            <div className="text-center">
              <p className="font-medium text-foreground">Sin equipos</p>
              <p className="mt-1 text-sm text-muted-foreground">
                No tienes membresías activas en ningún equipo.
              </p>
            </div>
          </div>
        )}

        {/* Acciones adicionales */}
        <div className="grid gap-3 border-t border-border pt-6 md:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/30 p-4">
            <span className={TILE}>
              <Store className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">
                ¿Quieres crear tu tienda?
              </p>
              <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
                Solicita ser propietario de una nueva tienda
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => router.push("/welcome#request-owner")}
              >
                Solicitar tienda
              </Button>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/30 p-4">
            <span className={TILE}>
              <User className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Perfil</p>
              <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
                Gestiona tu información personal
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => router.push("/user/profile")}
              >
                Ir a perfil
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmación */}
      <AlertDialog open={showDialog} onOpenChange={setShowDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desvincularse del equipo?</AlertDialogTitle>
            <AlertDialogDescription>
              Estás a punto de desvincularte de{" "}
              <strong>{selectedMembership?.store?.name}</strong> como{" "}
              <strong>
                {ROLE_LABELS[selectedMembership?.store_role] ??
                  selectedMembership?.store_role}
              </strong>
              . No podrás acceder a este equipo hasta que te vuelvan a invitar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemove}
              disabled={isRemoving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRemoving ? "Desvinculando..." : "Desvincularse"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
