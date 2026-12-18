"use client";
import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ThemeContext, useHeaderActions } from "@/context/useContext";
import { ProductManagementSystem } from "./product-management-system";
import CatalogImporter from "../NewProduct/CatalogImporter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WorkbenchHeader } from "../shared/workbench";
import { ClipboardCheck, Download, FileUp, Plus, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { buildCatalogExportRows, serializeCatalogExportCsv } from "@/lib/catalog-import/export";

export default function GeneralProducts({ initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  const exportCatalog = useCallback(() => {
    try {
      const rows = buildCatalogExportRows(
        webshop?.products ?? [],
        webshop?.store?.categoria ?? [],
        webshop?.store?.monedas ?? [],
      );
      if (rows.length === 0) {
        toast.error("No hay productos para exportar.");
        return;
      }

      const blob = new Blob([serializeCatalogExportCsv(rows)], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const storeName = String(webshop?.store?.sitioweb ?? "catalogo")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-|-$/g, "");
      link.href = url;
      link.download = `${storeName || "catalogo"}-productos.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`${rows.length} productos exportados.`);
    } catch (error) {
      console.error("No se pudo exportar el catálogo:", error);
      toast.error("No se pudo exportar el catálogo.");
    }
  }, [webshop]);

  const pageActions = useMemo(
    () => [
      {
        id: "edit-categories",
        label: "Editar categorías",
        icon: SlidersHorizontal,
        href: "/category",
      },
      {
        id: "export-catalog",
        label: "Exportar CSV",
        icon: Download,
        disabled: !webshop?.products?.length,
        onSelect: exportCatalog,
      },
      {
        id: "import-catalog",
        label: "Importar catálogo",
        icon: FileUp,
        onSelect: () => setImportOpen(true),
      },
      {
        id: "inventory-audit",
        label: "Auditoría de inventario",
        icon: ClipboardCheck,
        href: "/inventory/audit",
      },
      {
        id: "create-product",
        label: "Crear producto",
        icon: Plus,
        href: "/newProduct",
      },
    ],
    [exportCatalog, webshop?.products?.length],
  );
  useHeaderActions(pageActions);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <WorkbenchHeader
          eyebrow="Catálogo"
          title="Gestión de productos"
          description="Organiza tu catálogo por categorías y mantén tu inventario al día."
        />

        <Dialog open={importOpen} onOpenChange={setImportOpen}>
          <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] overflow-y-auto p-4 sm:max-w-6xl sm:p-6">
            <DialogHeader>
              <DialogTitle>Importar catálogo</DialogTitle>
              <DialogDescription>
                Carga productos masivamente desde Excel o CSV.
              </DialogDescription>
            </DialogHeader>
            <CatalogImporter />
          </DialogContent>
        </Dialog>

        <ProductManagementSystem initialData={initialData} />
      </div>
    </div>
  );
}
