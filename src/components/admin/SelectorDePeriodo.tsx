import type { AdminMetricsRange } from "@/lib/backend-types";
import { RANGOS } from "@/lib/admin-metricas";

/**
 * Grupo de radios nativos: el teclado (flechas, Tab) y el lector de pantalla funcionan sin código
 * propio. El radio va oculto (`sr-only`) y la etiqueta dibuja el botón; el foco se ve en la etiqueta.
 */
export default function SelectorDePeriodo({ valor, onChange }: Readonly<{ valor: AdminMetricsRange; onChange: (rango: AdminMetricsRange) => void }>) {
  return (
    <div role="radiogroup" aria-label="Período" className="flex flex-wrap gap-2">
      {RANGOS.map((r) => (
        <label key={r.valor} className="relative cursor-pointer">
          <input
            type="radio"
            name="periodo"
            value={r.valor}
            checked={valor === r.valor}
            onChange={() => onChange(r.valor)}
            className="peer sr-only"
          />
          <span
            className="flex min-h-12 items-center rounded-[10px] px-5 text-[16px] font-bold transition-colors peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--lila)] peer-checked:bg-[var(--primary)] peer-checked:text-white bg-[var(--elev)] text-[var(--text)] shadow-[inset_0_0_0_1.5px_var(--border)] peer-checked:shadow-none"
          >
            {r.etiqueta}
          </span>
        </label>
      ))}
    </div>
  );
}
