"use client";

import React, { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { ProductImage, useObjectUrl, validateImageFile } from "./image-utils";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

// Máximo de imágenes adicionales por variante (separadas de la imagen principal).
export const MAX_VARIANT_SECONDARY_IMAGES = 3;

// Miniatura para archivos locales pendientes de subir.
function PendingThumb({ file }) {
  const url = useObjectUrl(file);
  if (!url) return null;
  return <ProductImage src={url} alt="Imagen adicional pendiente" sizes="180px" />;
}

/**
 * Galería de imágenes adicionales de una variante (máx. 3).
 * - `images`: URLs persistidas (array de strings).
 * - `pending`: archivos locales que aún no se subieron (array de File).
 * - `onChange(nextImages, nextPending)` notifica cambios de ambas listas.
 */
export function VariantSecondaryImages({
  images = [],
  pending = [],
  onChange,
  max = MAX_VARIANT_SECONDARY_IMAGES,
  allowFiles = false,
  onAddUrl,
}) {
  const total = images.length + pending.length;
  const canAdd = total < max && allowFiles;
  const fileRef = useRef(null);

  const addFiles = (fileList) => {
    const room = max - total;
    if (room <= 0) return;
    const accepted = [];
    for (const file of fileList) {
      if (accepted.length >= room) break;
      if (!validateImageFile(file)) continue;
      if (
        pending.some((p) => p.name === file.name && p.size === file.size) ||
        accepted.some((p) => p.name === file.name && p.size === file.size)
      ) {
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length > 0) onChange([...images], [...pending, ...accepted]);
  };

  const removeImage = (index) => {
    onChange(images.filter((_, i) => i !== index), pending);
  };

  const removePending = (index) => {
    onChange(images, pending.filter((_, i) => i !== index));
  };

  const slots = [];
  for (let i = 0; i < max; i++) {
    if (i < images.length) {
      slots.push({ kind: "url", url: images[i], index: i });
    } else if (i < total) {
      slots.push({ kind: "pending", file: pending[i - images.length], index: i });
    }
  }

  const [secondaryUrlValue, setSecondaryUrlValue] = useState("");

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Fotos adicionales
        </p>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {total}/{max}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {slots.map((slot) =>
          slot.kind === "url" ? (
            <div
              key={`url-${slot.index}`}
              className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-secondary"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slot.url}
                alt={`Foto adicional ${slot.index + 1}`}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeImage(slot.index)}
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-md bg-black/60 text-white opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                aria-label={`Quitar foto ${slot.index + 1}`}
                title="Quitar"
              >
                <X size={10} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div
              key={`pending-${slot.index}`}
              className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-secondary"
            >
              <PendingThumb file={slot.file} />
              <button
                type="button"
                onClick={() => removePending(slot.index - images.length)}
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-md bg-black/60 text-white opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                aria-label={`Quitar foto ${slot.index - images.length + 1}`}
                title="Quitar"
              >
                <X size={10} aria-hidden="true" />
              </button>
            </div>
          ),
        )}
        {canAdd && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="aspect-square rounded-lg border-2 border-dashed border-border bg-secondary/30 hover:border-primary/50 hover:bg-accent/40 transition-colors flex flex-col items-center justify-center gap-1 text-muted-foreground"
            aria-label="Agregar foto adicional"
          >
            <Plus size={14} aria-hidden="true" />
            <span className="text-[11px]">Agregar</span>
          </button>
        )}
      </div>

      {allowFiles && (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      )}
      {typeof onAddUrl === "function" && (
        <div className="flex gap-2">
          <Input
            value={secondaryUrlValue}
            onChange={(e) => setSecondaryUrlValue(e.target.value)}
            placeholder="URL de imagen adicional"
            aria-label="URL de imagen adicional"
            className="h-9 rounded-lg text-xs"
          />
          <button
            type="button"
            onClick={() => {
              const url = secondaryUrlValue.trim();
              if (!url) return;
              if (images.includes(url)) {
                toast.info("Esa imagen ya fue agregada");
                return;
              }
              if (images.length >= max) {
                toast.info("Máximo " + max + " fotos adicionales");
                return;
              }
              onAddUrl(url);
              setSecondaryUrlValue("");
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Plus size={12} aria-hidden="true" />
            Agregar
          </button>
        </div>
      )}
      <p className="text-[11px] leading-tight text-muted-foreground">
        Hasta {max} fotos adicionales por variante.
      </p>
    </div>
  );
}
