import { progresoHaciaNextNivel } from "@/utils/granos";

export function GranosClientesCard({ clientes = [], embedded = false }) {
  if (!clientes.length) return null;

  const top = [...clientes].sort((a, b) => b.granos - a.granos).slice(0, 5);

  return (
    <div
      className={
        embedded ? "px-5 py-4" : "rounded-xl border border-border bg-card p-5"
      }
    >
      {/* Embebido dentro de un <details> que ya muestra el título */}
      {!embedded && (
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Clientes fieles
          </h3>
          <span className="text-xs text-muted-foreground">por granos</span>
        </div>
      )}

      <ul className="divide-y divide-border">
        {top.map((c, index) => {
          const progreso = progresoHaciaNextNivel(c.granos);
          const iniciales = (c.nombre || "?")[0].toUpperCase();

          return (
            <li
              key={c.telefono}
              className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                style={{ background: c.nivel.bg, color: c.nivel.text }}
                aria-hidden="true"
              >
                {iniciales}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-foreground">
                    <span className="sr-only">{index + 1}. </span>
                    {c.nombre}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium"
                    style={{ background: c.nivel.bg, color: c.nivel.text }}
                  >
                    {c.nivel.nombre}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div
                    className="h-1 flex-1 overflow-hidden rounded-full bg-secondary"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progreso)}
                    aria-label={`Progreso de ${c.nombre}`}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none"
                      style={{
                        width: `${progreso}%`,
                        background: c.nivel.color,
                      }}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                    {c.siguiente
                      ? `${c.siguiente.nombre} en ${c.siguiente.min - c.granos}`
                      : "Nivel máximo"}
                  </span>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {c.granos.toLocaleString("es-CU")}
                </p>
                <p className="text-[11px] text-muted-foreground">granos</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
