import type { CommissionPayer, ContractTerms, Currency, LateFeeMethod } from "@/lib/backend-types";
import { simboloDe } from "@/lib/formato";
import { armarGarantias, hayErrores, validarGarantias, type GarantiaBorrador } from "@/lib/garantias";

/**
 * «Otras condiciones» del alta de contrato: lo que el propietario puede dejar para después.
 * Todo es texto mientras se escribe; lo que queda vacío no se manda.
 */
export type PunitoriosBorrador = {
  method: LateFeeMethod | null;
  /** Porcentaje o monto según el método. */
  value: string;
  graceDays: string;
};

export type OtrasCondiciones = {
  /** Sólo dígitos. */
  deposito: string;
  /** Moneda del depósito. `null` = sigue la del contrato (se resuelve al armar el pedido y los resúmenes). */
  monedaDeposito: Currency | null;
  /** Porcentaje, con coma o punto decimal. */
  comision: string;
  quienPagaComision: CommissionPayer | null;
  punitorios: PunitoriosBorrador;
  garantias: GarantiaBorrador[];
};

export const SIN_OTRAS_CONDICIONES: OtrasCondiciones = {
  deposito: "",
  monedaDeposito: null,
  comision: "",
  quienPagaComision: null,
  punitorios: { method: null, value: "", graceDays: "" },
  garantias: [],
};

export type GrupoDeCondiciones = "deposito" | "comision" | "punitorios" | "garantias";

export const GRUPOS: { grupo: GrupoDeCondiciones; titulo: string }[] = [
  { grupo: "deposito", titulo: "Depósito" },
  { grupo: "comision", titulo: "Comisión de la inmobiliaria" },
  { grupo: "punitorios", titulo: "Punitorios" },
  { grupo: "garantias", titulo: "Garantías" },
];

export const QUIEN_PAGA: { valor: CommissionPayer; etiqueta: string }[] = [
  { valor: "LANDLORD", etiqueta: "La paga el propietario" },
  { valor: "TENANT", etiqueta: "La paga el inquilino" },
  { valor: "SHARED", etiqueta: "Entre los dos" },
];

/** Cada método con el ejemplo de una cláusula típica y la unidad en que se escribe el valor. */
export const METODOS_DE_PUNITORIOS: { method: LateFeeMethod; titulo: string; ejemplo: string; unidad: "%" | "$"; sufijo: string }[] = [
  { method: "PERCENT_PER_DAY", titulo: "Un porcentaje por día de atraso", ejemplo: "0,5 % por día", unidad: "%", sufijo: "% por día" },
  { method: "PERCENT_PER_MONTH", titulo: "Un porcentaje mensual, proporcional a los días", ejemplo: "5 % mensual", unidad: "%", sufijo: "% mensual" },
  { method: "PERCENT_PER_YEAR", titulo: "Una tasa anual, proporcional a los días", ejemplo: "60 % anual", unidad: "%", sufijo: "% anual" },
  { method: "FIXED_PER_DAY", titulo: "Un monto fijo por día de atraso", ejemplo: "$ 5.000 por día", unidad: "$", sufijo: "por día" },
  { method: "FIXED_ONCE", titulo: "Una multa única", ejemplo: "$ 20.000 una sola vez", unidad: "$", sufijo: "una sola vez" },
];

export function definicionDeMetodo(method: LateFeeMethod) {
  return METODOS_DE_PUNITORIOS.find((m) => m.method === method)!;
}

/** «0,5» y «0.5» son lo mismo; cualquier otra cosa no es un número. */
export function numeroDecimal(texto: string): number {
  const limpio = texto.trim().replace(",", ".");
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(limpio) ? Number(limpio) : Number.NaN;
}

/** Sólo dígitos y a lo sumo un separador decimal. */
export function soloDecimal(texto: string): string {
  const limpio = texto.replace(/[^\d.,]/g, "");
  const corte = limpio.search(/[.,]/);
  return corte === -1 ? limpio : limpio.slice(0, corte + 1) + limpio.slice(corte + 1).replace(/[.,]/g, "");
}

export function punitoriosCargados(p: PunitoriosBorrador): boolean {
  return p.method !== null;
}

export function hayOtrasCondiciones(o: OtrasCondiciones): boolean {
  return o.deposito !== "" || o.comision !== "" || punitoriosCargados(o.punitorios) || o.garantias.length > 0;
}

export type ErroresDeOtrasCondiciones = Partial<Record<"comision" | "punitorios" | "diasDeGracia", string>>;

export function validarOtrasCondiciones(o: OtrasCondiciones): ErroresDeOtrasCondiciones {
  const errores: ErroresDeOtrasCondiciones = {};
  if (o.comision !== "") {
    const comision = numeroDecimal(o.comision);
    if (Number.isNaN(comision) || comision > 100) errores.comision = "La comisión es un porcentaje entre 0 y 100.";
  }
  if (o.punitorios.method !== null) {
    const valor = numeroDecimal(o.punitorios.value);
    if (Number.isNaN(valor) || valor <= 0) errores.punitorios = "Indique cuánto se cobra por el atraso.";
  }
  return errores;
}

