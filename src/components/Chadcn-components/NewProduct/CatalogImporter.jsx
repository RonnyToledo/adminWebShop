"use client";

import React, { useContext, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import axios from "axios";
import { toast } from "sonner";
import {
  Upload,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  ArrowRight,
  BadgeCheck,
  ImagePlus,
  AlertTriangle,
} from "lucide-react";

import { ThemeContext } from "@/context/useContext";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  detectColumnMapping,
  buildImportRow,
  validateImportRow,
  matchEntityByHint,
  isRemoteImageUrl,
  parseNumber,
  resolveImportedVariantImage,
} from "@/lib/catalog-import/normalize";
import { ImportPreviewTable } from "./ImportPreviewTable";
import { useRouter } from "next/navigation";
import {
  buildCategorySelectItems,
  buildCurrencySelectItems,
  getCategoryLabel,
  getCategoryValue,
  getCurrencyLabel,
  getCurrencyValue,
  resolveCategoryValue,
  resolveCurrencyValue,
} from "@/lib/catalog-options";

const STEPS = {
  UPLOAD: "upload",
  PREVIEW: "preview",
  RESULT: "result",
};
const IMPORT_BATCH_SIZE = 100;
const STEP_LIST = [
  { id: STEPS.UPLOAD, label: "Archivo" },
  { id: STEPS.PREVIEW, label: "Revisar" },
  { id: STEPS.RESULT, label: "Resultado" },
];

