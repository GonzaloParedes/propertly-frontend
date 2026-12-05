import { ApiError, AuthExpiredError } from "@/lib/api";
import { copyDeError, ERROR } from "@/lib/error-codes";
import { formatearPeriodo, simboloDe } from "@/lib/formato";
import type { ContractResponse, Currency, ScheduledSchemaChangeRequest } from "@/lib/backend-types";

/** Cómo sube el alquiler, en los términos del asistente de contratos. */
/** `NONE`: sin ajuste, el monto queda fijo (ALQ-188). */
export type MetodoActualizacion = "FIXED_PERCENTAGE" | "ICL" | "IPC" | "NONE";

export interface CondicionesNuevas {
  /** Primer día del mes desde el que rigen, «2026-10-01». */
  mes: string;
  alquiler: string;
  diaVencimiento: number;
  metodo: MetodoActualizacion;
  porcentaje: string;
  frecuencia: number;
}

export interface MesElegible {
  /** Lo que se manda como `effectiveFrom`. */
  valor: string;
  /** Cómo se lo nombra en pantalla: «octubre 2026». */
  etiqueta: string;
}

function primerDia(anio: number, mesIndice: number): string {
  const d = new Date(Date.UTC(anio, mesIndice, 1));
  return d.toISOString().slice(0, 10);
}

/**
 * Los meses desde los que se puede programar el cambio: del siguiente al
 * corriente hasta el último mes que el contrato factura. El backend rechaza
 * cualquier otro, así que ofrecer sólo estos evita el 400 en vez de explicarlo.
 *
 * `endDate` es el último día inclusive; un contrato que termina el día 1 no
 * factura ese mes (el backend lee el fin como cota exclusiva de períodos).
 */
export function mesesElegibles(contract: ContractResponse, hoyISO: string): MesElegible[] {
  const [hoyAnio, hoyMes] = hoyISO.split("-").map(Number);
  const [finAnio, finMes, finDia] = contract.endDate.split("-").map(Number);
  const ultimo = (finAnio * 12 + (finMes - 1)) - (finDia === 1 ? 1 : 0);
  const meses: MesElegible[] = [];
  for (let m = hoyAnio * 12 + hoyMes; m <= ultimo; m++) {
    const valor = primerDia(Math.floor(m / 12), m % 12);
    meses.push({ valor, etiqueta: formatearPeriodo(valor) });
  }
  return meses;
}

function indiceDelContrato(contract: ContractResponse): "IPC" | "ICL" | null {
  if (contract.incrementMethod !== "INDEX") return null;
  return contract.incrementIndexName === "IPC" ? "IPC" : "ICL";
}

/** Las condiciones actuales, para que el propietario cambie sólo lo que cambia. */
export function condicionesIniciales(contract: ContractResponse, meses: MesElegible[]): CondicionesNuevas {
  const indice = indiceDelContrato(contract);
  return {
    mes: meses[0]?.valor ?? "",
    alquiler: String(Math.round(contract.currentRent)),
    diaVencimiento: contract.dueDay,
    metodo: contract.incrementMethod === "NONE" ? "NONE" : indice ?? "FIXED_PERCENTAGE",
    porcentaje: contract.incrementMethod === "FIXED_PERCENTAGE" && contract.incrementValue != null
      ? String(contract.incrementValue)
      : "",
    // Un contrato sin ajuste no tiene frecuencia: si se pasa a uno que ajusta, arranca en 6.
    frecuencia: contract.incrementFrequencyMonths ?? 6,
  };
}

/**
 * Para editar un cambio ya programado (ALQ-221): parte de lo programado —su mes
 * y su alquiler base—, no de lo que rige hoy. Si el mes programado ya no es
 * elegible (pasó, por ejemplo), cae en el primero que sí lo es.
 *
 * El alquiler va exacto, centavos incluidos (ALQ-37): redondearlo haría que
 * guardar sin tocar nada cambiara el monto programado.
 */
