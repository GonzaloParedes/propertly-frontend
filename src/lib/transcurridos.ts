import type { Currency } from "@/lib/backend-types";
import { formatearMonto } from "@/lib/formato";

/** «2026-06» a partir de una fecha ISO. */
function mes(fechaISO: string): string {
  return fechaISO.slice(0, 7);
}

function sumarMeses(anioMes: string, cantidad: number): string {
  const [anio, m] = anioMes.split("-").map(Number);
  const total = anio * 12 + (m - 1) + cantidad;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** «junio 2026». */
export function nombreDeMes(anioMes: string): string {
  const [anio, m] = anioMes.split("-").map(Number);
  return `${MESES[m - 1]} ${anio}`;
}

/** Periods in the contract through the current business month. Pricing is authoritative on the server. */
export function mesesElegibles({ inicioISO, plazoMeses, hoyISO }: Readonly<{
  inicioISO: string;
  plazoMeses: number;
  hoyISO: string;
}>): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicioISO) || !/^\d{4}-\d{2}-\d{2}$/.test(hoyISO) || plazoMeses <= 0) return [];
  const primero = mes(inicioISO);
  const actual = mes(hoyISO);
  // El fin del contrato es inclusivo: el último día es el anterior al aniversario del plazo.
  const finMes = sumarMeses(primero, plazoMeses);
  const resultado: string[] = [];
  for (let periodo = primero; periodo <= actual && periodo < finMes; periodo = sumarMeses(periodo, 1)) {
    resultado.push(periodo);
  }
  return resultado;
}

/**
 * Vencimiento de la cuota de un período. Espeja al backend (ALQ-263): la cuota del primer período del
 * contrato nunca vence antes de que el contrato empiece, así que vence el día del vencimiento o el de
 * inicio, lo que caiga después. Las demás cuotas vencen el día del vencimiento de su mes.
 */
export function vencimientoDe({ periodo, inicioISO, diaVencimiento }: Readonly<{ periodo: string; inicioISO: string; diaVencimiento: number }>): string {
  const delDia = `${periodo}-${String(diaVencimiento).padStart(2, "0")}`;
  return periodo === mes(inicioISO) && inicioISO > delDia ? inicioISO : delDia;
}

/** Historical periods require an explicit decision; the due date itself is excluded. */
export function mesesTranscurridos(args: { inicioISO: string; plazoMeses: number; diaVencimiento: number; hoyISO: string }): string[] {
  return mesesElegibles(args).filter((periodo) => vencimientoDe({ periodo, inicioISO: args.inicioISO, diaVencimiento: args.diaVencimiento }) < args.hoyISO);
}

/**
 * El backend rechaza el alta con la lista de períodos que él considera elegibles
 * («2026-06, 2026-07») en `errors.elapsed`. Sólo se acepta lo que tiene forma de mes.
 */
export function periodosDelBackend(fieldErrors: Record<string, string> | null | undefined): string[] | null {
  const lista = fieldErrors?.elapsed;
  if (lista === undefined) return null;
  const periodos = lista.split(",").map((p) => p.trim()).filter((p) => /^\d{4}-\d{2}$/.test(p));
  return periodos.length > 0 || lista === "" ? periodos : null;
}

export const NINGUNO = "ninguno";
/** La respuesta del propietario: "" sin responder, `NINGUNO` («Ninguno todavía») o un mes («2026-06»). */
export type RespuestaPagadoHasta = string;

/** Una respuesta que ya no corresponde a ningún mes (cambiaron las fechas) cuenta como sin responder. */
export function respuestaVigenteDe(respuesta: RespuestaPagadoHasta, meses: string[]): RespuestaPagadoHasta {
  return respuesta === "" || respuesta === NINGUNO || meses.includes(respuesta) ? respuesta : "";
}

/** Lo que viaja como `elapsed.paidThrough`; null si no hay nada transcurrido que decidir. */
export function paidThroughDe(respuesta: RespuestaPagadoHasta, meses: string[]): { paidThrough: string | null } | undefined {
  if (meses.length === 0 || respuesta === "") return undefined;
  return { paidThrough: respuesta === NINGUNO ? null : respuesta };
}

/** Falta responder, y por eso no se puede crear. */
export function faltaResponder(respuesta: RespuestaPagadoHasta, meses: string[]): boolean {
  return meses.length > 0 && respuesta === "";
}

