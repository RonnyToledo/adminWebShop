"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { SelectStore, InputStore } from "./Input-Store";
import { MapPinned, MapPin } from "lucide-react";
import { resolveByCodeOrName } from "@/utils/resolveLocation";
import LocationPicker from "@/components/map/LocationPicker";
import { CARD_CLASS, CardHeading } from "./section-primitives";

const getCountryIso = (country) =>
  country?.isoCode ?? country?.countryCode ?? country?.code ?? "";
const getRegionIso = (region) => region?.isoCode ?? region?.code ?? "";
const getLabel = (object) => object?.name ?? object?.label ?? "";

export default function ConfiguracionState({ store, setStore, country }) {
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);

  const relatedCountry = Array.isArray(store?.regions?.countries)
    ? store.regions.countries[0]
    : store?.regions?.countries;

  const selectedCountry = useMemo(() => {
    const countryCode =
      store?.country_code ??
      store?.regions?.country_code ??
      relatedCountry?.code ??
      store?.country;

    return resolveByCodeOrName(country, countryCode, {
      getCode: getCountryIso,
      getName: getLabel,
    });
  }, [
    country,
    store?.country_code,
    store?.regions?.country_code,
    relatedCountry?.code,
    store?.country,
  ]);

  const selectedCountryIso = getCountryIso(selectedCountry);
  const selectedCountryLabel =
    selectedCountry?.name || relatedCountry?.name || store?.country_name || "";

  const regionCode = store?.regions?.region_code ?? store?.region ?? "";
  const selectedState = useMemo(
    () =>
      resolveByCodeOrName(states, regionCode, {
        getCode: getRegionIso,
        getName: getLabel,
      }),
    [states, regionCode],
  );
  const provinceLabel = selectedState?.name || store?.region || "";

  // Cargar provincias es una consulta de lectura: nunca normaliza ni modifica
  // el store. Así la hidratación geográfica no activa el estado dirty.
  useEffect(() => {
    if (
      !selectedCountryIso ||
      !Array.isArray(country) ||
      country.length === 0
    ) {
      setStates([]);
      setCities([]);
      return;
    }

    const controller = new AbortController();

    async function fetchStates() {
      setLoadingStates(true);
      setCities([]);
      try {
        const response = await fetch(
          `/api/filter/state?country=${encodeURIComponent(selectedCountryIso)}`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          setStates([]);
          return;
        }

        const data = await response.json();
        setStates(Array.isArray(data) ? data : []);
      } catch (error) {
        if (error?.name !== "AbortError") {
          console.error("Error fetching states:", error);
          setStates([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingStates(false);
      }
    }

    fetchStates();
    return () => controller.abort();
  }, [selectedCountryIso, country]);

  // La carga de municipios tampoco debe asignar automáticamente un municipio
  // ni borrar el que ya está guardado. Solo cambia el catálogo de opciones.
  useEffect(() => {
    if (
      !selectedCountryIso ||
      !regionCode ||
      !Array.isArray(states) ||
      states.length === 0
    ) {
      setCities([]);
      return;
    }

    const stateObject =
      selectedState ??
      states.find((item) => String(getRegionIso(item)) === String(regionCode));
    if (!stateObject) {
      setCities([]);
      return;
    }

    const controller = new AbortController();

    async function fetchCities() {
      setLoadingCities(true);
      try {
        const url = `/api/filter/city?country=${encodeURIComponent(
          selectedCountryIso,
        )}&state=${encodeURIComponent(getRegionIso(stateObject))}`;
        const response = await fetch(url, { signal: controller.signal });

        if (!response.ok) {
          setCities([]);
          return;
        }

        const data = await response.json();
        setCities(Array.isArray(data) ? data : []);
      } catch (error) {
        if (error?.name !== "AbortError") {
          console.error("Error fetching cities:", error);
          setCities([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingCities(false);
      }
    }

    fetchCities();
    return () => controller.abort();
  }, [selectedCountryIso, regionCode, selectedState, states]);

  return (
    <Card className={CARD_CLASS}>
      <CardHeading
        icon={MapPin}
        title="Ubicación"
        description="País, provincia y municipio del negocio"
      />

      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="country">País</Label>
            <SelectStore
              array={country}
              onSelectChange={(value) =>
                setStore((previous) => ({
                  ...previous,
                  country_code: value,
                  country: value,
                  regions: {
                    ...(previous.regions || {}),
                    country_code: value,
                    region_code: "",
                  },
                  region: "",
                  municipality: "",
                }))
              }
              placeholder="Seleccione su país"
              status={selectedCountryLabel}
              value="isoCode"
              show="name"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="province">Provincia / Estado</Label>
            <SelectStore
              array={states}
              onSelectChange={(value) =>
                setStore((previous) => ({
                  ...previous,
                  country_code: selectedCountryIso,
                  regions: {
                    ...(previous.regions || {}),
                    country_code: selectedCountryIso,
                    region_code: value,
                  },
                  region: value,
                  municipio: "",
                }))
              }
              placeholder="Seleccione su provincia"
              status={provinceLabel}
              value="isoCode"
              show="name"
              loading={loadingStates}
              disabled={!selectedCountryIso || states.length === 0}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="city">Municipio / Ciudad</Label>
            <SelectStore
              array={cities}
              onSelectChange={(value) =>
                setStore((previous) => ({ ...previous, municipality: value }))
              }
              placeholder="Seleccione su municipio"
              status={store?.municipality}
              value="name"
              show="name"
              loading={loadingCities}
              disabled={
                !selectedCountryIso || !regionCode || cities.length === 0
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Dirección</Label>
            <div className="flex items-center gap-2">
              <MapPinned className="h-4 w-4 shrink-0 text-muted-foreground" />
              <InputStore
                name="address"
                object={store}
                value="direccion"
                action={setStore}
                type="text"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="block">Ubicación en el mapa</Label>
          <LocationPicker
            value={store?.ubicacion ?? store?.location ?? null}
            onChange={(ubicacion) =>
              setStore((previous) => ({ ...previous, ubicacion }))
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
