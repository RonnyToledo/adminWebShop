"use client";
import Link from "next/link";
import React, { useContext, useEffect } from "react";
import { toast } from "sonner";
import QrCode from "@/components/Chadcn-components/Guide/QRcode";
import { ThemeContext } from "@/context/useContext";
import { Copy, ArrowRight, ExternalLink, Route } from "lucide-react";
import dataCards from "@/components/json/card.json";
import { storefrontUrl } from "@/lib/storefront";

const EYEBROW =
  "text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground";

const ICON_BUTTON =
  "flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const GuideCard = ({ title, description, steps, link, buttonText, route }) => (
  <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-none transition-colors hover:border-primary/30 motion-reduce:transition-none">
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {route && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            <Route size={10} aria-hidden="true" />
            {route}
          </span>
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>

    {steps?.length > 0 && (
      <div className="space-y-2">
        <p className={EYEBROW}>Pasos clave</p>
        <ol className="space-y-1.5">
          {steps.map((step, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 text-xs text-muted-foreground"
            >
              <span className="mt-0.5 shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] leading-tight tabular-nums text-foreground/70">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    )}

    {link && (
      <Link
        href={link}
        className="group/cta mt-auto inline-flex min-h-9 items-center gap-1.5 border-t border-border pt-3 text-xs font-medium text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:underline"
      >
        {buttonText}
        <ArrowRight
          size={12}
          aria-hidden="true"
          className="transition-transform group-hover/cta:translate-x-0.5 motion-reduce:transition-none"
        />
      </Link>
    )}
  </div>
);

export default function Guia({ initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const storeUrl = storefrontUrl(webshop?.store?.sitioweb);

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  const copyToClipboard = (text) => {
    if (navigator?.clipboard) {
      navigator.clipboard
        .writeText(text)
        .then(() => toast.info("URL copiada al portapapeles"))
        .catch((err) =>
          toast.error("Error al copiar", {
            description: err.message,
          }),
        );
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 p-4 sm:p-6">
      <section className="space-y-4">
        <div>
          <p className={`${EYEBROW} mb-1`}>Tu tienda online</p>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">
            Sitio web
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-border bg-card p-5">
            <p className="text-xs text-muted-foreground">
              Comparte este enlace con tus clientes
            </p>

            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-background px-4 py-3">
                <p className="truncate font-mono text-sm text-foreground">
                  {storeUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(storeUrl)}
                className={ICON_BUTTON}
                title="Copiar URL"
                aria-label="Copiar URL de la tienda"
              >
                <Copy size={14} aria-hidden="true" />
              </button>
              <a
                href={storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${ICON_BUTTON} hover:border-primary/30 hover:text-primary`}
                title="Abrir tienda"
                aria-label="Abrir tienda en una pestaña nueva"
              >
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>

            <div className="border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                Tienda:{" "}
                <span className="font-medium text-foreground">
                  {webshop?.store?.name ?? "—"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-border bg-card p-5">
            <p className="text-center text-xs text-muted-foreground">
              Código QR — escanea para acceder
            </p>
            <QrCode
              value2={webshop?.store?.sitioweb}
              name={webshop?.store?.name}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <p className={`${EYEBROW} mb-1`}>Documentación</p>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">
            Rutas útiles del catálogo
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Esta guía resume qué puedes hacer en cada parte del panel y cómo
            llegar a la zona correcta en pocos pasos.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {dataCards.map((card, i) => (
            <GuideCard key={i} {...card} />
          ))}
        </div>
      </section>
    </div>
  );
}