function rango(periodos: string[], hoyISO: string): string {
  const anioActual = hoyISO.slice(0, 4);
  const mismoAnio = periodos.every((p) => p.startsWith(anioActual));
  const nombre = (p: string) => (mismoAnio ? nombreDeMes(p).replace(/ \d{4}$/, "") : nombreDeMes(p));
  const texto = periodos.length === 1 ? nombre(periodos[0]) : `${nombre(periodos[0])} a ${nombre(periodos.at(-1)!)}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function fraseDeCobradas(cobradas: string[], hoyISO: string): string {
  if (cobradas.length === 0) return "Ninguna cuota queda como cobrada.";
  const verbo = cobradas.length === 1 ? "queda como cobrada" : "quedan como cobradas";
  return `${rango(cobradas, hoyISO)} ${verbo} (sin comprobante).`;
}

/** «5/12»: día y mes sin ceros a la izquierda, a partir de una fecha ISO. */
function diaYMes(fechaISO: string): string {
  const [, m, d] = fechaISO.split("-").map(Number);
  return `${d}/${m}`;
}

/** «2026-12-04» + n días, en UTC para que el huso horario no corra la fecha. */
function sumarDias(fechaISO: string, dias: number): string {
  const [anio, m, d] = fechaISO.split("-").map(Number);
  return new Date(Date.UTC(anio, m - 1, d + dias)).toISOString().slice(0, 10);
}

/**
 * El recargo corre desde el día siguiente al más tardío entre el fin de la gracia de la cuota vencida
 * más antigua y hoy (el día del alta): lo ya vencido al crear no genera recargo hacia atrás.
 */
function inicioDelRecargo({ primerVencimiento, diasDeGracia, hoyISO }: Readonly<{ primerVencimiento: string; diasDeGracia: number; hoyISO: string }>): string {
  const finDeGracia = sumarDias(primerVencimiento, diasDeGracia);
  return sumarDias(finDeGracia > hoyISO ? finDeGracia : hoyISO, 1);
}

function frasesDeDeuda({ deuda, totalDeuda, recargoDesde, hoyISO, moneda }: Readonly<{
  deuda: string[];
  totalDeuda: number | null;
  moneda?: Currency;
  /** Fecha ISO en que empieza a correr el recargo; null si no hay recargo que decir. */
  recargoDesde: string | null;
  hoyISO: string;
}>): string[] {
  if (deuda.length === 0) return ["No queda deuda."];
  const verbo = deuda.length === 1 ? "queda como deuda" : "quedan como deuda";
  const detalle = totalDeuda === null ? "" : `: ${formatearMonto(totalDeuda, moneda)}`;
  return [
    `${rango(deuda, hoyISO)} ${verbo}${detalle}.`,
    ...(recargoDesde === null ? [] : [`El recargo por atraso empieza a correr el ${diaYMes(recargoDesde)}.`]),
  ];
}

export interface Consecuencia {
  cobradas: string[];
  deuda: string[];
  /** Sólo si se puede afirmar sin conocer los aumentos: ver `consecuenciaDe`. */
  totalDeuda: number | null;
  /** Una frase por renglón, en el orden en que se leen. */
  frases: string[];
}

/**
 * Qué pasa con cada mes según la respuesta, antes de crear el contrato.
 *
 * El total de la deuda sólo se dice cuando todos los meses adeudados caen antes del
 * primer aumento (`frecuenciaMeses` desde el inicio): ahí cada cuota es el alquiler
 * inicial. Después de un aumento, el importe lo calcula el backend (en un contrato
 * por índice ni siquiera existe todavía) y decir un total sería inventarlo. Un contrato
 * sin ajuste (`frecuenciaMeses` null) no tiene aumentos: el total siempre se puede decir.
 */
export function consecuenciaDe({ meses, respuesta, inicioISO, alquiler, frecuenciaMeses, tieneRecargo, diasDeGracia = 0, hoyISO, diaVencimiento = 1, moneda }: Readonly<{
  meses: string[];
  respuesta: RespuestaPagadoHasta;
  inicioISO: string;
  alquiler: number;
  frecuenciaMeses: number | null;
  tieneRecargo: boolean;
  /** Días de gracia de los punitorios; ausente = 0. */
  diasDeGracia?: number;
  hoyISO: string;
  diaVencimiento?: number;
  /** La del alquiler. Ausente = ARS. */
  moneda?: Currency;
}>): Consecuencia | null {
  if (meses.length === 0 || respuesta === "") return null;
  const hasta = respuesta === NINGUNO ? null : respuesta;
  const cobradas = hasta === null ? [] : meses.filter((m) => m <= hasta);
  const impagas = meses.filter((m) => hasta === null || m > hasta);
  const vence = (periodo: string) => vencimientoDe({ periodo, inicioISO, diaVencimiento });
  // Sólo lo vencido antes de hoy es deuda; lo que vence hoy o después todavía no lo es.
  const deuda = impagas.filter((m) => vence(m) < hoyISO);
  const vencenHoy = impagas.filter((m) => vence(m) === hoyISO);
  const pendientes = impagas.filter((m) => vence(m) > hoyISO);

  const antesDelAumento = frecuenciaMeses === null
    || deuda.every((m) => m < sumarMeses(mes(inicioISO), frecuenciaMeses));
  const totalDeuda = deuda.length > 0 && antesDelAumento && alquiler > 0 ? alquiler * deuda.length : null;
  const recargoDesde = tieneRecargo && deuda.length > 0
    ? inicioDelRecargo({ primerVencimiento: vence(deuda[0]), diasDeGracia, hoyISO })
    : null;

  const frases = [
    fraseDeCobradas(cobradas, hoyISO),
    ...frasesDeDeuda({ deuda, totalDeuda, recargoDesde, hoyISO, moneda }),
    ...(vencenHoy.length ? [`${rango(vencenHoy, hoyISO)} ${vencenHoy.length === 1 ? "vence" : "vencen"} hoy.`] : []),
    ...(pendientes.length ? [`${rango(pendientes, hoyISO)} ${pendientes.length === 1 ? "queda impaga y aún no venció" : "quedan impagas y aún no vencieron"}.`] : []),
  ];
  return { cobradas, deuda, totalDeuda, frases };
}
