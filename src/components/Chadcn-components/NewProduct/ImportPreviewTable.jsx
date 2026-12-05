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
    <div className="border border-border rounded-xl overflow-hidden">
      <div className="max-h-[50vh] overflow-auto">
        <table className="w-full min-w-[960px] table-fixed text-sm">
          <thead className="bg-secondary/50 sticky top-0 z-10">
            <tr className="text-left text-muted-foreground">
              <th className="px-3 py-2 w-8">
                <Checkbox
                  aria-label="Seleccionar todas las filas"
                  checked={allSelected}
                  onCheckedChange={(v) => onToggleAll(Boolean(v))}
                />
              </th>
              <th className="px-3 py-2 w-8"></th>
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
                    hasErrors ? "bg-red-50/50" : ""
                  }`}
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
                      <AlertTriangle
                        size={15}
                        className="text-red-500"
                        title={row.errors.join(" ")}
                      />
                    ) : (
                      <CheckCircle2 size={15} className="text-emerald-500" />
                    )}
                  </td>

                  <td className="px-3 py-2 align-top">
                    <p className="font-medium text-foreground">
                      {row.title || (
                        <span className="text-red-500 italic">Sin nombre</span>
                      )}
                    </p>
                    {imageLabel && (
                      <p
                        className={`flex items-center gap-1 text-[11px] mt-0.5 ${
                          row.imageFile || row.imageUrl
                            ? "text-emerald-600"
                            : "text-muted-foreground"
                        }`}
                      >
                        {row.imageFile || row.imageUrl ? (
                          <CheckCircle2 size={11} />
                        ) : (
                          <ImageOff size={11} />
                        )}
                        <span className="min-w-0 truncate">{imageLabel}</span>
                      </p>
                    )}
                    {hasErrors && (
                      <p className="text-[11px] text-red-500 mt-0.5">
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
                      className="w-full rounded-lg border border-border bg-background px-2 py-1 text-sm"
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
                      className="w-full rounded-lg border border-border bg-background px-2 py-1 text-sm"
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
                          missingCategory ? "border-amber-400" : ""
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
