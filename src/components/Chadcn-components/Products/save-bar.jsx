"use client";

import { CalendarClock, Check } from "lucide-react";
import { toast } from "sonner";
import { useCallback, useContext, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DockButton } from "../shared/workbench";
import { SavingBar } from "../shared/saving-bar";
import { ThemeContext } from "@/context/useContext";
import {
  DEFAULT_STORE_TIME_ZONE,
  formatStoreDate,
  parseStoreWallDateTime,
} from "@/lib/time";

function toStoreInput(value, timeZone) {
  return formatStoreDate(value, timeZone, {
    format: "YYYY-MM-DDTHH:mm",
    locale: "en-US",
    fallback: "",
  });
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
  phase,
  progress,
}) {
  const { webshop } = useContext(ThemeContext);
  const timeZone = webshop?.store?.timezone_name || DEFAULT_STORE_TIME_ZONE;
  const serverNowMs = Date.parse(webshop?.server_now ?? "");
  const serverOffsetMs = Number.isFinite(serverNowMs)
    ? serverNowMs - Date.now()
    : 0;
  const currentInstant = useCallback(
    () => new Date(Date.now() + serverOffsetMs),
    [serverOffsetMs],
  );
  const [open, setOpen] = useState(false);
  const [dateValue, setDateValue] = useState("");

  useEffect(() => {
    if (!open) return;
    const date = scheduledAt ? new Date(scheduledAt) : currentInstant();
    setDateValue(toStoreInput(date, timeZone));
  }, [open, scheduledAt, timeZone, serverNowMs]);

  const confirmSchedule = () => {
    const selectedDate = parseStoreWallDateTime(dateValue, timeZone);
    if (!dateValue || !selectedDate) {
      toast.error("La fecha u hora no existe en la zona horaria de la tienda.");
      return;
    }
    if (selectedDate <= currentInstant()) {
      toast.error("La fecha programada debe ser futura.");
      return;
    }
    setOpen(false);
    onSchedule(selectedDate.toISOString());
  };

  return (
    <>
      <SavingBar
        dirty={hasChanges}
        phase={phase}
        progress={progress}
        missingFields={missingFields}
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
              label="Guardar producto"
              mobileLabel="Guardar"
              onClick={onSave}
              disabled={saving || !canSave || !hasChanges}
            />
          </>
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-xl border border-border bg-background p-5">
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
            min={Number.isFinite(serverNowMs) ? toStoreInput(new Date(serverNowMs + 60000), timeZone) : undefined}
            onChange={(event) => setDateValue(event.target.value)}
            className="mt-2 min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <DialogFooter className="mt-2 -mx-5 -mb-5 flex-row justify-end rounded-b-xl border-0 bg-transparent p-0">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl px-3 text-sm text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmSchedule}
              disabled={!dateValue || !Number.isFinite(serverNowMs) || !(parseStoreWallDateTime(dateValue, timeZone)?.getTime() > serverNowMs)}
              className="min-h-11 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Guardar programación
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
