"use client";

import { useState } from "react";
import { formatearDiaMes, formatearNumero, indicesDeEtiquetas } from "@/lib/admin-metricas";

type Punto = { date: string; count: number };

/** Hasta esta cantidad de barras cada una es un tab stop; con más (90 días, «Todo») se leen como lista. */
const MAX_BARRAS_ENFOCABLES = 31;
/** Etiquetas del eje X: pocas, para que no se pisen ni en 375 px. */
const MAX_ETIQUETAS = 5;

function nombre(p: Punto): string {
  return `${formatearDiaMes(p.date)}: ${formatearNumero(p.count)} ${p.count === 1 ? "usuario" : "usuarios"}`;
}

/** Barras diarias de usuarios activos (DAU), en HTML/CSS fluido: ocupa el ancho del contenedor y no scrollea. */
export default function GraficoUsuariosActivos({ datos }: Readonly<{ datos: Punto[] }>) {
  const [activa, setActiva] = useState<Punto | null>(null);
  const maximo = datos.reduce((m, p) => Math.max(m, p.count), 0);
  if (maximo <= 0) {
    return <p className="text-[15px]" style={{ color: "var(--text-2)" }}>No hay usuarios activos en este período.</p>;
  }
  const enfocable = datos.length <= MAX_BARRAS_ENFOCABLES;
  const ticks = indicesDeEtiquetas(datos.length, MAX_ETIQUETAS);
  const desactivar = () => setActiva(null);
  return (
    <figure className="m-0 w-full min-w-0">
      <figcaption className="min-h-[22px] text-[15px] font-bold" aria-hidden="true">
        {activa ? nombre(activa) : <span className="font-normal" style={{ color: "var(--text-2)" }}>Pasá el cursor por una barra para ver el día.</span>}
      </figcaption>
      <ul className="m-0 mt-2 flex h-40 w-full min-w-0 list-none items-end p-0" style={{ gap: datos.length > 40 ? 1 : 3 }}>
        {datos.map((p) => (
          <li key={p.date} className="flex h-full min-w-0 flex-1 items-end">
            <span
              title={nombre(p)}
              tabIndex={enfocable ? 0 : undefined}
              onMouseEnter={() => setActiva(p)}
              onMouseLeave={desactivar}
              onFocus={() => setActiva(p)}
              onBlur={desactivar}
              className="block w-full rounded-t-[4px]"
              style={{ height: p.count > 0 ? `${Math.max((p.count / maximo) * 100, 3)}%` : 2, background: p.count > 0 ? "var(--primary)" : "var(--border-strong)" }}
            >
              <span className="sr-only">{nombre(p)}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="relative mt-1 h-5 w-full text-[13px]" style={{ color: "var(--text-2)" }} aria-hidden="true">
        {ticks.map((i) => {
          const ultimo = i === datos.length - 1;
          const primero = i === 0;
          return (
            <span
              key={datos[i].date}
              className="absolute whitespace-nowrap"
              style={{ left: `${((i + 0.5) / datos.length) * 100}%`, transform: primero ? "translateX(-25%)" : ultimo ? "translateX(-75%)" : "translateX(-50%)" }}
            >
              {formatearDiaMes(datos[i].date)}
            </span>
          );
        })}
      </div>
    </figure>
  );
}
