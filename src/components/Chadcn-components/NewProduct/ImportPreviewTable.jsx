"use client";

import React, { useMemo } from "react";
import { AlertTriangle, CheckCircle2, ImageOff } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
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

const INPUT_CLASS =
  "h-8 w-full rounded-lg border border-border bg-background px-2 text-sm tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30";

/**
 * Tabla de preview del catálogo a importar.
 *
 * Categoría y moneda NUNCA se resuelven por texto del archivo: siempre son
 * <Select> controlados por el usuario, porque la relación real en tu base es
 * por UUID y coincidir por nombre podría asignar la categoría equivocada.
 * `categoryHint` / `currencyHint` solo se muestran como texto de apoyo.
 */
export function ImportPreviewTable({
  rows,
  categories,
  currencies,
  onRowChange,
  onToggleRow,
  onToggleAll,
}) {
  const allSelected = rows.length > 0 && rows.every((r) => r.__selected);
  const categoryItems = useMemo(
    () => buildCategorySelectItems(categories),
    [categories],
  );
  const currencyItems = useMemo(
    () => buildCurrencySelectItems(currencies),
    [currencies],
  );

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background">
      <div className="max-h-[50vh] overflow-auto">
        <table className="w-full min-w-240 table-fixed text-sm">
          <thead className="sticky top-0 z-10 border-b border-border bg-muted">
            <tr className="text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              <th className="px-3 py-2 w-8">
                <Checkbox
                  aria-label="Seleccionar todas las filas"
                  checked={allSelected}
                  onCheckedChange={(v) => onToggleAll(Boolean(v))}
                />
              </th>
              <th className="w-8 px-3 py-2">
                <span className="sr-only">Estado</span>
              </th>
              <th className="px-3 py-2">Producto</th>
              <th className="px-3 py-2 w-28">Precio</th>
              <th className="px-3 py-2 w-24">Stock</th>
              <th className="px-3 py-2 w-56">Categoría</th>
              <th className="px-3 py-2 w-56">Moneda</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const hasErrors = row.errors.length > 0;
              const categoryValue = resolveCategoryValue(
                row.categoryId,
                categories,
              );
              const currencyValue = resolveCurrencyValue(
                row.currencyId,
                currencies,
              );
              const missingCategory = !categoryValue;
              const imageLabel = row.imageFile
                ? row.imageFile.name
                : row.imageUrl
                  ? "URL cargada"
                  : row.imageName;

              return (
                <tr
                  key={row.__row}
                  className={`border-t border-border ${
                    hasErrors ? "bg-destructive/5" : ""
                  } ${row.__selected ? "" : "opacity-60"}`}
                >
                  <td className="p-2 align-top">
                    <Checkbox
                      aria-label={`Importar ${row.title || "producto"}`}
                      checked={row.__selected}
                      onCheckedChange={(v) =>
                        onToggleRow(row.__row, Boolean(v))
                      }
                    />
                  </td>
                  <td className="p-2 align-top">
                    {hasErrors ? (
                      <>
                        <AlertTriangle
                          size={15}
                          className="text-destructive"
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          Con errores: {row.errors.join(" ")}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2
                          size={15}
                          className="text-emerald-600"
                          aria-hidden="true"
                        />
                        <span className="sr-only">Listo</span>
                      </>
                    )}
                  </td>

                  <td className="px-3 py-2 align-top">
                    <p className="font-medium text-foreground">
                      {row.title || (
                        <span className="italic text-destructive">
                          Sin nombre
                        </span>
                      )}
                    </p>
                    {imageLabel && (
                      <p
                        className={`flex items-center gap-1 text-[11px] mt-0.5 ${
                          row.imageFile || row.imageUrl
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        {row.imageFile || row.imageUrl ? (
                          <CheckCircle2 size={11} aria-hidden="true" />
                        ) : (
                          <ImageOff size={11} aria-hidden="true" />
                        )}
                        <span className="min-w-0 truncate">{imageLabel}</span>
                      </p>
                    )}
                    {hasErrors && (
                      <p className="mt-0.5 text-[11px] text-destructive">
                        {row.errors.join(" ")}
                      </p>
                    )}
                  </td>

                  <td className="px-3 py-2 align-top">
                    <input
                      type="number"
                      aria-label={`Precio de ${row.title || "producto"}`}
                      value={row.price ?? ""}
                      onChange={(e) =>
                        onRowChange(row.__row, {
                          price:
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                        })
                      }
                      className={INPUT_CLASS}
                    />
                  </td>

                  <td className="px-3 py-2 align-top">
                    <input
                      type="number"
                      aria-label={`Stock de ${row.title || "producto"}`}
                      value={row.stock ?? ""}
                      onChange={(e) =>
                        onRowChange(row.__row, {
                          stock:
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                        })
                      }
                      className={INPUT_CLASS}
                    />
                  </td>

                  {/* Categoría — siempre selección manual */}
                  <td className="px-3 py-2 align-top">
                    <Select
                      items={categoryItems}
                      value={categoryValue}
                      onValueChange={(value) =>
                        onRowChange(row.__row, { categoryId: value })
                      }
                    >
                      <SelectTrigger
                        aria-label={`Categoría de ${row.title || "producto"}`}
                        className={`h-8 text-xs ${
                          missingCategory ? "border-amber-500" : ""
                        }`}
                      >
                        <SelectValue placeholder="Elegir categoría" />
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
                    {row.categoryHint && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Archivo: “{row.categoryHint}”
                      </p>
                    )}
                  </td>

                  {/* Moneda — siempre selección manual */}
                  <td className="px-3 py-2 align-top">
                    <Select
                      items={currencyItems}
                      value={currencyValue}
                      onValueChange={(value) =>
                        onRowChange(row.__row, { currencyId: value })
                      }
                    >
                      <SelectTrigger
                        aria-label={`Moneda de ${row.title || "producto"}`}
                        className="h-8 text-xs"
                      >
                        <SelectValue placeholder="Elegir moneda" />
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
                    {row.currencyHint && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Archivo: “{row.currencyHint}”
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ImportPreviewTable;
