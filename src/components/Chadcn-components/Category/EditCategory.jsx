"use client";
import React, { useContext, useEffect, useState, useRef } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import ImageUploadDrag from "@/components/component/ImageDND";
import Image from "next/image";
import { toast } from "sonner";
import apiClient from "@/lib/apiClient";
import { logoAdmin } from "@/utils/image";
import { Loader2, ImageIcon, ArrowRight, Crown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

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
  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  useEffect(() => {
    setCategory((webshop?.store?.categoria || []).find((obj) => obj.id == uid));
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
        router.refresh();
        form.current?.reset();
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

  return (
    <div className="p-6 space-y-6 max-w-2xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-[11px] text-primary uppercase tracking-[0.18em] font-medium mb-1">
          Catálogo
        </p>
        <h1 className="text-2xl font-normal text-foreground italic">
          Editar categoría
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {category?.name || "Cargando..."}
        </p>
      </div>

      <form onSubmit={handleSubmit} ref={form} className="space-y-5">
        {/* Imagen */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Upload */}
          <div className="bg-secondary/30 border border-border rounded-xl p-4">
            <p className="text-[11px] text-muted-foreground uppercase tracking-widest font-medium mb-3 flex items-center gap-1.5">
              <ImageIcon size={11} /> Subir nueva imagen
            </p>
            <ImageUploadDrag setImageNew={setNewImage} imageNew={newImage} />
          </div>

          {/* Preview */}
          <div className="bg-secondary/30 border border-border rounded-xl p-4 flex items-center justify-center">
            <div className="relative w-28 h-28 rounded-xl overflow-hidden border border-border">
              <Image
                src={
                  newImage
                    ? URL.createObjectURL(newImage)
                    : category?.image || logoAdmin
                }
                alt={category?.name || "Categoría"}
                fill
                className="object-cover"
              />
            </div>
          </div>
        </div>

        {/* Nombre */}
        <div className="space-y-1.5">
          <label
            htmlFor="name"
            className={`block text-[11px] uppercase tracking-[0.12em] font-medium transition-colors duration-200 ${focused === "name" ? "text-primary" : "text-muted-foreground"}`}
          >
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

        {/* Descripción */}
        <div className="space-y-1.5">
          <label
            htmlFor="description"
            className={`block text-[11px] uppercase tracking-[0.12em] font-medium transition-colors duration-200 ${focused === "desc" ? "text-primary" : "text-muted-foreground"}`}
          >
            Descripción
          </label>
          <textarea
            id="description"
            rows={3}
            defaultValue={category?.description || ""}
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
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-secondary/30">
            <div>
              <p className="text-sm font-medium text-foreground">Subtienda</p>
              <p className="text-xs text-muted-foreground">
                Mostrar como tienda separada
              </p>
            </div>
            <Switch
              checked={!!category?.subtienda}
              onCheckedChange={(v) =>
                setCategory({ ...category, subtienda: v })
              }
            />
          </div>
          <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-secondary/30">
            <div>
              <p className="text-sm font-medium text-foreground">Activa</p>
              <p className="text-xs text-muted-foreground">
                Visible en el catálogo
              </p>
            </div>
            <Switch
              checked={!!category?.active}
              onCheckedChange={(v) => setCategory({ ...category, active: v })}
            />
          </div>
          <div className="flex items-center justify-between p-4 rounded-xl border border-amber-500/30 bg-amber-500/5">
            <div>
              <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                <Crown size={13} className="text-amber-500" /> Premium
              </p>
              <p className="text-xs text-muted-foreground">
                Solo para clientes Premium
              </p>
            </div>
            <Switch
              checked={!!category?.premium}
              onCheckedChange={(v) => setCategory({ ...category, premium: v })}
            />
          </div>
        </div>

        {/* Submit */}
        <div className="sticky bottom-above-nav flex justify-end md:justify-center p-2 backdrop-blur-lg z-50">
          <Button
            type="submit"
            disabled={downloading}
            whileHover={{ scale: downloading ? 1 : 1.02 }}
            whileTap={{ scale: downloading ? 1 : 0.98 }}
            size={isMobile ? "lg" : "default"}
            className=" flex items-center justify-center  disabled:opacity-40 disabled:cursor-not-allowed font-medium"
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
