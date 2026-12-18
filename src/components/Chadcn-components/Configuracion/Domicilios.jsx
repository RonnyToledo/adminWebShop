"use client";

import React, { useContext, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Trash2,
  Plus,
  MapPin,
  DollarSign,
  GripVertical,
  TrendingUp,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FromData } from "@/components/globalFunction/fromData";
import { STORE_SECTION_FIELDS } from "@/lib/store-section-contract";

// ─── Tarjeta de estadística ───────────────────────────────────────────────────
function Stat({ label, value, icon: Icon }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/30 p-4">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
          {label}
        </p>
        <p className="mt-1 text-2xl font-medium tabular-nums text-foreground">
          {value}
        </p>
      </div>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
        <Icon className="size-4" />
      </span>
    </div>
  );
}

// ─── Item sortable de zona ────────────────────────────────────────────────────
function SortableZoneItem({ zone, onDelete }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: zone.lugar });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 transition-colors hover:border-primary/30 ${
        isDragging ? "opacity-60 shadow-md" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
          aria-label={`Reordenar ${zone.lugar}`}
        >
          <GripVertical className="h-4 w-4" />
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
          <MapPin className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {zone.lugar}
          </p>
          <p className="text-xs text-muted-foreground">Zona de entrega</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span className="text-sm font-medium tabular-nums text-foreground">
          {zone.precio === 0
            ? "Gratis"
            : `${Number(zone.precio).toLocaleString("es-CU")} CUP`}
        </span>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Eliminar ${zone.lugar}`}
              className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar zona de delivery?</AlertDialogTitle>
              <AlertDialogDescription>
                La zona <strong>&quot;{zone.lugar}&quot;</strong> será eliminada
                permanentemente. Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => onDelete(zone.lugar)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function Domicilios({ ThemeContext, initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const [baselineZones, setBaselineZones] = useState(
    () => initialData?.store?.envios ?? [],
  );
  const [deliveryZones, setDeliveryZones] = useState(() => {
    const zones = Array.isArray(initialData?.store?.envios)
      ? initialData.store.envios
      : [];
    return zones.map((zone) => ({
      lugar: String(zone?.lugar ?? ""),
      precio: Number(zone?.precio ?? 0),
    }));
  });
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [formData, setFormData] = useState({ lugar: "", precio: "" });

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
    // La carga inicial/revalidación viene del servidor. No sincronizamos desde
    // webshop.store en cada render: ese objeto puede contener datos de otras
    // secciones y no debe sobrescribir la edición local de delivery.
    const zones = Array.isArray(initialData.store?.envios)
      ? initialData.store.envios
      : [];

    setDeliveryZones(zones);
    setBaselineZones(zones);
  }, [initialData, setWebshop]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  const precioPromedio =
    deliveryZones.length > 0
      ? deliveryZones.reduce((sum, z) => sum + z.precio, 0) /
        deliveryZones.length
      : 0;
  const precioMax =
    deliveryZones.length > 0
      ? Math.max(...deliveryZones.map((z) => z.precio))
      : 0;

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setDeliveryZones((prev) => {
      const oldIndex = prev.findIndex((z) => z.lugar === active.id);
      const newIndex = prev.findIndex((z) => z.lugar === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const resetForm = () => setFormData({ lugar: "", precio: "" });

  const handleAddZone = () => {
    const lugar = formData.lugar.trim();
    if (!lugar) return;
    if (
      deliveryZones.some((z) => z.lugar.toLowerCase() === lugar.toLowerCase())
    ) {
      toast.error("Esa zona ya existe", {
        description: "Usa otro nombre o elimina la zona anterior.",
      });
      return;
    }
    const newZone = {
      lugar,
      precio: parseFloat(formData.precio) || 0,
    };
    setDeliveryZones((previous) => [...previous, newZone]);
    resetForm();
    setIsAddDialogOpen(false);
  };

  const handleDeleteZone = (lugar) => {
    setDeliveryZones((zones) => zones.filter((z) => z.lugar !== lugar));
  };

  return (
    <FromData
      section="delivery"
      fields={STORE_SECTION_FIELDS.delivery}
      ThemeContext={ThemeContext}
      store={{
        ...webshop.store,
        envios: deliveryZones,
      }}
      baseline={{
        ...webshop.store,
        envios: baselineZones,
      }}
    >
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        {/* Header */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
              Envíos
            </p>
            <h1 className="text-2xl font-normal italic text-foreground">
              Zonas de delivery
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Arrastra para reordenar · El local se activa desde Configuración
            </p>
          </div>

          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                Agregar zona
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nueva zona de delivery</DialogTitle>
                <DialogDescription>
                  Configura el nombre y precio de entrega para esta zona.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="zone-name">Nombre de la zona</Label>
                  <Input
                    id="zone-name"
                    placeholder="Ej: Vedado, Centro Habana..."
                    value={formData.lugar}
                    onChange={(e) =>
                      setFormData({ ...formData, lugar: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="zone-precio">Precio (CUP)</Label>
                  <Input
                    id="zone-precio"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={formData.precio}
                    onChange={(e) =>
                      setFormData({ ...formData, precio: e.target.value })
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    Deja en 0 para entrega gratuita
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    resetForm();
                    setIsAddDialogOpen(false);
                  }}
                >
                  Cancelar
                </Button>
                <Button onClick={handleAddZone} disabled={!formData.lugar}>
                  Agregar zona
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Total zonas"
            value={deliveryZones.length}
            icon={MapPin}
          />
          <Stat
            label="Precio promedio"
            value={`${precioPromedio.toLocaleString("es-CU", {
              maximumFractionDigits: 0,
            })} CUP`}
            icon={DollarSign}
          />
          <Stat
            label="Precio máximo"
            value={`${precioMax.toLocaleString("es-CU")} CUP`}
            icon={TrendingUp}
          />
        </div>

        {/* Lista */}
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
            Lista de zonas
          </p>

          {deliveryZones.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 py-16">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary">
                <MapPin size={22} className="text-muted-foreground" />
              </div>
              <div className="text-center">
                <p className="font-medium text-foreground">
                  Sin zonas configuradas
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Agrega tu primera zona para comenzar
                </p>
              </div>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={deliveryZones.map((z) => z.lugar)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {deliveryZones.map((zone) => (
                    <SortableZoneItem
                      key={zone.lugar}
                      zone={zone}
                      onDelete={handleDeleteZone}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>
    </FromData>
  );
}