/** ¿Se puede seguir? Las garantías con datos incompletos también lo impiden. */
export function otrasCondicionesValidas(o: OtrasCondiciones): boolean {
  return Object.keys(validarOtrasCondiciones(o)).length === 0 && !hayErrores(validarGarantias(o.garantias));
}

/** La moneda en que se carga el depósito: la elegida, o la del contrato si no se eligió ninguna. */
export function monedaDelDeposito(o: OtrasCondiciones, monedaDelContrato: Currency | undefined): Currency {
  return o.monedaDeposito ?? monedaDelContrato ?? "ARS";
}

/**
 * Sólo lo que se cargó: un campo vacío no viaja, porque un cero o un `false` serían un dato que nadie dio.
 * El depósito viaja siempre con su moneda (el backend la exige con el monto y la rechaza sin él).
 */
export function armarOtrasCondiciones(o: OtrasCondiciones, monedaDelContrato: Currency | undefined): Partial<ContractTerms> {
  const terminos: Partial<ContractTerms> = {};
  if (o.deposito !== "") {
    terminos.depositAmount = Number(o.deposito);
    terminos.depositCurrency = monedaDelDeposito(o, monedaDelContrato);
  }
  if (o.comision !== "") {
    terminos.commissionPercent = numeroDecimal(o.comision);
    if (o.quienPagaComision !== null) terminos.commissionPayer = o.quienPagaComision;
  }
  if (o.punitorios.method !== null) {
    terminos.lateFeeMethod = o.punitorios.method;
    terminos.lateFeeValue = numeroDecimal(o.punitorios.value);
    if (o.punitorios.graceDays !== "") terminos.lateFeeGraceDays = Number(o.punitorios.graceDays);
  }
  if (o.garantias.length > 0) terminos.guarantees = armarGarantias(o.garantias);
  return terminos;
}

/** El monto en la moneda indicada. Ausente = pesos. */
const MONTO = (n: number, moneda?: Currency) => `${simboloDe(moneda)} ${n.toLocaleString("es-AR")}`;
const PORCENTAJE = (texto: string) => `${texto.trim().replace(".", ",")} %`;

function montoDePunitorios(p: PunitoriosBorrador, method: LateFeeMethod, moneda?: Currency): string {
  const { unidad, sufijo } = definicionDeMetodo(method);
  const valor = numeroDecimal(p.value);
  if (Number.isNaN(valor)) return "—";
  if (unidad === "$") return `${MONTO(valor, moneda)} ${sufijo}`;
  return `${PORCENTAJE(p.value)} ${sufijo.replace(/^% /, "")}`;
}

function textoDeGracia(graceDays: string): string {
  if (graceDays === "") return "";
  const unidad = graceDays === "1" ? "día" : "días";
  return ` · ${graceDays} ${unidad} de gracia`;
}

export function describirPunitorios(p: PunitoriosBorrador, moneda?: Currency): string {
  if (p.method === null) return "Sin cargar";
  return `${montoDePunitorios(p, p.method, moneda)}${textoDeGracia(p.graceDays)}`;
}

function textoDeGarantias(cantidad: number): string {
  if (cantidad === 0) return "Sin cargar";
  return `${cantidad} ${cantidad === 1 ? "garantía" : "garantías"}`;
}

/**
 * Una línea por grupo, para la lista del paso y para la revisión. `moneda` es la del contrato: la
 * usan los punitorios y el depósito que no eligió la suya.
 */
export function resumenDeGrupo(o: OtrasCondiciones, grupo: GrupoDeCondiciones, moneda?: Currency): string {
  switch (grupo) {
    case "deposito":
      return o.deposito === "" ? "Sin cargar" : MONTO(Number(o.deposito), monedaDelDeposito(o, moneda));
    case "comision": {
      if (o.comision === "") return "Sin cargar";
      const quien = QUIEN_PAGA.find((q) => q.valor === o.quienPagaComision)?.etiqueta.toLowerCase();
      return quien ? `${PORCENTAJE(o.comision)} · ${quien}` : PORCENTAJE(o.comision);
    }
    case "punitorios":
      return describirPunitorios(o.punitorios, moneda);
    case "garantias":
      return textoDeGarantias(o.garantias.length);
  }
}

export function resumenDeOtrasCondiciones(o: OtrasCondiciones, moneda?: Currency): string {
  const cargados = GRUPOS.filter(({ grupo }) => resumenDeGrupo(o, grupo, moneda) !== "Sin cargar");
  return cargados.length === 0
    ? "Sin cargar"
    : cargados.map(({ grupo, titulo }) => `${titulo}: ${resumenDeGrupo(o, grupo, moneda)}`).join(" · ");
}
