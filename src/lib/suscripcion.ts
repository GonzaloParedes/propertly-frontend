/**
 * Planes y suscripción del propietario (ALQ-237, ALQ-238).
 *
 * Todo lo que el front sabe de la forma de la API de planes vive acá —tipos, cliente y los
 * cálculos chicos que se derivan de ella—, para que un ajuste del contrato con el backend sea
 * un cambio de este archivo. Los montos son pesos argentinos enteros, con IVA.
 * Contrato: `openspec/changes/subscription-plans` del repo de orquestación.
 */
import { apiGet, apiPost, ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import { diferenciaEnDias, hoyEnArgentina } from "@/lib/formato";

export type CodigoDePlan = "FREE" | "OWNER" | "AGENCY";
export type EstadoDeSuscripcion = "ACTIVE" | "TRIALING" | "PAST_DUE";
export type PeriodoDeCobro = "MONTHLY" | "YEARLY";

export interface PrecioDePlan {
  baseAmount: number;
  extraContractAmount: number;
}

/** Un plan de `GET /plans`: público, con los precios vigentes. */
export interface Plan {
  code: CodigoDePlan;
  available: boolean;
  includedContracts: number;
  /** `null` si el plan no tiene techo de contratos extra. */
  maxContracts: number | null;
  monthly: PrecioDePlan;
  yearly: PrecioDePlan;
}

export interface ProximoCobro {
  amount: number;
  /** `LocalDate`. */
  date: string;
}

/** La suscripción del propietario: `GET /users/me/subscription` y la respuesta de cada acción. */
export interface Suscripcion {
  plan: CodigoDePlan;
  status: EstadoDeSuscripcion;
  billingPeriod: PeriodoDeCobro | null;
  extraContracts: number;
  /** Contratos activos que admite hoy: los incluidos más los extra. */
  limit: number;
  activeContracts: number;
  trialAvailable: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  pastDueSince: string | null;
  nextCharge: ProximoCobro | null;
  /** El cobro es de mentira (pasarela simulada): hay que decírselo a quien lo mira. */
  simulatedBilling: boolean;
  /** Hay una forma de pago guardada: al terminar la prueba se cobra solo. */
  paymentMethodOnFile: boolean;
}

export interface Cobro {
  id: number | string;
  amount: number;
  periodStart: string;
  periodEnd: string;
  status: "APPROVED" | "DECLINED";
  simulated: boolean;
  /** Instante ISO. */
  createdAt: string;
}

/** Lo único que viaja del medio de pago: un token, nunca datos de tarjeta. */
export type TokenDePago = "mock_ok" | "mock_decline";

export interface PedidoDePago {
  plan: "OWNER";
  billingPeriod: PeriodoDeCobro;
  extraContracts: number;
  paymentMethodToken: TokenDePago;
}

export const SuscripcionApi = {
  planes: () => apiGet<Plan[]>("/plans"),
  obtener: () => apiGet<Suscripcion>("/users/me/subscription"),
  cobros: () => apiGet<Cobro[]>("/users/me/subscription/charges"),
  iniciarPrueba: () => apiPost<Suscripcion>("/users/me/subscription/trial"),
  pagar: (pedido: PedidoDePago) => apiPost<Suscripcion>("/users/me/subscription/checkout", pedido),
  cancelar: () => apiPost<Suscripcion>("/users/me/subscription/cancel"),
  reanudar: () => apiPost<Suscripcion>("/users/me/subscription/resume"),
};

// --- Planes públicos (ALQ-245: Basic / Pro / Ultra) ---

export type CodigoDePlanPublico = "BASIC" | "PRO" | "ULTRA";

/**
 * Un plan de `GET /plans` con la grilla Basic / Pro / Ultra. Pro tiene precio fijo (`extraContractAmount` 0); Ultra
 * incluye 20 contratos y cobra `extraContractAmount` por cada uno de más, sin tope (`maxContracts` nulo).
 */
export interface PlanPublico {
  code: CodigoDePlanPublico;
  includedContracts: number;
  maxContracts: number | null;
  monthly: PrecioDePlan;
  yearly: PrecioDePlan;
}

/**
 * Los precios de ALQ-245, pesos con IVA. Son el respaldo de la landing cuando `GET /plans` no responde o el
 * entorno no tiene `NEXT_PUBLIC_API_URL`: lo que se promete siempre tiene un número. Un único lugar donde
 * cambiarlos si el contrato cambia; la lista pública los reemplaza apenas el backend contesta.
 */
export const PLANES_DE_RESPALDO: readonly PlanPublico[] = [
  { code: "BASIC", includedContracts: 2, maxContracts: 2, monthly: { baseAmount: 0, extraContractAmount: 0 }, yearly: { baseAmount: 0, extraContractAmount: 0 } },
  { code: "PRO", includedContracts: 10, maxContracts: 10, monthly: { baseAmount: 15000, extraContractAmount: 0 }, yearly: { baseAmount: 150000, extraContractAmount: 0 } },
  { code: "ULTRA", includedContracts: 20, maxContracts: null, monthly: { baseAmount: 25000, extraContractAmount: 5000 }, yearly: { baseAmount: 250000, extraContractAmount: 50000 } },
];

function esPrecio(valor: unknown): valor is PrecioDePlan {
  const p = valor as PrecioDePlan | null;
  return typeof p?.baseAmount === "number" && typeof p?.extraContractAmount === "number";
}

function esPlanPublico(valor: unknown, codigo: CodigoDePlanPublico): valor is PlanPublico {
  const p = valor as PlanPublico | null;
  return p?.code === codigo && typeof p.includedContracts === "number"
    && (p.maxContracts === null || typeof p.maxContracts === "number") && esPrecio(p.monthly) && esPrecio(p.yearly);
}

/** Los tres planes, en orden. Lo que la respuesta trae mal formado o no trae se reemplaza por el respaldo, plan por plan. */
export function planesORespaldo(respuesta: unknown): PlanPublico[] {
  const lista = Array.isArray(respuesta) ? respuesta : [];
  return PLANES_DE_RESPALDO.map((respaldo) => lista.find((plan) => esPlanPublico(plan, respaldo.code)) ?? respaldo);
}

export function planPublico(planes: readonly PlanPublico[], codigo: CodigoDePlanPublico): PlanPublico {
  return planes.find((plan) => plan.code === codigo) ?? PLANES_DE_RESPALDO.find((plan) => plan.code === codigo)!;
}

const NOMBRES_PUBLICOS: Record<CodigoDePlanPublico, string> = { BASIC: "Basic", PRO: "Pro", ULTRA: "Ultra" };

export function nombreDelPlanPublico(codigo: CodigoDePlanPublico): string {
  return NOMBRES_PUBLICOS[codigo];
}

/** Lo que cuesta un plan para `activos` contratos activos: el precio base más, en Ultra, cada contrato de más. */
export function costoDelPlanPublico(plan: PlanPublico, periodo: PeriodoDeCobro, activos: number): number {
  const precio = periodo === "YEARLY" ? plan.yearly : plan.monthly;
  const demas = plan.maxContracts === null ? Math.max(0, activos - plan.includedContracts) : 0;
  return precio.baseAmount + demas * precio.extraContractAmount;
}

export interface Recomendacion {
  plan: PlanPublico;
  /** Contratos activos por encima de los incluidos (sólo Ultra los cobra). */
  demas: number;
  costo: number;
}

/** El plan que le conviene a quien tiene `activos` contratos activos: el más barato que los admite. */
export function recomendarPlan(planes: readonly PlanPublico[], activos: number, periodo: PeriodoDeCobro): Recomendacion {
  const [basic, pro, ultra] = (["BASIC", "PRO", "ULTRA"] as const).map((codigo) => planPublico(planes, codigo));
  const plan = activos <= basic.includedContracts ? basic : activos <= pro.includedContracts ? pro : ultra;
  return { plan, demas: plan.maxContracts === null ? Math.max(0, activos - plan.includedContracts) : 0, costo: costoDelPlanPublico(plan, periodo, activos) };
}

// --- Constantes del producto ---

export const DIAS_DE_PRUEBA = 30;
export const MAXIMO_DE_EXTRAS = 15;
/** Con la prueba por terminar (o el pago en mora) se avisa en todo el panel. */
export const DIAS_PARA_AVISAR_PRUEBA = 7;
/** Una renovación rechazada se reintenta a diario durante estos días y después se vuelve a Gratis. */
export const DIAS_DE_GRACIA = 7;

/** La ruta del checkout y el ancla de la sección Plan en Configuración. */
export const RUTA_DE_PAGO = "/dashboard/plan/pagar";
export const RUTA_DEL_PLAN = "/dashboard/configuracion#plan";

const NOMBRES: Record<CodigoDePlan, string> = { FREE: "Gratis", OWNER: "Propietario", AGENCY: "Inmobiliaria" };

/** «Gratis», «Propietario», «Inmobiliaria». */
export function nombreDelPlan(codigo: CodigoDePlan): string {
  return NOMBRES[codigo];
}

export function etiquetaDelPeriodo(periodo: PeriodoDeCobro): string {
  return periodo === "YEARLY" ? "Anual" : "Mensual";
}

// --- Cálculos ---

/** El total de un checkout: el precio base del período más los contratos extra. */
export function totalDelPlan(plan: Plan, periodo: PeriodoDeCobro, extras: number): number {
  const precio = periodo === "YEARLY" ? plan.yearly : plan.monthly;
  return precio.baseAmount + extras * precio.extraContractAmount;
}

/** Cuántos contratos activos admite el checkout: los incluidos más los extra. */
export function limiteConExtras(plan: Plan, extras: number): number {
  return plan.includedContracts + extras;
}

/** El tope de extras que se ofrece: lo que dice el plan, sin pasar los 15 de la especificación. */
export function maximoDeExtras(plan: Plan): number {
  const delPlan = plan.maxContracts === null ? MAXIMO_DE_EXTRAS : plan.maxContracts - plan.includedContracts;
  return Math.max(0, Math.min(MAXIMO_DE_EXTRAS, delPlan));
}

/** Fracción de uso entre 0 y 100, para la barra. */
export function porcentajeDeUso(activos: number, limite: number): number {
  if (limite <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((activos / limite) * 100)));
}

