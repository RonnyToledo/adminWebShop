"use client";

import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { serializeForComparison } from "@/utils/hasChanges";

/**
 * Patrón del video: los cambios no se aplican al instante, se acumulan y se
 * pueden revisar ("antes → después") o descartar antes de guardar.
 *
 * - `diffFields` compara el estado guardado (baseline) con el actual.
 * - `ChangesControl` muestra "N cambios · Revisar · Descartar".
 *
 * El guardado sigue siendo el de `FromData` (barra inferior): esto solo agrega
 * el resumen y el descarte, sin tocar tu API.
 */

const defaultFormat = (value) => {
  if (typeof value === "boolean") return value ? "Activado" : "Desactivado";
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.length ? String(value.length) : "—";
  if (typeof value === "object") return "Modificado";
  return String(value);
};

/**
 * @param {object} baseline  valores guardados
 * @param {object} current   valores en edición
 * @param {{key:string,label:string,format?:(value:any, source:object)=>string}[]} fields
 */
export function diffFields(baseline, current, fields) {
  if (!baseline || !current) return [];
  return fields.flatMap(({ key, label, format = defaultFormat }) => {
    if (
      serializeForComparison(baseline[key]) ===
      serializeForComparison(current[key])
    ) {
      return [];
    }
    return [
      {
        key,
        label,
        from: format(baseline[key], baseline),
        to: format(current[key], current),
      },
    ];
  });
}

const plural = (count) => (count === 1 ? "1 cambio" : `${count} cambios`);

export function ChangesControl({ changes, onDiscard }) {
  const [open, setOpen] = useState(false);
  const count = changes.length;
  if (count === 0) return null;

  const discardAll = () => {
    setOpen(false);
    onDiscard();
  };

  return (
    <>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          onClick={() => setOpen(true)}
          className="h-10 gap-2 rounded-xl px-4 text-xs font-medium md:h-9"
        >
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-amber-500"
          />
          <span key={count} className="animate-in fade-in duration-200">
            {plural(count)}
          </span>
          <span className="text-muted-foreground">· Revisar</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onDiscard}
          className="h-10 rounded-xl px-3 text-xs text-muted-foreground md:h-9"
        >
          Descartar
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md gap-0 rounded-xl p-0 max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none">
          <DialogHeader className="p-5 pb-3 text-left">
            <DialogTitle className="text-base">Revisar cambios</DialogTitle>
            <DialogDescription className="text-xs">
              {plural(count)} listos para aplicar. Usa Guardar en la barra
              inferior para confirmarlos.
            </DialogDescription>
          </DialogHeader>

          <ul className="mx-5 max-h-[50dvh] divide-y divide-border overflow-y-auto rounded-xl border border-border">
            {changes.map(({ key, label, from, to }) => (
              <li
                key={key}
                className="flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <span className="shrink-0 text-sm font-medium text-foreground">
                  {label}
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm sm:flex-nowrap">
                  <span className="sr-only">antes:</span>
                  <span className="text-muted-foreground sm:truncate">{from}</span>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground/60"
                  />
                  <span className="sr-only">ahora:</span>
                  <span className="font-medium text-foreground sm:truncate">
                    {to}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <DialogFooter className="flex-row justify-end gap-2 p-5 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={discardAll}
              className="h-11 rounded-xl text-muted-foreground md:h-10"
            >
              Descartar todo
            </Button>
            <Button
              type="button"
              onClick={() => setOpen(false)}
              className="h-11 rounded-xl md:h-10"
            >
              Seguir editando
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