export function condicionesDelProgramado(programado: ContractResponse, meses: MesElegible[]): CondicionesNuevas {
  const mesProgramado = programado.startDate.slice(0, 7) + "-01";
  return {
    ...condicionesIniciales(programado, meses),
    mes: meses.some((m) => m.valor === mesProgramado) ? mesProgramado : meses[0]?.valor ?? "",
    alquiler: String(programado.initialRentAmount),
  };
}

/**
 * Un cambio programado se corrige o se cancela sólo mientras su mes es posterior
 * al corriente (ALQ-37): desde el día 1 de ese mes el backend ya lo da por
 * vigente, aunque todavía no lo haya activado. Compara «AAAA-MM» como texto, sin
 * pasar por `Date`, para que la zona horaria no corra el borde del mes.
 */
export function programadoEditable(programado: ContractResponse, hoyISO: string): boolean {
  return programado.startDate.slice(0, 7) > hoyISO.slice(0, 7);
}

/**
 * El mes desde el que rige un cambio, para nombrarlo en una frase: «diciembre», y
 * «diciembre 2027» si no es de este año, para que no se confunda con el próximo.
 */
export function mesDelCambio(inicioISO: string, hoyISO: string): string {
  const periodo = formatearPeriodo(inicioISO);
  return inicioISO.slice(0, 4) === hoyISO.slice(0, 4) ? periodo.split(" ")[0] : periodo;
}

/**
 * El alquiler se escribe como se lee en es-AR: el punto agrupa miles y la coma
 * separa los centavos. Guarda el valor como `Number` lo entiende («700000.5»).
 */
export function leerAlquilerDelCampo(texto: string): string {
  const [entero, ...resto] = texto.replace(/\./g, "").split(",");
  const digitos = entero.replace(/\D/g, "");
  if (resto.length === 0) return digitos;
  return `${digitos}.${resto.join("").replace(/\D/g, "").slice(0, 2)}`;
}

/** Lo inverso de `leerAlquilerDelCampo`: «700000.5» se muestra «700.000,5». */
export function mostrarAlquilerEnElCampo(alquiler: string): string {
  if (!alquiler) return "";
  const [entero, decimales] = alquiler.split(".");
  const miles = Number(entero || "0").toLocaleString("es-AR");
  return decimales === undefined ? miles : `${miles},${decimales}`;
}

/** Lo que se le dice al propietario cuando el cambio ya no está programado. */
export const CAMBIO_YA_NO_PROGRAMADO = "Este cambio ya entró en vigencia o fue cancelado.";

/** `true` si el backend dice que no hay (o ya no hay) un cambio programado que tocar. */
export function esCambioYaNoProgramado(err: unknown): boolean {
  return err instanceof ApiError && err.type === ERROR.SCHEDULED_SCHEMA_CHANGE_NOT_FOUND;
}

export type AccionSobreElCambio = "programar" | "editar" | "cancelar";

const NO_SE_PUDO: Record<AccionSobreElCambio, string> = {
  programar: "No pudimos programar el cambio. Inténtelo de nuevo más tarde.",
  editar: "No pudimos guardar el cambio. Inténtelo de nuevo más tarde.",
  cancelar: "No pudimos cancelar el cambio. Inténtelo de nuevo más tarde.",
};

/**
 * El motivo de un rechazo al programar, corregir o cancelar un cambio de
 * condiciones, en un solo lugar. El backend distingue cada rechazo con un `type`
 * estable (RFC 9457): los que el formulario no puede prevenir —una cuota ya paga,
 * un cambio que otra pestaña programó antes— llegan como 409 y se dicen acá; las
 * validaciones de fecha (400) son casos que el selector de meses ya evita y caen
 * en el mensaje general de la acción.
 */