/** ¿Ya no cabe otro contrato activo en el plan? */
export function estaAlLimite(suscripcion: Suscripcion): boolean {
  return suscripcion.activeContracts >= suscripcion.limit;
}

/** Los días que faltan para `fechaISO` (fecha o instante), contados en el calendario argentino. Negativo si ya pasó. */
export function diasHasta(fechaISO: string, ahora: Date = new Date()): number {
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaISO) ? fechaISO : hoyEnArgentina(new Date(fechaISO));
  return diferenciaEnDias(hoyEnArgentina(ahora), fecha);
}

/** La fecha local argentina de un instante ISO, como `LocalDate`. */
export function fechaDeInstante(instanteISO: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(instanteISO) ? instanteISO : hoyEnArgentina(new Date(instanteISO));
}

export function sumarDias(fechaISO: string, dias: number): string {
  const [anio, mes, dia] = fechaISO.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

/** Cuándo vuelve a Gratis una suscripción en mora si no regulariza. */
export function finDeLaGracia(suscripcion: Suscripcion): string | null {
  return suscripcion.pastDueSince ? sumarDias(suscripcion.pastDueSince, DIAS_DE_GRACIA) : null;
}

/** ¿Pagar ahora no cobra nada? Sí durante la prueba y cuando todavía se puede empezar una: el cobro llega al terminar. */
export function pagarEmpiezaLaPrueba(suscripcion: Suscripcion | null): boolean {
  return suscripcion !== null && (suscripcion.status === "TRIALING" || (suscripcion.plan === "FREE" && suscripcion.trialAvailable));
}

/** La fecha del primer cobro de quien paga hoy sin cobro: el fin de su prueba, o dentro de 30 días si todavía no empezó. */
export function fechaDelPrimerCobro(suscripcion: Suscripcion, hoy: string = hoyEnArgentina()): string {
  return suscripcion.status === "TRIALING" && suscripcion.trialEndsAt ? fechaDeInstante(suscripcion.trialEndsAt) : sumarDias(hoy, DIAS_DE_PRUEBA);
}

/** Los días que le quedan a la prueba, o `null` si no está probando. */
export function diasDePruebaRestantes(suscripcion: Suscripcion, ahora: Date = new Date()): number | null {
  if (suscripcion.status !== "TRIALING" || !suscripcion.trialEndsAt) return null;
  return Math.max(0, diasHasta(suscripcion.trialEndsAt, ahora));
}

/** «quedan 23 días», «queda 1 día», «termina hoy». */
export function textoDeDiasRestantes(dias: number): string {
  if (dias <= 0) return "termina hoy";
  return dias === 1 ? "queda 1 día" : `quedan ${dias} días`;
}

export type AvisoDePlan =
  | { tipo: "prueba"; dias: number; sinFormaDePago: boolean }
  | { tipo: "mora"; hasta: string | null };

/** El aviso que va en todo el panel: prueba con 7 días o menos, o pago en mora. `null` si no hay nada que decir. */
export function avisoDePlan(suscripcion: Suscripcion, ahora: Date = new Date()): AvisoDePlan | null {
  if (suscripcion.status === "PAST_DUE") return { tipo: "mora", hasta: finDeLaGracia(suscripcion) };
  const dias = diasDePruebaRestantes(suscripcion, ahora);
  if (dias !== null && dias <= DIAS_PARA_AVISAR_PRUEBA) return { tipo: "prueba", dias, sinFormaDePago: !suscripcion.paymentMethodOnFile };
  return null;
}

// --- Errores ---

export function esLimiteDeContratos(err: unknown): boolean {
  return err instanceof ApiError && err.type === ERROR.PLAN_ACTIVE_CONTRACT_LIMIT_REACHED;
}

export function esPagoRechazado(err: unknown): boolean {
  return err instanceof ApiError && err.type === ERROR.PAYMENT_DECLINED;
}

/** Los datos de un `plan-active-contract-limit-reached` (extensiones `limit`, `current` y `plan`), si vienen. */
export function datosDelLimite(err: unknown): { limit: number | null; current: number | null; plan: CodigoDePlan | null } {
  const ext = err instanceof ApiError ? err.extensions : null;
  const numero = (valor: unknown) => (typeof valor === "number" ? valor : null);
  const plan = ext?.plan === "FREE" || ext?.plan === "OWNER" || ext?.plan === "AGENCY" ? ext.plan : null;
  return { limit: numero(ext?.limit), current: numero(ext?.current), plan };
}

// --- Aviso entre pantallas ---

/** Cuando cambia la suscripción, la pantalla que lo hizo avisa al resto (el cartel del panel, la sección Plan). */
export const SUSCRIPCION_CAMBIO = "alquia:suscripcion-cambio";

export function avisarCambioDeSuscripcion(suscripcion: Suscripcion): void {
  window.dispatchEvent(new CustomEvent<Suscripcion>(SUSCRIPCION_CAMBIO, { detail: suscripcion }));
}
