import { progresoHaciaNextNivel } from "@/utils/granos";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function TablaGranos({ clientes = [] }) {
  if (!clientes.length) return null;

  const sorted = [...clientes].sort((a, b) => b.granos - a.granos);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-secondary/30">
      <div className="flex items-center justify-between gap-4 border-b border-border p-5">
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            Fidelización
          </p>
          <h3 className="text-base font-medium text-foreground">
            Clientes y granos acumulados
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Identificados por teléfono · anónimos y logueados fusionados
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
          {sorted.length} clientes
        </span>
      </div>

      <ScrollArea className="h-72">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-[11px] uppercase tracking-widest">
                Cliente
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-widest">
                Teléfono
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-widest">
                Nivel
              </TableHead>
              <TableHead className="text-center text-[11px] uppercase tracking-widest">
                Compras
              </TableHead>
              <TableHead className="text-right text-[11px] uppercase tracking-widest">
                Total gastado
              </TableHead>
              <TableHead className="text-right text-[11px] uppercase tracking-widest">
                Granos
              </TableHead>
              <TableHead className="text-[11px] uppercase tracking-widest">
                Progreso
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((c) => {
              const progreso = progresoHaciaNextNivel(c.granos);
              const iniciales = (c.nombre || "?")[0].toUpperCase();

              return (
                <TableRow key={c.telefono}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div
                        className="flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-medium"
                        style={{ background: c.nivel.bg, color: c.nivel.text }}
                      >
                        {iniciales}
                      </div>
                      <span className="font-medium text-foreground">
                        {c.nombre}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {c.telefono}
                  </TableCell>

                  <TableCell>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{ background: c.nivel.bg, color: c.nivel.text }}
                    >
                      {c.nivel.nombre}
                    </span>
                  </TableCell>

                  <TableCell className="text-center tabular-nums">
                    {c.compras}
                  </TableCell>

                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {c.totalGastado.toLocaleString("es-CU")} CUP
                  </TableCell>

                  <TableCell className="text-right font-medium tabular-nums">
                    {c.granos.toLocaleString("es-CU")}
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${progreso}%`,
                            background: c.nivel.color,
                          }}
                        />
                      </div>
                      <span className="w-7 text-[11px] tabular-nums text-muted-foreground">
                        {progreso}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  );
}