export function mensajeDeErrorDelCambio(err: unknown, accion: AccionSobreElCambio): string {
  if (err instanceof AuthExpiredError) return "Su sesión expiró. Vuelva a iniciar sesión.";
  const conDatos = accion === "editar" ? "guardar" : "programar";
  const fallback = err instanceof ApiError && err.status === 400
    ? `El cambio no se pudo ${conDatos} con esos datos. Revise el mes y las condiciones.`
    : NO_SE_PUDO[accion];
  return copyDeError(err, {
    fallback,
    overrides: {
      [ERROR.SCHEMA_CHANGE_OVER_PAID_INVOICE]:
        "Hay una cuota ya paga desde ese mes. Elija un mes posterior a la última cuota cobrada.",
      [ERROR.CONTRACT_ALREADY_HAS_SUCCESSOR]: "Este contrato ya tiene un cambio programado.",
      [ERROR.SCHEDULED_SCHEMA_CHANGE_NOT_FOUND]: CAMBIO_YA_NO_PROGRAMADO,
      [ERROR.EFFECTIVE_FROM_NOT_FIRST_OF_MONTH]: fallback,
      [ERROR.EFFECTIVE_FROM_NOT_FUTURE]: fallback,
      [ERROR.EFFECTIVE_FROM_OUTSIDE_TERM]: fallback,
    },
  });
}

export type ErroresCondiciones = Partial<Record<"mes" | "alquiler" | "diaVencimiento" | "porcentaje" | "frecuencia", string>>;

export function validarCondiciones(c: CondicionesNuevas, meses: MesElegible[]): ErroresCondiciones {
  const errores: ErroresCondiciones = {};
  if (!meses.some((m) => m.valor === c.mes)) errores.mes = "Elija un mes posterior al actual y dentro del contrato.";
  if (!(Number(c.alquiler) > 0)) errores.alquiler = "Escriba un alquiler mayor a cero.";
  if (!Number.isInteger(c.diaVencimiento) || c.diaVencimiento < 1 || c.diaVencimiento > 28) {
    errores.diaVencimiento = "El día de vencimiento va del 1 al 28.";
  }
  if (c.metodo !== "NONE" && (!Number.isInteger(c.frecuencia) || c.frecuencia < 1)) errores.frecuencia = "La actualización es cada 1 mes o más.";
  if (c.metodo === "FIXED_PERCENTAGE" && !(Number(c.porcentaje) > 0)) {
    errores.porcentaje = "Escriba un porcentaje mayor a cero.";
  }
  return errores;
}

/**
 * El backend separa el cómo del qué y es excluyente: FIXED_PERCENTAGE exige
 * `incrementValue` y prohíbe `incrementIndexName`; INDEX al revés. Mandar los
 * dos, o ninguno, es un 400. NONE no lleva ni frecuencia, ni índice, ni valor.
 */
export function armarPedido(c: CondicionesNuevas): ScheduledSchemaChangeRequest {
  const base = { effectiveFrom: c.mes, rentBaseline: Number(c.alquiler), dueDay: c.diaVencimiento };
  if (c.metodo === "NONE") return { ...base, incrementMethod: "NONE" };
  return {
    ...base,
    incrementFrequencyMonths: c.frecuencia,
    ...(c.metodo === "FIXED_PERCENTAGE"
      ? { incrementMethod: "FIXED_PERCENTAGE" as const, incrementValue: Number(c.porcentaje) }
      : { incrementMethod: "INDEX" as const, incrementIndexName: c.metodo }),
  };
}

/** Lo que rige desde el mes elegido, en una línea por condición. */
export function resumenDeCondiciones(c: CondicionesNuevas, moneda?: Currency): string[] {
  const cada = `cada ${c.frecuencia} ${c.frecuencia === 1 ? "mes" : "meses"}`;
  return [
    `Alquiler de ${simboloDe(moneda)} ${Number(c.alquiler).toLocaleString("es-AR", { maximumFractionDigits: 2 })} por mes`,
    `Vence el día ${c.diaVencimiento}`,
    c.metodo === "NONE" ? "Sin ajuste: el monto queda fijo"
      : c.metodo === "FIXED_PERCENTAGE" ? `Sube ${c.porcentaje} % ${cada}` : `Ajusta por ${c.metodo} ${cada}`,
  ];
}
