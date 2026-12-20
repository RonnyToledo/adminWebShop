"use client";

import React from "react";
import { useContext, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Eye,
  Layers,
  LoaderCircle,
  Sparkles,
  Tag as TagIcon,
} from "lucide-react";
import { DirtyStatus, WorkbenchHeader } from "../shared/workbench";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useSaveProgress } from "../shared/saving-bar";
import { ModeToggle } from "./mode-toggle";
import { QuickEssentials } from "./quick-essentials";
import { SaveBar } from "./save-bar";
import { SectionCard } from "./section-card";
import VariantsManager, { makeDefaultVariant } from "./VariantsManager";
import { CombosSection } from "./sections/combos-section";
import { InfoSectionsEditor } from "./sections/info-sections";
import { TagsSection } from "./sections/tags-section";
import { VisibilitySection } from "./sections/visibility-section";
import { ThemeContext } from "@/context/useContext";
// ─── ProductEditForm ──────────────────────────────────────────────────────────

export function ProductEditForm({
  product,
  onProductChange,
  hasChanges = false,
  saving,
  variantImageBlobs,
  setVariantImageBlobs,
  currencies: currenciesProp,
  categories: categoriesProp,
  peers: peersProp,
  onSave,
  onCreateCategory,
  phase,
  progress,
}) {
  const { webshop } = useContext(ThemeContext);
  const serverNowMs = Date.parse(webshop?.server_now ?? "");
  const now = Number.isFinite(serverNowMs) ? new Date(serverNowMs) : null;
  // Fallback a webshop si no vienen por props (compatible con Specific.jsx)
  const currencies = currenciesProp ?? webshop?.store?.monedas ?? [];
  const categories = categoriesProp ?? webshop?.store?.categoria ?? [];
  const peers = peersProp ?? webshop?.products ?? [];
  // Asegurar al menos una variante default al montar
  useEffect(() => {
    const variants = product?.product_variants ?? [];
    if (variants.length === 0) {
      onProductChange((prev) => ({
        ...prev,
        product_variants: [makeDefaultVariant(0, 0, 0)],
      }));
    }
  }, [
    onProductChange,
    product?.product_variants,
    product?.product_variants.length,
  ]);

  // Modo rápido/detallado: si ya tiene datos avanzados, abrir en detallado
  const hasAdvancedData = useMemo(() => {
    const realVariants = (product.product_variants ?? []).filter(
      (v) => !v.default_variant,
    );
    const filledInfo = (product.info_sections ?? []).some(
      (s) => s.id !== "description" || s.content.trim().length > 0,
    );
    return (
      realVariants.length > 0 ||
      filledInfo ||
      (product.combos ?? []).length > 0 ||
      (product.caracteristicas ?? []).length > 0
    );
  }, [product]);

  const [mode, setMode] = useState(hasAdvancedData ? "detallado" : "rapido");
  const [showAdvanced, setShowAdvanced] = useState(hasAdvancedData);
  const [improvingDescription, setImprovingDescription] = useState(false);
  const [currencyChanged, setCurrencyChanged] = useState(false);

  // ── Helpers de actualización ──────────────────────────────────────────────
  const update = (field, value) =>
    onProductChange((prev) => ({ ...prev, [field]: value }));

  const updateDefaultVariant = (patch) =>
    onProductChange((prev) => ({
      ...prev,
      product_variants: (prev.product_variants ?? []).map((v) =>
        v.default_variant ? { ...v, ...patch } : v,
      ),
    }));

  const handleCurrencyChange = (currencyId) => {
    if (String(currencyId) === String(product.default_moneda)) return;

    onProductChange((prev) => ({
      ...prev,
      default_moneda: currencyId,
      product_variants: (prev.product_variants ?? []).map((variant) => ({
        ...variant,
        old_price: null,
        oldPrice: null,
      })),
    }));
    setCurrencyChanged(true);
  };

  async function improveDescription() {
    if (!product.title?.trim()) {
      toast.error(
        "Escribe el nombre del producto antes de mejorar la descripción.",
      );
      return;
    }

    const sections = product.info_sections ?? [];
    const description =
      sections.find((section) => section.id === "description")?.content ||
      product.descripcion ||
      product.description ||
      "";
    const category = categories.find(
      (item) =>
        String(item?.id ?? item?.categoryId ?? item?.codigo) ===
        String(product.caja),
    );
    const facts = {
      nombre: product.title,
      categoria: category?.name ?? category?.nombre ?? "",
      descripcion_actual: description,
      detalles: sections
        .filter((section) => section.id !== "description" && section.content)
        .map((section) => ({
          seccion: section.label,
          contenido: section.content,
        })),
      variantes: (product.product_variants ?? [])
        .filter(
          (variant) =>
            variant.label || Object.keys(variant.attributes ?? {}).length,
        )
        .map((variant) => ({
          nombre: variant.label,
          opciones: variant.attributes,
        })),
    };
    const prompt = [
      "Mejora y adapta la descripción de este producto para su catálogo.",
      "Corrige la redacción y usa un tono claro, atractivo y conciso.",
      "Usa solo los datos proporcionados: no inventes beneficios, ingredientes, medidas ni características.",
      "Devuelve únicamente el texto de la descripción, sin título ni explicaciones.",
      JSON.stringify(facts).slice(0, 2500),
    ].join("\n\n");

    setImprovingDescription(true);
    try {
      const formData = new FormData();
      formData.append("text", prompt);
      const response = await fetch("/api/gemini", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "No se pudo generar la descripción.");
      }

      const improved = String(payload?.result ?? "").trim();
      if (!improved) throw new Error("La IA no devolvió una descripción.");

      onProductChange((previous) => {
        const updatedSections = [...(previous.info_sections ?? [])];
        const descriptionIndex = updatedSections.findIndex(
          (section) => section.id === "description",
        );
        if (descriptionIndex === -1) {
          updatedSections.unshift({
            id: "description",
            label: "Descripción",
            icon: "FileText",
            content: improved,
            order: 0,
          });
        } else {
          updatedSections[descriptionIndex] = {
            ...updatedSections[descriptionIndex],
            content: improved,
          };
        }
        return {
          ...previous,
          descripcion: improved,
          info_sections: updatedSections,
        };
      });
      toast.success("Descripción mejorada. Revisa el texto antes de guardar.");
    } catch (error) {
      console.error("No se pudo mejorar la descripción del producto:", error);
      toast.error("No se pudo mejorar la descripción.", {
        description: error?.message,
      });
    } finally {
      setImprovingDescription(false);
    }
  }

  // ── Datos derivados ───────────────────────────────────────────────────────
  const defaultVariant =
    (product.product_variants ?? []).find((v) => v.default_variant) ??
    (product.product_variants ?? [])[0];

  const realVariants = (product.product_variants ?? []).filter(
    (v) => !v.default_variant,
  );
  const filledInfoSections = (product.info_sections ?? []).filter(
    (s) => s.content.trim().length > 0,
  );

  // ── Validación mínima ─────────────────────────────────────────────────────
  const missing = [];
  if (!product.title?.trim()) missing.push("nombre");
  if (!product.caja) missing.push("categoría");
  const priceTotal =
    product.product_variants?.reduce((acc, v) => acc + (v.price ?? 0), 0) ?? 0;
  if (!priceTotal) missing.push("precio");
  const canSave = missing.length === 0;

  const advancedVisible = mode === "detallado" || showAdvanced;

  // ── Imagen principal (primera variante default) ───────────────────────────
  const defaultVariantBlob = defaultVariant
    ? (variantImageBlobs.get(defaultVariant.id) ?? null)
    : null;

  // La imagen principal sale únicamente de la variante default —
  // Products no tiene (ni debe tener) columna image.
  const persistedMainImage =
    typeof defaultVariant?.image === "string" && defaultVariant.image.trim()
      ? defaultVariant.image
      : null;

  const handleMainImageSelect = (file) => {
    if (!defaultVariant) return;
    if (!file) {
      setVariantImageBlobs((m) => {
        const next = new Map(m);
        next.delete(defaultVariant.id);
        return next;
      });
      updateDefaultVariant({ image: null });
    } else {
      setVariantImageBlobs((m) => {
        const next = new Map(m);
        next.set(defaultVariant.id, file);
        return next;
      });
    }
  };

  const isNewProduct = !product.productId || product.productId === "new";

  return (
    <div className="w-full min-w-0 space-y-6 pb-2">
      {/* Header con toggle de modo y estado de guardado */}
      <WorkbenchHeader
        eyebrow={isNewProduct ? "Catálogo · Nuevo" : "Catálogo · Editar"}
        title={isNewProduct ? "Nuevo producto" : "Editar producto"}
        description={
          mode === "rapido"
            ? "Completa lo esencial y publica. Después puedes agregar más detalles."
            : "Configura todos los detalles del producto."
        }
        status={<DirtyStatus dirty={hasChanges} saving={saving} />}
        actions={
          <ModeToggle
            mode={mode}
            onChange={(m) => {
              setMode(m);
              if (m === "detallado") setShowAdvanced(true);
            }}
          />
        }
      />

      {/* TARJETA ESENCIAL — siempre visible */}
      <QuickEssentials
        product={product}
        currencies={currencies}
        categories={categories}
        imageBlob={defaultVariantBlob}
        imageUrl={persistedMainImage}
        stock={defaultVariant?.stock || 1}
        priceCompra={defaultVariant?.priceCompra ?? 0}
        embalaje={defaultVariant?.embalaje ?? 0}
        onTitleChange={(v) => update("title", v)}
        onCategoryChange={(v) => update("caja", v)}
        onCurrencyChange={handleCurrencyChange}
        onPriceCompraChange={(v) => updateDefaultVariant({ priceCompra: v })}
        onEmbajajeChange={(v) => updateDefaultVariant({ embalaje: v })}
        onStockChange={(v) => updateDefaultVariant({ stock: v })}
        onPriceChange={(v) => {
          const currentPrice = Number(defaultVariant?.price) || 0;
          const newPrice = Number(v) || 0;
          const patch = { price: newPrice };
          // Solo capturar old_price cuando el precio baja
          if (newPrice < currentPrice && currentPrice > 0) {
            patch.old_price = currentPrice;
          }
          updateDefaultVariant(patch);
        }}
        onOldPriceChange={(v) => updateDefaultVariant({ old_price: v })}
        onImageSelect={handleMainImageSelect}
        onCreateCategory={onCreateCategory}
        secondaryImages={defaultVariant?.secondary_images ?? []}
        onSecondaryImagesChange={(imgs) =>
          updateDefaultVariant({ secondary_images: imgs })
        }
      />
      {currencyChanged && (
        <p
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
        >
          Se conservan los importes, pero se eliminaron los precios anteriores
          porque pertenecían a otra moneda. Revisa los precios antes de guardar.
        </p>
      )}

      {/* ── Secciones de información ── */}
      <SectionCard
        title="Secciones de información"
        description="Descripción, ingredientes, modo de uso, advertencias..."
        icon={BookOpen}
        defaultOpen={true}
        summary={
          filledInfoSections.length > 0
            ? `${filledInfoSections.length} ${filledInfoSections.length === 1 ? "sección completada" : "secciones completadas"}`
            : "Sin contenido · agrega una descripción"
        }
        badge={
          filledInfoSections.length > 0
            ? `${filledInfoSections.length}`
            : undefined
        }
      >
        <div className="mb-3 flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={improveDescription}
            disabled={improvingDescription || !product.title?.trim()}
          >
            {improvingDescription ? (
              <LoaderCircle className="mr-2 size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="mr-2 size-4" aria-hidden="true" />
            )}
            {improvingDescription ? "Mejorando..." : "Mejorar con RouAI"}
          </Button>
        </div>
        <InfoSectionsEditor
          sections={product.info_sections ?? []}
          onChange={(sections) => update("info_sections", sections)}
        />
      </SectionCard>

      {/* SECCIÓN AVANZADA */}
      {!advancedVisible ? (
        <button
          type="button"
          onClick={() => setShowAdvanced(true)}
          className="group flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-border bg-card px-4 py-4 text-left transition-colors hover:border-primary/40 hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <Layers size={16} aria-hidden="true" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground">
              Agregar más detalles
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Variantes · descripción · combos · etiquetas · visibilidad
            </p>
          </div>
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground hidden sm:block">
            Opcional
          </span>
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.08em]">
              Más detalles
            </h2>
            {mode === "rapido" && (
              <button
                type="button"
                onClick={() => setShowAdvanced(false)}
                className="min-h-8 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Ocultar
              </button>
            )}
          </div>

          {/* ── Variantes — solo modo detallado ── */}
          {mode === "detallado" && (
            <SectionCard
              title="Foto, precio y variantes"
              description="Imagen, precio, stock y opciones del producto (colores, tallas, etc.)"
              icon={Layers}
              defaultOpen={realVariants.length > 0 || mode === "detallado"}
              summary={
                realVariants.length > 0
                  ? `${realVariants.length} ${realVariants.length === 1 ? "variante" : "variantes"} configurada${realVariants.length === 1 ? "" : "s"}`
                  : "Sin variantes · usa precio único"
              }
              badge={
                realVariants.length > 0 ? `${realVariants.length}` : undefined
              }
            >
              <VariantsManager
                variants={product.product_variants ?? []}
                onChange={(variants) => update("product_variants", variants)}
                variantImageBlobs={variantImageBlobs}
                setVariantImageBlobs={setVariantImageBlobs}
                currencies={currencies}
                defaultMonedaId={product.default_moneda}
              />
            </SectionCard>
          )}

          {/* ── Combos sugeridos ── */}
          <SectionCard
            title="Combos sugeridos"
            description="Productos que aparecerán como 'Queda bien con...'"
            icon={Sparkles}
            defaultOpen={(product.combos ?? []).length > 0}
            summary={
              (product.combos ?? []).length > 0
                ? `${product.combos.length}/4 productos sugeridos`
                : "Sin combos sugeridos"
            }
            badge={
              (product.combos ?? []).length > 0
                ? `${product.combos.length}`
                : undefined
            }
          >
            <CombosSection
              selected={product.combos ?? []}
              currentProductId={product.productId ?? ""}
              allProducts={peers}
              onChange={(combos) => update("combos", combos)}
            />
          </SectionCard>

          {/* ── Etiquetas ── */}
          <SectionCard
            title="Etiquetas"
            description="Ayudan a filtrar y buscar tus productos"
            icon={TagIcon}
            defaultOpen={(product.caracteristicas ?? []).length > 0}
            summary={
              (product.caracteristicas ?? []).length > 0
                ? product.caracteristicas.slice(0, 3).join(", ") +
                  (product.caracteristicas.length > 3
                    ? `, +${product.caracteristicas.length - 3}`
                    : "")
                : "Sin etiquetas"
            }
            badge={
              (product.caracteristicas ?? []).length > 0
                ? `${product.caracteristicas.length}`
                : undefined
            }
          >
            <TagsSection
              tags={product.caracteristicas ?? []}
              onChange={(tags) => update("caracteristicas", tags)}
            />
          </SectionCard>

          {/* ── Visibilidad ── */}
          <SectionCard
            title="Visibilidad y opciones"
            description="Cómo se muestra el producto en la tienda"
            icon={Eye}
            defaultOpen={mode === "detallado"}
            summary={
              <span className="flex items-center gap-1.5">
                <span
                  className={
                    product.visible
                      ? "text-foreground font-medium"
                      : "text-muted-foreground"
                  }
                >
                  {product.visible ? "Visible" : "Oculto"}
                </span>
                <span className="text-muted-foreground/50">·</span>
                <span
                  className={
                    product.venta
                      ? "text-foreground font-medium"
                      : "text-muted-foreground"
                  }
                >
                  {product.venta ? "A la venta" : "No comprable"}
                </span>
                {product.span && (
                  <>
                    <span className="text-muted-foreground/50">·</span>
                    <span className="text-foreground font-medium">
                      Destacado
                    </span>
                  </>
                )}
              </span>
            }
          >
            <VisibilitySection
              visible={product.visible}
              venta={product.venta}
              favorito={product.favorito}
              onChange={(patch) =>
                onProductChange((prev) => ({ ...prev, ...patch }))
              }
            />
          </SectionCard>
        </div>
      )}

      {/* SaveBar sticky */}
      <SaveBar
        hasChanges={hasChanges}
        saving={saving}
        canSave={canSave}
        missingFields={missing}
        phase={phase}
        progress={progress}
        onSave={onSave}
        onSchedule={(publishAt) => {
          update("publish_at", publishAt);
          onSave(publishAt);
        }}
        canSchedule={
          canSave &&
          (!product.productId ||
            !product.visible ||
            (product.publish_at && now && new Date(product.publish_at) > now))
        }
        scheduledAt={product.publish_at}
      />
    </div>
  );
}

export default ProductEditForm;
