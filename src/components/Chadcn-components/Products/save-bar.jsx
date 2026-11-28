"use client";

import { CalendarClock, Check } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DockButton,
  SaveStatusText,
  StickyActionBar,
} from "../shared/workbench";

// "YYYY-MM-DDTHH:mm" en hora local (lo que espera datetime-local).
function toLocalInput(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

export function SaveBar({
  hasChanges,
  saving,
  canSave,
  missingFields,
  onSave,
  onSchedule,
  canSchedule = false,
  scheduledAt,
}) {
  const [open, setOpen] = useState(false);
  const [dateValue, setDateValue] = useState("");

  useEffect(() => {
    if (!open) return;
    const date = scheduledAt ? new Date(scheduledAt) : new Date();
    setDateValue(toLocalInput(date));
  }, [open, scheduledAt]);

  const confirmSchedule = () => {
    const selectedDate = new Date(dateValue);
    if (!dateValue || Number.isNaN(selectedDate.getTime())) return;
    if (selectedDate <= new Date()) return;
    setOpen(false);
    onSchedule(selectedDate.toISOString());
  };

  return (
    <>
      <StickyActionBar
        status={
          <SaveStatusText
            dirty={hasChanges}
            saving={saving}
            missingFields={missingFields}
          />
        }
        actions={
          <>
            <DockButton
              variant="outline"
              compact
              icon={CalendarClock}
              label="Programar"
              onClick={() => setOpen(true)}
              disabled={saving || !canSchedule}
            />
            <DockButton
              icon={Check}
              label={saving ? "Guardando..." : "Guardar producto"}
              mobileLabel={saving ? "Guardando" : "Guardar"}
              loading={saving}
              onClick={onSave}
              disabled={saving || !canSave || !hasChanges}
            />
          </>
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-xl border border-border bg-background p-5 shadow-2xl">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base">
              Programar publicación
            </DialogTitle>
            <DialogDescription className="text-xs">
              El producto se guardará y aparecerá automáticamente en esa fecha.
            </DialogDescription>
          </DialogHeader>
          <label
            htmlFor="schedule-publish-at"
            className="mt-2 block text-xs font-medium text-foreground"
          >
            Fecha y hora
          </label>
          <input
            id="schedule-publish-at"
            type="datetime-local"
            value={dateValue}
            min={toLocalInput(new Date(Date.now() + 60000))}
            onChange={(event) => setDateValue(event.target.value)}
            className="mt-2 min-h-11 w-full rounded-xl border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <DialogFooter className="mt-2 -mx-5 -mb-5 flex-row justify-end rounded-b-xl border-0 bg-transparent p-0">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl px-3 text-sm text-muted-foreground hover:bg-accent"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmSchedule}
              disabled={!dateValue || new Date(dateValue) <= new Date()}
              className="min-h-11 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40"
            >
              Guardar programación
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
