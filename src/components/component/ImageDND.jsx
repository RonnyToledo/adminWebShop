"use client";

import React, { useCallback, useId, useState } from "react";
import { DndContext, useDroppable } from "@dnd-kit/core";
import { toast } from "sonner";
import { CloudUpload } from "lucide-react";

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

function validateImage(file) {
  if (!file) return false;
  if (!file.type.startsWith("image/")) {
    toast.error("Selecciona un archivo de imagen válido.");
    return false;
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    toast.error("La imagen debe pesar 10 MB o menos.");
    return false;
  }
  return true;
}

function selectImage(files, setImageNew) {
  const file = files[0];
  if (validateImage(file)) setImageNew(file);
}

// ─── Zona de drop interna ─────────────────────────────────────────────────────
function DroppableZone({ children, onFileDrop }) {
  const { setNodeRef } = useDroppable({ id: "image-dropzone" });
  const [dragging, setDragging] = useState(false);

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border-2 border-dashed px-6 py-5 text-center transition-colors ${
        dragging
          ? "border-primary bg-primary/5"
          : "border-border bg-muted/30 hover:bg-muted/50"
      }`}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFileDrop(files);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragEnter={() => setDragging(true)}
      onDragLeave={() => setDragging(false)}
    >
      {children}
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function ImageUploadDrag({ setImageNew }) {
  const inputId = useId();

  const handleDrop = useCallback(
    (acceptedFiles) => selectImage(acceptedFiles, setImageNew),
    [setImageNew],
  );

  return (
    <DndContext>
      <DroppableZone onFileDrop={handleDrop}>
        <div className="space-y-1.5">
          <span className="mx-auto flex size-10 items-center justify-center rounded-full border border-border bg-background text-muted-foreground">
            <CloudUpload size={18} strokeWidth={1.5} />
          </span>
          <div className="flex flex-col text-sm text-muted-foreground">
            <label
              htmlFor={inputId}
              className="cursor-pointer font-medium text-primary hover:underline focus-within:ring-2 focus-within:ring-ring"
            >
              <span>Subir archivo</span>
              <input
                className="sr-only"
                id={inputId}
                name="images"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  selectImage(Array.from(e.target.files ?? []), setImageNew);
                  e.target.value = "";
                }}
              />
            </label>
            <p>o arrastrar y soltar</p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            PNG, JPG, GIF hasta 10 MB · Opcional
          </p>
        </div>
      </DroppableZone>
    </DndContext>
  );
}

// ─── Variante con campo dinámico ──────────────────────────────────────────────
function DroppableZoneWithProps({ children, onFileDrop }) {
  const { setNodeRef } = useDroppable({ id: "image-dropzone-props" });

  return (
    <div
      ref={setNodeRef}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFileDrop(files);
      }}
      onDragOver={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}

export function ImageUploadWithProps({ setImageNew, campo, children }) {
  const handleDrop = useCallback(
    (acceptedFiles) => {
      const file = acceptedFiles[0];
      if (!validateImage(file)) return;
      setImageNew((prev) => ({ ...prev, [campo]: file }));
    },
    [setImageNew, campo],
  );

  return (
    <DndContext>
      <DroppableZoneWithProps onFileDrop={handleDrop}>
        {children}
      </DroppableZoneWithProps>
    </DndContext>
  );
}