function Stepper({ current }) {
  const currentIndex = STEP_LIST.findIndex((s) => s.id === current);
  return (
    <ol
      aria-label="Progreso de la importación"
      className="flex items-center gap-2 text-xs"
    >
      {STEP_LIST.map((item, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        return (
          <li
            key={item.id}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-2"
          >
            <span
              className={`flex size-5 items-center justify-center rounded-full text-[11px] font-medium tabular-nums ${
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {done ? <CheckCircle2 size={12} aria-hidden="true" /> : index + 1}
            </span>
            <span
              className={
                active
                  ? "font-medium text-foreground"
                  : "text-muted-foreground"
              }
            >
              {item.label}
            </span>
            {index < STEP_LIST.length - 1 && (
              <span
                aria-hidden="true"
                className="h-px w-6 bg-border sm:w-10"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function CatalogImporter() {
  const { webshop } = useContext(ThemeContext);
  const router = useRouter();

  const categories = useMemo(
    () => webshop?.store?.categoria ?? [],
    [webshop?.store?.categoria],
  );
  const currencies = useMemo(
    () => webshop?.store?.monedas ?? [],
    [webshop?.store?.monedas],
  );
  const defaultCurrencyId = useMemo(
    () => getCurrencyValue(currencies.find((c) => c.defecto)),
    [currencies],
  );
  const categoryItems = useMemo(
    () => buildCategorySelectItems(categories),
    [categories],
  );
  const currencyItems = useMemo(
    () => buildCurrencySelectItems(currencies),
    [currencies],
  );

  const [step, setStep] = useState(STEPS.UPLOAD);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [imageFiles, setImageFiles] = useState(new Map()); // filename(lower) -> File
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [importProgress, setImportProgress] = useState({
    currentBatch: 0,
    totalBatches: 0,
  });
  const [imageWarnings, setImageWarnings] = useState([]);

  // Valores para aplicar en lote a las filas seleccionadas
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkCurrency, setBulkCurrency] = useState(defaultCurrencyId);

  const selectedRows = useMemo(() => rows.filter((r) => r.__selected), [rows]);
  const selectedCount = selectedRows.length;

  const validCount = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.__selected &&
          r.errors.length === 0 &&
          resolveCategoryValue(r.categoryId, categories) &&
          (resolveCurrencyValue(r.currencyId, currencies) || defaultCurrencyId),
      ).length,
    [rows, categories, currencies, defaultCurrencyId],
  );

  // ── 4. Categoría/moneda "en común" entre lo seleccionado ───────────────
  // Si todas las filas seleccionadas comparten el mismo valor, se muestra
  // en el selector de aplicar-a-seleccionados; si son distintas, queda en
  // blanco (placeholder) para no sugerir un valor incorrecto.
  const commonCategory = useMemo(() => {
    if (selectedRows.length === 0) return "";
    const first = selectedRows[0].categoryId ?? "";
    return selectedRows.every((r) => (r.categoryId ?? "") === first)
      ? first
      : "";
  }, [selectedRows]);

  const commonCurrency = useMemo(() => {
    if (selectedRows.length === 0) return "";
    const first = selectedRows[0].currencyId ?? "";
    return selectedRows.every((r) => (r.currencyId ?? "") === first)
      ? first
      : "";
  }, [selectedRows]);

  useEffect(() => {
    setBulkCategory(commonCategory);
  }, [commonCategory]);

  useEffect(() => {
    setBulkCurrency(commonCurrency);
  }, [commonCurrency]);

  // ── 1. Leer archivo Excel/CSV ─────────────────────────────────────────
  async function handleCatalogFile(file) {
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      toast.error("Formato no compatible. Selecciona un archivo Excel o CSV.");
      return;
    }
    try {
      setLoading(true);
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", raw: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      if (!json.length) {
        toast.error("El archivo no contiene datos.");
        return;
      }

      const headers = Object.keys(json[0]);
      const mapping = detectColumnMapping(headers);

      const builtRows = json.map((raw, i) => buildImportRow(raw, mapping, i));

      // ── 5. Resolver categoría y moneda por coincidencia EXACTA ─────────
      // El archivo suele traer el nombre (o código) de la categoría/moneda.
      // Si coincide con una opción real de la tienda, precargamos el id para
      // que el usuario vea el nombre en el Select y no tenga que corregir
      // fila por fila. Si no coincide, la categoría queda para elegir y la
      // moneda usa la por defecto.
      const withCatalogIds = builtRows.map((row) => {
        const matchedCategory = matchEntityByHint(
          row.categoryHint,
          categories,
          ["name", "nombre", "categoria", "id", "codigo"],
        );
        const matchedCurrency = matchEntityByHint(
          row.currencyHint,
          currencies,
          ["nombre", "name", "codigo", "id"],
        );
        const categoryId = matchedCategory
          ? getCategoryValue(matchedCategory)
          : "";
        const currencyId = matchedCurrency
          ? getCurrencyValue(matchedCurrency)
          : defaultCurrencyId;
        return { ...row, categoryId, currencyId };
      });

      setFileName(file.name);
      setRows(withCatalogIds);
      setStep(STEPS.PREVIEW);
    } catch (err) {
      console.error(err);
      toast.error("No se pudo leer el archivo. Verifica el formato.");
    } finally {
      setLoading(false);
    }
  }

  // ── 2. Seleccionar imágenes (opcional) ────────────────────────────────
  function handleImageFiles(fileList) {
    const files = Array.from(fileList ?? []);
    const map = new Map(imageFiles);
    files.forEach((f) => map.set(f.name.toLowerCase(), f));
    setImageFiles(map);

    setRows((prev) =>
      prev.map((row) => {
        if (!row.imageName) return row;
        const match = map.get(row.imageName.toLowerCase());
        return match ? { ...row, imageFile: match } : row;
      }),
    );

    toast.success(`${files.length} imagen(es) cargada(s)`);
  }

  // ── 3. Edición de filas en el preview ─────────────────────────────────
  // CLAVE: cada edición vuelve a correr validateImportRow. Antes, al
  // corregir el precio, el error de la fila quedaba "congelado" desde la
  // carga inicial y por eso el producto nunca pasaba a "listo".
  function handleRowChange(rowId, patch) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.__row !== rowId) return r;
        const updated = { ...r, ...patch };
        return { ...updated, errors: validateImportRow(updated) };
      }),
    );
  }

  function handleToggleRow(rowId, checked) {
    setRows((prev) =>
      prev.map((r) => (r.__row === rowId ? { ...r, __selected: checked } : r)),
    );
  }

  function handleToggleAll(checked) {
    setRows((prev) => prev.map((r) => ({ ...r, __selected: checked })));
  }

  function applyBulkCategory() {
    if (!bulkCategory) {
      toast.error("Elige una categoría para aplicar.");
      return;
    }
    setRows((prev) =>
      prev.map((r) => (r.__selected ? { ...r, categoryId: bulkCategory } : r)),
    );
    toast.success(`Categoría aplicada a ${selectedCount} producto(s).`);
  }

  function applyBulkCurrency() {
    if (!bulkCurrency) return;
    setRows((prev) =>
      prev.map((r) => (r.__selected ? { ...r, currencyId: bulkCurrency } : r)),
    );
    toast.success(`Moneda aplicada a ${selectedCount} producto(s).`);
  }

  // ── 4. Subir imágenes pendientes y construir payload final ────────────
  async function buildPayload() {
    const usable = rows.filter(
      (r) =>
        r.__selected &&
        r.errors.length === 0 &&
        resolveCategoryValue(r.categoryId, categories) &&
        (resolveCurrencyValue(r.currencyId, currencies) || defaultCurrencyId),
    );

    const resolvedImages = new Map();
    const warnings = [];
    const imageErrors = [];
    const failedImageRows = new Set();
    const pending = usable.filter(
      (r) => r.imageFile || isRemoteImageUrl(r.imageUrl),
    );

    for (let i = 0; i < pending.length; i += 5) {
      const batch = pending.slice(i, i + 5);
      await Promise.all(
        batch.map(async (row) => {
          const form = new FormData();
          form.append("storeId", webshop?.store?.UUID ?? "");
          if (row.imageFile) form.append("file", row.imageFile);
          else form.append("url", row.imageUrl);

          try {
            const { data } = await axios.post(
              `/api/tienda/${webshop.store.sitioweb}/import/upload-image`,
              form,
              { withCredentials: true },
            );
            if (!isRemoteImageUrl(data?.secure_url)) {
              throw new Error("La respuesta no incluyó una URL de imagen válida.");
            }
            resolvedImages.set(row.__row, data.secure_url);
          } catch (err) {
            console.error("Error subiendo imagen:", row.imageName, err);
            const message =
              err?.response?.data?.message ??
              err?.message ??
              "Error desconocido al subir la imagen.";
            failedImageRows.add(row.__row);
            resolvedImages.set(row.__row, null);
            imageErrors.push({
              row: row.__row,
              title: row.title,
              message: `No se pudo guardar la imagen: ${message}`,
            });
            warnings.push(
              `Fila ${row.__row}: se omitió el producto porque no se pudo guardar su imagen.`,
            );
          }
        }),
      );
    }

    setImageWarnings(warnings);

    return {
      warnings,
      errors: imageErrors,
      products: usable.filter((row) => !failedImageRows.has(row.__row)).map((row) => {
        const sourceVariants =
          row.variants.length > 0
            ? row.variants
            : [
                {
                  label: "",
                  attributes: {},
                  price: row.price,
                  old_price: 0,
                  stock: row.stock,
                  image: row.imageUrl,
                },
              ];
        const requestedDefaultIndex = sourceVariants.findIndex(
          (variant) =>
            variant.default_variant ||
            variant.attributes?.es_default === true,
        );
        const defaultIndex =
          requestedDefaultIndex === -1 ? 0 : requestedDefaultIndex;

        return {
          sourceRow: row.__row,
          title: row.title,
          caja: resolveCategoryValue(row.categoryId, categories),
          default_moneda:
            resolveCurrencyValue(row.currencyId, currencies) ||
            defaultCurrencyId,
          venta: true,
          visible: true,
          span: false,
          descripcion: row.description ?? "",
          caracteristicas: [],
          info_sections: [],
          combos: [],
          product_variants: sourceVariants.map((variant, index) => {
            const defaultImage =
              resolvedImages.has(row.__row)
                ? resolvedImages.get(row.__row)
                : row.imageUrl ?? null;
            return {
              label: String(variant.label ?? ""),
              attributes:
                variant.attributes &&
                typeof variant.attributes === "object" &&
                !Array.isArray(variant.attributes)
                  ? variant.attributes
                  : {},
              price:
                parseNumber(variant.price) ??
                (index === defaultIndex ? row.price : 0),
              old_price: parseNumber(variant.old_price) ?? 0,
              stock:
                parseNumber(variant.stock) ??
                (index === defaultIndex ? row.stock : 0),
              image: resolveImportedVariantImage(
                variant.image,
                row.imageUrl,
                defaultImage,
                index === defaultIndex,
              ),
              default_variant: index === defaultIndex,
            };
          }),
        };
      }),
    };
  }

  // ── 5. Enviar a la API de importación ──────────────────────────────────
  async function handleImport() {
    if (!webshop?.store?.sitioweb || !webshop?.store?.UUID) {
      toast.error("Configuración de tienda incompleta.");
      return;
    }
    if (validCount === 0) {
      toast.error("No hay productos válidos para importar.");
      return;
    }

    setSubmitting(true);
    try {
      await axios.post(
        `/api/tienda/${webshop.store.sitioweb}/import`,
        { storeId: webshop.store.UUID, preflight: true },
        { withCredentials: true },
      );

      const { products, errors: imageErrors } = await buildPayload();
      const totalBatches = Math.ceil(products.length / IMPORT_BATCH_SIZE);
      const aggregate = {
        results: [],
        errors: imageErrors,
        interruptionMessage: "",
      };
      setResult(null);
      setImportProgress({ currentBatch: 0, totalBatches });

      for (let offset = 0; offset < products.length; offset += IMPORT_BATCH_SIZE) {
        const batchNumber = Math.floor(offset / IMPORT_BATCH_SIZE) + 1;
        const batch = products.slice(offset, offset + IMPORT_BATCH_SIZE);
        setImportProgress({ currentBatch: batchNumber, totalBatches });

        try {
          const { data } = await axios.post(
            `/api/tienda/${webshop.store.sitioweb}/import`,
            { storeId: webshop.store.UUID, products: batch },
            { withCredentials: true },
          );
          if (
            !data ||
            !Array.isArray(data.results) ||
            !Array.isArray(data.errors)
          ) {
            throw new Error("La respuesta de importación no es válida.");
          }
          aggregate.results.push(...data.results);
          aggregate.errors.push(...data.errors);
        } catch (error) {
          const message =
            error?.response?.data?.message ??
            error?.message ??
            "Error de conexión desconocido.";
          aggregate.interruptionMessage =
            `No se pudo confirmar el lote ${batchNumber} de ${totalBatches}. ` +
            `Revisa el catálogo antes de reintentar; el servidor pudo completar el lote. ${message}`;
          break;
        }
      }

      setResult({
        ...aggregate,
        created: aggregate.results.length,
        failed: aggregate.errors.length,
      });
      setStep(STEPS.RESULT);
      router.refresh();
    } catch (err) {
      console.error(err);
      toast.error("No se pudo iniciar la importación", {
        description: err?.response?.data?.message ?? err?.message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setStep(STEPS.UPLOAD);
    setFileName("");
    setRows([]);
    setImageFiles(new Map());
    setResult(null);
    setImportProgress({ currentBatch: 0, totalBatches: 0 });
    setImageWarnings([]);
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-3 shadow-none sm:p-5">
      <Stepper current={step} />

      {/* ── PASO 1: Upload ── */}
      {step === STEPS.UPLOAD && (
        <label
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            handleCatalogFile(event.dataTransfer.files?.[0]);
          }}
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-10 transition-colors hover:border-primary/40 hover:bg-accent/20 sm:py-14"
        >
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(event) => {
              handleCatalogFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {loading ? (
            <Loader2
              size={28}
              className="animate-spin text-muted-foreground"
              aria-label="Leyendo archivo"
            />
          ) : (
            <Upload
              size={28}
              className="text-muted-foreground"
              aria-hidden="true"
            />
          )}
          <p className="text-sm font-medium text-foreground">
            Arrastra o selecciona tu archivo
          </p>
          <p className="text-xs text-muted-foreground">
            .xlsx, .xls o .csv · cada fila es un producto
          </p>
        </label>
      )}

      {/* ── PASO 2: Preview ── */}
      {step === STEPS.PREVIEW && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
              <FileSpreadsheet
                size={16}
                className="shrink-0"
                aria-hidden="true"
              />
              <span className="truncate font-medium text-foreground">
                {fileName}
              </span>
              <span className="shrink-0 tabular-nums">
                · {rows.length} productos
              </span>
            </div>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent">
              <ImagePlus size={15} aria-hidden="true" />
              Adjuntar imágenes
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                aria-label="Adjuntar imágenes para los productos importados"
                onChange={(event) => {
                  handleImageFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
          </div>

          {/* Aplicar en lote */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-border bg-muted/40 p-3">
            <span className="text-xs font-medium text-foreground">
              Aplicar a{" "}
              <span className="tabular-nums">{selectedCount}</span>{" "}
              seleccionados:
            </span>
            <div className="flex items-center gap-2">
              <Select
                items={categoryItems}
                value={bulkCategory}
                onValueChange={setBulkCategory}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue placeholder="Categoría" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c, index) => (
                    <SelectItem
                      key={getCategoryValue(c) || `categoria-${index}`}
                      value={getCategoryValue(c)}
                    >
                      {getCategoryLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="icon"
                variant="outline"
                onClick={applyBulkCategory}
                aria-label="Aplicar categoría a los seleccionados"
                title="Aplicar categoría"
              >
                <BadgeCheck aria-hidden="true" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Select
                items={currencyItems}
                value={bulkCurrency}
                onValueChange={setBulkCurrency}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue placeholder="Moneda" />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((c, index) => (
                    <SelectItem
                      key={getCurrencyValue(c) || `moneda-${index}`}
                      value={getCurrencyValue(c)}
                    >
                      {getCurrencyLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="icon"
                variant="outline"
                onClick={applyBulkCurrency}
                aria-label="Aplicar moneda a los seleccionados"
                title="Aplicar moneda"
              >
                <BadgeCheck aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div>
            <ImportPreviewTable
              rows={rows}
              categories={categories}
              currencies={currencies}
              onRowChange={handleRowChange}
              onToggleRow={handleToggleRow}
              onToggleAll={handleToggleAll}
            />
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-muted-foreground" aria-live="polite">
              {submitting
                ? `Importando lote ${importProgress.currentBatch} de ${importProgress.totalBatches}...`
                : `${validCount} de ${rows.length} listos para importar${
                    validCount < selectedCount
                      ? " · revisa filas sin categoría o con errores"
                      : ""
                  }`}
            </p>
            <div className="flex w-full justify-end gap-2 sm:w-auto">
              <Button variant="ghost" onClick={reset} disabled={submitting}>
                Cancelar
              </Button>
              <Button
                onClick={handleImport}
                disabled={submitting || validCount === 0}
              >
                {submitting ? (
                  <Loader2
                    size={16}
                    className="mr-2 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ArrowRight size={16} className="mr-2" aria-hidden="true" />
                )}
                Importar {validCount} producto{validCount === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── PASO 3: Resultado ── */}
      {step === STEPS.RESULT && result && (
        <div className="space-y-4 py-6 text-center">
          {result.interruptionMessage ||
          (result.created === 0 && result.failed > 0) ? (
            <AlertTriangle
              size={40}
              className="mx-auto text-amber-600"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              size={40}
              className="mx-auto text-emerald-600"
              aria-hidden="true"
            />
          )}
          <div>
            <p className="text-lg font-semibold tracking-[-0.01em] text-foreground">
              {result.interruptionMessage
                ? "Importación parcial"
                : result.created === 0 && result.failed > 0
                  ? "Importación fallida"
                  : "Importación completada"}
            </p>
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              {result.created} producto{result.created === 1 ? "" : "s"} creado
              {result.created === 1 ? "" : "s"}
              {result.failed > 0 && ` · ${result.failed} con errores`}
            </p>
          </div>

          {result.interruptionMessage && (
            <p
              role="alert"
              className="mx-auto max-w-md rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-left text-xs text-amber-900 dark:text-amber-200"
            >
              {result.interruptionMessage}
            </p>
          )}

          {result.errors?.length > 0 && (
            <div
              role="list"
              className="mx-auto max-h-48 max-w-md space-y-1 overflow-auto rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-left text-xs text-destructive"
            >
              {result.errors.map((e, i) => (
                <p key={i} role="listitem">
                  Fila {e.row} — {e.title || "(sin nombre)"}: {e.message}
                </p>
              ))}
            </div>
          )}

          {imageWarnings.length > 0 && (
            <div className="mx-auto max-h-32 max-w-md space-y-1 overflow-auto rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-left text-xs text-amber-900 dark:text-amber-200">
              {imageWarnings.map((warning, i) => (
                <p key={i}>{warning}</p>
              ))}
            </div>
          )}

          <div className="flex justify-center gap-2 pt-2">
            <Button variant="outline" onClick={reset}>
              Importar otro archivo
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
