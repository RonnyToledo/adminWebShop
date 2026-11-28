"use client";
import React, { useContext, useEffect } from "react";
import { ThemeContext } from "@/context/useContext";
import { ProductManagementSystem } from "./product-management-system";
import { Button } from "@/components/ui/button";
import CatalogImporter from "../NewProduct/CatalogImporter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { WorkbenchHeader } from "../shared/workbench";
import { FileUp, Plus, SlidersHorizontal } from "lucide-react";
import Link from "next/link";

export default function GeneralProducts({ initialData }) {
  const { setWebshop } = useContext(ThemeContext);

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <WorkbenchHeader
          eyebrow="Catálogo"
          title="Gestión de productos"
          description="Organiza tu catálogo por categorías y mantén tu inventario al día."
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="min-h-11 rounded-xl px-3 md:min-h-9"
              >
                <Link href="/category" aria-label="Editar categorías">
                  <SlidersHorizontal className="size-4 md:mr-2" />
                  <span className="hidden md:inline">Editar categorías</span>
                </Link>
              </Button>

              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden min-h-11 rounded-xl px-4 md:inline-flex md:min-h-9"
                  >
                    <FileUp className="mr-2 size-4" /> Importar
                  </Button>
                </DialogTrigger>

                <DialogContent className="max-w-4xl">
                  <DialogHeader>
                    <DialogTitle>Importar catálogo</DialogTitle>
                    <DialogDescription>
                      Carga productos masivamente desde Excel o CSV.
                    </DialogDescription>
                  </DialogHeader>
                  <CatalogImporter />
                </DialogContent>
              </Dialog>

              <Button
                size="sm"
                asChild
                className="min-h-11 rounded-xl px-5 transition-transform active:scale-[0.98]"
              >
                <Link href="/newProduct">
                  <Plus className="mr-1.5 size-4" />
                  <span className="md:hidden">Nuevo</span>
                  <span className="hidden md:inline">Crear producto</span>
                </Link>
              </Button>
            </>
          }
        />

        <ProductManagementSystem />
      </div>
    </div>
  );
}
