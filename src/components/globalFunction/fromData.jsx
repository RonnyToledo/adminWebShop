"use client";

import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import apiClient from "@/lib/apiClient";
import { toast } from "sonner";
import { serializeForComparison } from "@/utils/hasChanges";
import { STORE_SECTION_FIELDS } from "@/lib/store-section-contract";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { DockButton } from "@/components/Chadcn-components/shared/workbench";
import {
  SavingBar,
  useSaveProgress,
} from "@/components/Chadcn-components/shared/saving-bar";

const FILE_FIELDS = new Set(["urlPosterNew", "bannerNew"]);

function isFileLike(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.size === "number" &&
    typeof value.arrayBuffer === "function"
  );
}

function valueForComparison(value) {
  if (isFileLike(value)) {
    return JSON.stringify({
      name: value.name ?? "",
      size: value.size,
      type: value.type ?? "",
      lastModified: value.lastModified ?? 0,
    });
  }

  return serializeForComparison(value);
}

function selectFields(source, fields) {
  const result = {};

  for (const field of fields) {
    // Se conserva la diferencia entre una propiedad ausente y un null real.
    result[field] = Object.prototype.hasOwnProperty.call(source ?? {}, field)
      ? valueForComparison(source[field])
      : undefined;
  }

  return result;
}

function getChangedFields(current, originalSnapshot, fields) {
  return fields.filter((field) => {
    // undefined significa "no enviar". Para borrar un valor se usa null o "".
    if (!Object.prototype.hasOwnProperty.call(current ?? {}, field))
      return false;
    if (current[field] === undefined) return false;

    return valueForComparison(current[field]) !== originalSnapshot[field];
  });
}

function getPersistedStore(responseData) {
  const data = responseData?.data;

  if (data?.store && typeof data.store === "object") return data.store;
  if (responseData?.store && typeof responseData.store === "object") {
    return responseData.store;
  }
  if (Array.isArray(data) && data[0]) return data[0];

  return null;
}

/**
 * Guardado aislado por sección.
 *
 * Importante para el baseline:
 * - Si el padre proporciona `baseline`, se sincroniza solo cuando ese baseline
 *   externo cambia realmente.
 * - Si el padre NO proporciona `baseline`, se captura `store` una sola vez.
 *   Nunca se vuelve a usar el store editable como referencia original.
 * - Después de guardar, el baseline interno avanza al valor confirmado por API
 *   y no se revierte al baseline antiguo que todavía pueda conservar el padre.
 */
