"use client";
import React, { useContext, useEffect, useState, useRef } from "react";
import { Switch } from "@/components/ui/switch";
import ImageUploadDrag from "@/components/component/ImageDND";
import Image from "next/image";
import { toast } from "sonner";
import apiClient from "@/lib/apiClient";
import { logoAdmin } from "@/utils/image";
import { Loader2, ImageIcon, ArrowRight, Crown } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

// Crea y libera el blob URL (antes se creaba uno nuevo en cada render).
function useObjectUrl(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function SwitchCard({ title, description, checked, onChange, icon, tone }) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border p-4 ${
        tone === "premium"
          ? "border-amber-500/30 bg-amber-500/5"
          : "border-border bg-secondary/30"
      }`}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          {icon}
          {title}
        </p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export default function EditCategory({ ThemeContext, uid, initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const router = useRouter();
  const [category, setCategory] = useState({
    name: "",
    image: "",
    newImage: "",
    description: "",
    subtienda: false,
    active: true,
    premium: false,
    id: 9999,
  });
  const form = useRef(null);
  const [newImage, setNewImage] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [focused, setFocused] = useState(null);
  const isMobile = useIsMobile();
  const previewUrl = useObjectUrl(newImage);

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  useEffect(() => {
    const found = (webshop?.store?.categoria || []).find(
      (obj) => obj.id == uid,
    );
    if (found) setCategory(found);
  }, [uid, webshop?.store?.categoria]);

  useEffect(() => {
    setCategory((prev) => ({ ...prev, newImage }));
  }, [newImage]);

  async function handleSubmit(e) {
    e.preventDefault();
    setDownloading(true);
    const formData = new FormData();
    Object.keys(category).forEach((key) => {
      const value = category[key];
      if (value instanceof File || value instanceof Blob)
        formData.append(key, value);
      else if (typeof value === "object" && value !== null)
        formData.append(key, JSON.stringify(value));
      else formData.append(key, String(value));
    });
    try {
      const res = await apiClient.put(
        `/api/tienda/${webshop?.store?.sitioweb}/categoria/${category?.id}`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      if (res.status === 200) {
        toast.success("Categoría actualizada", {
          description: "La categoría fue actualizada correctamente.",
        });
        setWebshop({
          ...webshop,
          store: {
            ...webshop?.store,
            categoria: webshop?.store?.categoria.map((obj) =>
              obj.id === category?.id ? res.data : obj,
            ),
          },
        });
        setNewImage(null);
        router.refresh();
      }
    } catch (error) {
      console.error(error);
      toast.error("Error al actualizar", {
        description: "No se pudo actualizar la categoría.",
      });
    } finally {
      setDownloading(false);
    }
  }

  const baseInput =
    "w-full bg-secondary/50 rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none border transition-all duration-200";
  const focusClass = (id) =>
    focused === id
      ? "border-primary ring-2 ring-primary/10"
      : "border-border hover:border-border/60";
  const labelClass = (id) =>
    `block text-[11px] uppercase tracking-[0.12em] font-medium transition-colors duration-200 ${
      focused === id ? "text-primary" : "text-muted-foreground"
    }`;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      {/* Header */}
      <div>
        <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
          Catálogo
        </p>
        <h1 className="text-2xl font-normal italic text-foreground">
          Editar categoría
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {category?.name || "Cargando..."}
        </p>
      </div>

      <form onSubmit={handleSubmit} ref={form} className="space-y-5">
        {/* Imagen */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-secondary/30 p-4">
            <p className="mb-3 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
              <ImageIcon size={11} /> Subir nueva imagen
            </p>
            <ImageUploadDrag setImageNew={setNewImage} imageNew={newImage} />
          </div>

          <div className="flex items-center justify-center rounded-xl border border-border bg-secondary/30 p-4">
            <div className="relative h-28 w-28 overflow-hidden rounded-xl border border-border">
              <Image
                src={previewUrl || category?.image || logoAdmin}
                alt={category?.name || "Categoría"}
                fill
                unoptimized={Boolean(previewUrl)}
                className="object-cover"
              />
            </div>
          </div>
        </div>

        {/* Nombre */}
        <div className="space-y-1.5">
          <label htmlFor="name" className={labelClass("name")}>
            Nombre *
          </label>
          <input
            id="name"
            value={category?.name || ""}
            onChange={(e) => setCategory({ ...category, name: e.target.value })}
            onFocus={() => setFocused("name")}
            onBlur={() => setFocused(null)}
            placeholder="Nombre de la categoría"
            required
            className={`${baseInput} ${focusClass("name")}`}
          />
        </div>

        {/* Descripción (controlado para que se actualice al cargar la categoría) */}
        <div className="space-y-1.5">
          <label htmlFor="description" className={labelClass("desc")}>
            Descripción
          </label>
          <textarea
            id="description"
            rows={3}
            value={category?.description || ""}
            onChange={(e) =>
              setCategory({ ...category, description: e.target.value })
            }
            onFocus={() => setFocused("desc")}
            onBlur={() => setFocused(null)}
            placeholder="Describe brevemente esta categoría..."
            className={`${baseInput} ${focusClass("desc")} resize-none`}
          />
        </div>

        {/* Switches */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SwitchCard
            title="Subtienda"
            description="Mostrar como tienda separada"
            checked={!!category?.subtienda}
            onChange={(v) => setCategory({ ...category, subtienda: v })}
          />
          <SwitchCard
            title="Activa"
            description="Visible en el catálogo"
            checked={!!category?.active}
            onChange={(v) => setCategory({ ...category, active: v })}
          />
          <SwitchCard
            tone="premium"
            title="Premium"
            icon={<Crown size={13} className="text-amber-500" />}
            description="Solo para clientes Premium"
            checked={!!category?.premium}
            onChange={(v) => setCategory({ ...category, premium: v })}
          />
        </div>

        {/* Submit */}
        <div className="sticky bottom-above-nav z-50 flex justify-end p-2 backdrop-blur-lg md:justify-center">
          <Button
            type="submit"
            disabled={downloading}
            size={isMobile ? "lg" : "default"}
            className="flex items-center justify-center gap-2 font-medium disabled:cursor-not-allowed disabled:opacity-40"
          >
            {downloading ? (
              <>
                Guardando...
                <Loader2 size={14} className="animate-spin" />
              </>
            ) : (
              <>
                Guardar <ArrowRight size={14} />
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
