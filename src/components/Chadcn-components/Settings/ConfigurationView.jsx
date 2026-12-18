import React from "react";
import fs from "fs/promises";
import path from "path";
import { ThemeContext } from "@/context/useContext";
import Configuracion from "@/components/Chadcn-components/Configuracion/Configuracion";
import { fetchConfigurationData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

async function getCountries() {
  try {
    const filePath = path.join(process.cwd(), "public", "country.json");
    const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
    return parsed.map(({ name, isoCode }) => ({ name, isoCode })).filter((item) => item.name && item.isoCode);
  } catch {
    return [];
  }
}

export default async function ConfigurationView({ view }) {
  const [country, user] = await Promise.all([
    view === "business" ? getCountries() : Promise.resolve([]),
    getServerUser(),
  ]);
  const result = user?.userId ? await fetchConfigurationData(user.userId, view) : { data: null };
  return <Configuracion ThemeContext={ThemeContext} country={country} initialData={result.data} view={view} />;
}