export function FromData({
  children,
  section,
  fields,
  store,
  baseline,
  setStore,
  onSaved,
  ThemeContext,
}) {
  const router = useRouter();
  const context = useContext(ThemeContext);
  const setWebshop = context?.setWebshop;
  const { phase, progress, run } = useSaveProgress();
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const submitLock = useRef(false);

  const configuredFields = fields ?? STORE_SECTION_FIELDS[section] ?? [];
  const fieldsKey = useMemo(
    () => [...new Set(configuredFields)].join("\u001f"),
    [configuredFields],
  );
  const stableFields = useMemo(
    () =>
      [...new Set(configuredFields)].filter(
        (field) => typeof field === "string" && field.length > 0,
      ),
    [configuredFields],
  );

  const hasExplicitBaseline = baseline !== undefined;
  const baselineSource = hasExplicitBaseline ? baseline : store;
  const baselineReady =
    store !== null &&
    store !== undefined &&
    (!hasExplicitBaseline || (baseline !== null && baseline !== undefined));

  const externalBaselineSignature =
    hasExplicitBaseline && baselineReady
      ? valueForComparison(selectFields(baselineSource, stableFields))
      : null;

  const [baselineSnapshot, setBaselineSnapshot] = useState(() =>
    baselineReady ? selectFields(baselineSource, stableFields) : {},
  );

  // Este ref evita volver a capturar `store` como baseline después de una
  // edición cuando el padre no proporciona un baseline controlado.
  const fallbackBaselineCaptured = useRef(
    !hasExplicitBaseline && baselineReady,
  );

  // Identifica el baseline externo que ya procesamos. Tras guardar mantenemos
  // aquí la firma externa anterior para que no deshaga el baseline confirmado.
  const lastExternalBaseline = useRef(externalBaselineSignature);
  const lastFieldsKey = useRef(fieldsKey);

  useEffect(() => {
    if (!baselineReady) return;

    if (lastFieldsKey.current !== fieldsKey) {
      lastFieldsKey.current = fieldsKey;
      const nextSnapshot = selectFields(baselineSource, stableFields);
      setBaselineSnapshot(nextSnapshot);
      fallbackBaselineCaptured.current = !hasExplicitBaseline;
      lastExternalBaseline.current = hasExplicitBaseline
        ? externalBaselineSignature
        : null;
      return;
    }

    if (!hasExplicitBaseline) {
      if (!fallbackBaselineCaptured.current) {
        setBaselineSnapshot(selectFields(store, stableFields));
        fallbackBaselineCaptured.current = true;
      }
      return;
    }

    if (externalBaselineSignature === lastExternalBaseline.current) return;

    lastExternalBaseline.current = externalBaselineSignature;
    setBaselineSnapshot(selectFields(baseline, stableFields));
  }, [
    baselineReady,
    hasExplicitBaseline,
    externalBaselineSignature,
    baseline,
    baselineSource,
    store,
    fieldsKey,
    stableFields,
  ]);

  // Cálculo directo para no depender de una referencia de objeto memoizada:
  // cualquier cambio inmutable en un campo autorizado activa inmediatamente
  // la barra de guardado.
  const changedKeys = baselineReady
    ? getChangedFields(store, baselineSnapshot, stableFields)
    : [];
  const hasPendingChanges = changedKeys.length > 0;

  useEffect(() => {
    if (!saving) return;

    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [saving]);

  async function handleSubmit(event) {
    event.preventDefault();

    if (
      submitLock.current ||
      !baselineReady ||
      !hasPendingChanges ||
      !section ||
      stableFields.length === 0
    ) {
      return;
    }

    const slug = store?.sitioweb ?? store?.slug;
    if (!slug) {
      toast.error("No se pudo identificar la tienda", {
        description: "Falta el slug de la tienda para guardar los cambios.",
      });
      return;
    }

    submitLock.current = true;
    setSaving(true);

    try {
      const formData = new FormData();
      const changes = {};
      let hasFile = false;

      for (const field of changedKeys) {
        const value = store[field];

        if (FILE_FIELDS.has(field) && isFileLike(value)) {
          formData.append(field, value);
          hasFile = true;
          continue;
        }

        // JSON conserva boolean, number, null, string, arrays y objetos.
        // undefined no es una instrucción de borrado y no se envía.
        if (value !== undefined) changes[field] = value;
      }

      if (Object.keys(changes).length === 0 && !hasFile) return;

      formData.append(
        "payload",
        JSON.stringify({
          version: 1,
          section,
          changes,
        }),
      );

      const response = await run(({ onUploadProgress }) =>
        apiClient.put(`/api/tienda/${encodeURIComponent(slug)}`, formData, {
          withCredentials: true,
          onUploadProgress,
        }),
      );

      const persistedStore = getPersistedStore(response.data);
      if (!persistedStore) {
        throw new Error("El servidor no devolvió la tienda actualizada");
      }

      const nextStore = {
        ...store,
        ...persistedStore,
      };
      delete nextStore.urlPosterNew;
      delete nextStore.bannerNew;

      if (typeof setStore === "function") {
        setStore((previous) => {
          const updated = { ...previous, ...nextStore };
          delete updated.urlPosterNew;
          delete updated.bannerNew;
          return updated;
        });
      }

      if (typeof setWebshop === "function") {
        setWebshop((previous) => ({
          ...previous,
          store: { ...(previous?.store ?? {}), ...nextStore },
        }));
      }

      const savedSnapshot = selectFields(nextStore, stableFields);

      // No asignar la firma del snapshot guardado a lastExternalBaseline:
      // este ref representa la última prop `baseline` recibida, no el estado
      // interno. Así una prop antigua del padre no pisa el guardado confirmado.
      lastExternalBaseline.current = hasExplicitBaseline
        ? externalBaselineSignature
        : null;
      setBaselineSnapshot(savedSnapshot);
      fallbackBaselineCaptured.current = true;

      onSaved?.({ store: nextStore, section, fields: stableFields });
      formRef.current?.reset?.();

      toast.success("Configuración actualizada", {
        description:
          response.data?.message ?? "Los cambios se guardaron correctamente.",
      });
      router.refresh();
    } catch (error) {
      const message =
        error?.response?.data?.message ??
        error?.message ??
        "No se pudieron guardar los cambios";

      console.error(`[FromData:${section ?? "unknown"}]`, error);
      toast.error("Error al guardar", { description: message });
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  }

  if (!section || stableFields.length === 0) {
    console.error(
      "[FromData] Debes proporcionar `section` y sus `fields` autorizados. No se habilitará el guardado sin un ámbito explícito.",
    );
  }

  return (
    <form
      ref={formRef}
      data-save-section={section ?? "unconfigured"}
      data-save-dirty={hasPendingChanges ? "true" : "false"}
      data-save-dirty-fields={changedKeys.join(",")}
      className="flex min-h-screen flex-col gap-6"
      onSubmit={handleSubmit}
    >
      <fieldset
        disabled={saving || !baselineReady}
        aria-busy={saving}
        className={`m-0 min-w-0 flex-1 border-0 p-0 ${
          saving ? "pointer-events-none select-none" : ""
        }`}
      >
        {children}
      </fieldset>

      <SavingBar
        dirty={baselineReady && hasPendingChanges}
        phase={phase}
        progress={progress}
        actions={
          <DockButton
            type="submit"
            icon={Check}
            iconPosition="end"
            label={saving ? "Guardando" : "Guardar"}
            disabled={
              saving ||
              !baselineReady ||
              !hasPendingChanges ||
              !section ||
              stableFields.length === 0
            }
          />
        }
      />
    </form>
  );
}
