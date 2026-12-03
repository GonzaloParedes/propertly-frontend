/**
 * Formato y derivación del tablero interno de founders (ALQ-250). Todo lo que se muestra pasa por
 * acá: las hojas de la respuesta pueden venir `null` o ausentes y se dicen «—», nunca «0» ni «NaN».
 */
import type { AdminMetricsRange, AdminMetricsResponse } from "@/lib/backend-types";
import { formatearMonto, formatearPeriodo } from "@/lib/formato";

export const SIN_DATO = "—";
export const RANGO_POR_DEFECTO: AdminMetricsRange = "30d";
const ZONA = "America/Argentina/Buenos_Aires";

export const RANGOS: readonly { valor: AdminMetricsRange; etiqueta: string }[] = [
  { valor: "7d", etiqueta: "7 días" },
  { valor: "30d", etiqueta: "30 días" },
  { valor: "90d", etiqueta: "90 días" },
  { valor: "all", etiqueta: "Todo" },
];

export const PLANES = [
  { clave: "BASIC", etiqueta: "Basic" },
  { clave: "PRO", etiqueta: "Pro" },
  { clave: "ULTRA", etiqueta: "Ultra" },
] as const;

export const ESTADOS_DE_SUSCRIPCION = [
  { clave: "ACTIVE", etiqueta: "Activas" },
  { clave: "TRIALING", etiqueta: "En prueba" },
  { clave: "PAST_DUE", etiqueta: "En mora" },
  { clave: "PENDING_PAYMENT", etiqueta: "Pago pendiente" },
] as const;

export const ESTADOS_DE_LLAMADA = [
  { clave: "RESERVED", etiqueta: "Reservadas" },
  { clave: "SETTLED", etiqueta: "Liquidadas" },
] as const;

type Valor = number | null | undefined;

function esNumero(valor: Valor): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

/** Entero con separador de miles: «1.234». */
export function formatearNumero(valor: Valor): string {
  return esNumero(valor) ? valor.toLocaleString("es-AR", { maximumFractionDigits: 0 }) : SIN_DATO;
}

/** Promedio con hasta dos decimales: «2,31». */
export function formatearPromedio(valor: Valor): string {
  return esNumero(valor) ? valor.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : SIN_DATO;
}

/** `rate` llega como fracción: 0.4 => «40%». */
export function formatearTasa(fraccion: Valor): string {
  return esNumero(fraccion)
    ? `${(fraccion * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`
    : SIN_DATO;
}

/** Pesos sin decimales: «$ 412.500». */
export function formatearArs(valor: Valor): string {
  return esNumero(valor) ? formatearMonto(valor, "ARS") : SIN_DATO;
}

/** Dólares con 2 a 4 decimales —el costo de una llamada de IA es de centavos—: «US$ 1,2345». */
export function formatearUsd(valor: Valor): string {
  return esNumero(valor)
    ? `US$ ${valor.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
    : SIN_DATO;
}

/** Un monto con su moneda; una moneda que no es ARS ni USD se nombra tal cual en vez de inventar un símbolo. */
export function formatearDinero(monto: Valor, moneda: string | null | undefined): string {
  if (!esNumero(monto)) return SIN_DATO;
  if (!moneda || moneda === "ARS") return formatearArs(monto);
  if (moneda === "USD") return formatearUsd(monto);
  return `${moneda} ${monto.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
}

/** «01/12/2026 12:00», hora de Buenos Aires, a partir de un instante ISO UTC. */
export function formatearInstante(iso: string | null | undefined): string {
  if (!iso) return SIN_DATO;
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return SIN_DATO;
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("es-AR", {
      timeZone: ZONA, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(fecha).map((p) => [p.type, p.value]),
  );
  return `${partes.day}/${partes.month}/${partes.year} ${partes.hour}:${partes.minute}`;
}

/** El período medido: «Todo el historial» para `all`, si no «desde – hasta». */
export function describirPeriodo(m: Pick<AdminMetricsResponse, "range" | "from" | "to">): string {
  if (m.range === "all") return "Todo el historial";
  return `${formatearInstante(m.from)} – ${formatearInstante(m.to)}`;
}

/** «diciembre 2026» a partir del `LocalDate` del primer día del mes del presupuesto. */
export function formatearMes(fecha: string | null | undefined): string {
  return fecha ? formatearPeriodo(fecha) : SIN_DATO;
}

/**
 * Suscripciones Pro + Ultra (no «pagas»: incluye en prueba, en mora y pago pendiente). No se puede derivar «Pro/Ultra en estado ACTIVE»
 * de `byPlan` × `byStatus` (son dos desgloses independientes), así que el resumen cuenta por plan
 * y la UI lo aclara. Con un solo dato disponible se suma ese; sin ninguno no hay dato.
 */
export function suscripcionesProUltra(byPlan: NonNullable<AdminMetricsResponse["subscriptions"]>["byPlan"]): number | null {
  const valores = [byPlan?.PRO, byPlan?.ULTRA].filter(esNumero);
  return valores.length > 0 ? valores.reduce((a, b) => a + b, 0) : null;
}

export function esRango(valor: string): valor is AdminMetricsRange {
  return RANGOS.some((r) => r.valor === valor);
}

/** «2026-11-26» => «26/11». Parte el texto en vez de crear un `Date`, que lo leería en UTC y podría correr el día. */
export function formatearDiaMes(fecha: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  return m ? `${m[3]}/${m[2]}` : fecha;
}

/**
 * Índices de las etiquetas del eje X que se muestran: hasta `maximo`, repartidos parejo e incluyendo el
 * primero y el último. Con más de 4 datos nunca quedan dos índices adyacentes (en pantallas angostas se
 * pisarían): si con `maximo` etiquetas quedarían pegadas, se usan menos (p. ej. 7 datos → 0, 2, 4, 6).
 */
export function indicesDeEtiquetas(cantidad: number, maximo: number): number[] {
  if (cantidad <= 0) return [];
  if (cantidad <= Math.min(4, maximo)) return Array.from({ length: cantidad }, (_, i) => i);
  for (let etiquetas = Math.min(Math.max(maximo, 2), cantidad); etiquetas > 2; etiquetas--) {
    const indices = Array.from({ length: etiquetas }, (_, i) => Math.round((i * (cantidad - 1)) / (etiquetas - 1)));
    if (indices.every((x, i) => i === 0 || x - indices[i - 1] >= 2)) return indices;
  }
  return [0, cantidad - 1];
}
