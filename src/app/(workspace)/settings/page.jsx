import React from "react";
import SectionsGroup from "@/components/Chadcn-components/Settings/SectionsGroup";

export default function SettingsHome() {
  return (
    <div className="space-y-8 pb-10">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Centro de control
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Todo en orden, desde un solo lugar.
        </h2>
      </header>
      <SectionsGroup />
    </div>
  );
}
