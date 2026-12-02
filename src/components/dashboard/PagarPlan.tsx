"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PlanPicker, { type AccionDeTarjeta } from "@/components/planes/PlanPicker";
import { Icon } from "@/components/ui/Icon";
import { Cargando, Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { copyDeError } from "@/lib/error-codes";
import { track } from "@/lib/analytics";
import { irAUrl } from "@/lib/navegacion";
import { formatearDiaMes, formatearFecha, formatearMonto } from "@/lib/formato";
import {
  DIAS_DE_PRUEBA,
  RUTA_DEL_PLAN,
  SuscripcionApi,
  avisarCambioDeSuscripcion,
  costoDelPlan,
  esPagoRechazado,
  etiquetaDelPeriodo,
  fechaDelPrimerCobro,
  nombreDelPlan,
  pagarEmpiezaLaPrueba,
  pesos,
  planDeLista,
  type PeriodoDeCobro,
  type Plan,
  type PlanDePago,
  type Suscripcion,
} from "@/lib/suscripcion";

type Carga =
  | { fase: "cargando" }
  | { fase: "error" }
  | { fase: "lista"; planes: Plan[]; suscripcion: Suscripcion | null };

const esPlanDePago = (valor: string | undefined): valor is PlanDePago => valor === "PRO" || valor === "ULTRA";

/** Qué le pasa al período y a los días de prueba al pagar de nuevo, dicho antes de cobrar. */
function avisoDelCambio(suscripcion: Suscripcion | null, plan: Plan): string | null {
  if (!suscripcion) return null;
  if (suscripcion.status === "TRIALING") return "Durante la prueba no se cobra nada: conserva los días que le quedan y el primer cobro es cuando termina.";
  if (pagarEmpiezaLaPrueba(suscripcion)) return `Empieza su prueba de ${DIAS_DE_PRUEBA} días sin cobro. El primer cobro es cuando termina.`;
  if (suscripcion.plan !== "BASIC") return `Pasar a ${nombreDelPlan(plan.code)} es un cobro nuevo: se cobra hoy y el período empieza hoy, sin descontar lo ya pagado.`;
  return null;
}

function Resumen({ plan, periodo, activos, total, primerCobro }: Readonly<{ plan: Plan; periodo: PeriodoDeCobro; activos: number; total: number; primerCobro: string | null }>) {
  const precio = periodo === "YEARLY" ? plan.yearly : plan.monthly;
  const porPeriodo = periodo === "YEARLY" ? "por año" : "por mes";
  const sinTope = plan.maxContracts === null;
  const demas = sinTope ? Math.max(0, activos - plan.includedContracts) : 0;
  return <section className="owner-card owner-pago__resumen" aria-labelledby="pago-resumen">
    <h2 id="pago-resumen">Plan {nombreDelPlan(plan.code)} · {etiquetaDelPeriodo(periodo)}</h2>
    <dl className="owner-definition">
      <div><dt>Contratos activos</dt><dd>{sinTope ? `${plan.includedContracts} incluidos, sin tope` : `Hasta ${plan.includedContracts}`}</dd></div>
      <div><dt>Plan base</dt><dd>{formatearMonto(precio.baseAmount)} {porPeriodo}</dd></div>
      {demas > 0 && <div><dt>{demas} {demas === 1 ? "contrato de más" : "contratos de más"} a {formatearMonto(precio.extraContractAmount)}</dt><dd>{formatearMonto(demas * precio.extraContractAmount)} {porPeriodo}</dd></div>}
    </dl>
    {sinTope && <p className="owner-card__copy">Cada contrato activo por encima de los {plan.includedContracts} suma {formatearMonto(precio.extraContractAmount)} {porPeriodo}. Se cuentan en cada cobro.</p>}
    {primerCobro === null
      ? <p className="owner-pago__total"><span>Total hoy</span><output>{formatearMonto(total)}</output></p>
      : <>
        <p className="owner-pago__total"><output>Hoy no se cobra nada</output></p>
        <dl className="owner-definition"><div><dt>Primer cobro</dt><dd>{formatearMonto(total)} el {formatearFecha(primerCobro)}</dd></div></dl>
      </>}
  </section>;
}

/** Bajar de plan: sin pago ni tarjeta, sólo la confirmación de que empieza en el próximo cobro. */
function ConfirmarBajada({ suscripcion, destino, ocupado, onConfirmar, onVolver }: Readonly<{ suscripcion: Suscripcion; destino: Plan; ocupado: boolean; onConfirmar: () => void; onVolver: () => void }>) {
  const periodo = suscripcion.billingPeriod ?? "MONTHLY";
  const dia = suscripcion.currentPeriodEnd ? formatearDiaMes(suscripcion.currentPeriodEnd) : null;
  const precio = (periodo === "YEARLY" ? destino.yearly : destino.monthly).baseAmount;
  const nombre = nombreDelPlan(destino.code);
  return <div role="group" aria-labelledby="pago-bajar-titulo" className="owner-plan__confirmar owner-pago__bajar">
    <b id="pago-bajar-titulo">¿Cambiar a {nombre}?</b>
    <p>Sigue con el plan {nombreDelPlan(suscripcion.plan)} hasta {dia ? `el ${dia}` : "el próximo cobro"}. Desde ahí pasa a {nombre} por {pesos(precio)} {periodo === "YEARLY" ? "por año" : "por mes"}. Hoy no se cobra nada.</p>
    <div className="owner-plan__acciones">
      <button type="button" className="owner-button owner-button--small" onClick={onConfirmar} disabled={ocupado} aria-busy={ocupado || undefined}>{ocupado && <Spinner />}Sí, cambiar a {nombre}</button>
      <button type="button" className="owner-button owner-button--quiet owner-button--small" onClick={onVolver} disabled={ocupado}>No, mantener {nombreDelPlan(suscripcion.plan)}</button>
    </div>
  </div>;
}

/**
 * «Cambiar de plan» (ALQ-245), en `/dashboard/plan/pagar`, en dos pasos. Primero el selector de planes que comparte con la
 * landing, con lo que cada tarjeta ofrece según el plan actual; después, para un plan de pago, el checkout simulado de ese
 * plan y período. El checkout confirma con un token, nunca con datos de tarjeta (los campos son ilustrativos y no se leen).
 * Aprobado vuelve a Configuración con el plan nuevo; rechazado muestra el error y deja el formulario como estaba.
 * `planInicial` salta directo al checkout (es lo que usa «Cargar forma de pago»).
 */
export default function PagarPlan({ planInicial, periodoInicial }: Readonly<{ planInicial?: string; periodoInicial?: string }> = {}) {
  const router = useRouter();
  const toast = useToast();
  const [carga, setCarga] = useState<Carga>({ fase: "cargando" });
  const [intento, setIntento] = useState(0);
  const [paso, setPaso] = useState<{ plan: PlanDePago; periodo: PeriodoDeCobro } | null>(
    esPlanDePago(planInicial) ? { plan: planInicial, periodo: periodoInicial === "YEARLY" ? "YEARLY" : "MONTHLY" } : null,
  );
  const [rechazar, setRechazar] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [bajando, setBajando] = useState(false);
  // Bajar de plan no tiene paso de pago: se confirma en la página y queda programado para el próximo cobro.
  const [programando, setProgramando] = useState<PlanDePago | null>(null);
  const [guardandoCambio, setGuardandoCambio] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    Promise.all([SuscripcionApi.planes(), SuscripcionApi.obtener().catch(() => null)])
      .then(([planes, suscripcion]) => vigente && setCarga({ fase: "lista", planes, suscripcion }))
      .catch(() => vigente && setCarga({ fase: "error" }));
    return () => { vigente = false; };
  }, [intento]);

  const volver = <Link href={RUTA_DEL_PLAN} className="owner-pago__volver"><Icon name="arrow" size={16} />Volver a Configuración</Link>;
  if (carga.fase === "cargando") return <div className="owner-workspace"><div className="owner-content">{volver}<Cargando>Cargando los planes…</Cargando></div></div>;
  if (carga.fase === "error") {
    return <div className="owner-workspace"><div className="owner-content">
      {volver}
      <header className="owner-page-head"><div><h1>Elija su plan</h1></div></header>
      <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">No pudimos cargar los planes.</span></p>
      <p><button type="button" className="owner-button owner-button--secondary owner-button--small" onClick={() => { setCarga({ fase: "cargando" }); setIntento((n) => n + 1); }}>Reintentar</button></p>
    </div></div>;
  }

  const { planes, suscripcion } = carga;
  const simulado = suscripcion?.simulatedBilling !== false;

  // --- Paso 1: elegir plan ---
  if (paso === null) {
    const actual = suscripcion?.plan;
    const accionDe = (plan: Plan, periodo: PeriodoDeCobro): AccionDeTarjeta => {
      const elegir = () => { setError(null); setPaso({ plan: plan.code as PlanDePago, periodo }); };
      if (!suscripcion) return { tipo: "boton", texto: `Elegir ${nombreDelPlan(plan.code)}`, alHacerClic: plan.code === "BASIC" ? undefined : elegir, deshabilitado: plan.code === "BASIC" };
      if (plan.code === actual) {
        if (suscripcion.status === "TRIALING" && !suscripcion.paymentMethodOnFile) {
          return { tipo: "boton", texto: "Cargar forma de pago", alHacerClic: elegir, nota: "Sin ella vuelve a Basic al terminar la prueba." };
        }
        const proximo = suscripcion.nextCharge ? `Próximo cobro: ${pesos(suscripcion.nextCharge.amount)} el ${formatearDiaMes(suscripcion.nextCharge.date)}` : undefined;
        return { tipo: "boton", texto: "Su plan actual", deshabilitado: true, nota: proximo };
      }
      const diaDelCambio = suscripcion.currentPeriodEnd ? formatearDiaMes(suscripcion.currentPeriodEnd) : null;
      if (suscripcion.scheduledPlan === plan.code) {
        return { tipo: "boton", texto: diaDelCambio ? `Programado para el ${diaDelCambio}` : "Programado", deshabilitado: true };
      }
      if (plan.code === "BASIC") {
        return { tipo: "boton", texto: "Cambiar a Basic", secundario: true, ocupado: bajando, nota: suscripcion.status === "TRIALING" ? "La prueba termina hoy." : "Al terminar el período pagado.", alHacerClic: () => void bajarABasic() };
      }
      if (actual === "ULTRA" && plan.code === "PRO") {
        return { tipo: "boton", texto: "Cambiar a Pro", secundario: true, nota: diaDelCambio ? `Desde el próximo cobro (${diaDelCambio}).` : "Desde el próximo cobro.", alHacerClic: () => { setError(null); setProgramando("PRO"); } };
      }
      const secundario = plan.code !== "PRO";
      if (suscripcion.status === "TRIALING") return { tipo: "boton", texto: `Pasar a ${nombreDelPlan(plan.code)}`, secundario, alHacerClic: elegir, nota: "Hoy no se cobra nada." };
      if (suscripcion.plan === "BASIC" && suscripcion.trialAvailable) return { tipo: "boton", texto: "Empezar 30 días gratis", secundario, alHacerClic: elegir, nota: "Hoy no se cobra nada." };
      if (suscripcion.plan === "BASIC") return { tipo: "boton", texto: `Elegir ${nombreDelPlan(plan.code)}`, secundario, alHacerClic: elegir, nota: "Se cobra hoy." };
      return { tipo: "boton", texto: `Pasar a ${nombreDelPlan(plan.code)}`, secundario, alHacerClic: elegir, nota: "Se cobra desde hoy." };
    };

    async function bajarABasic() {
      setBajando(true);
      setError(null);
      try {
        const nueva = await SuscripcionApi.cancelar();
        avisarCambioDeSuscripcion(nueva);
        toast.exito(nueva.plan === "BASIC" || !nueva.currentPeriodEnd
          ? "Volvió al plan Basic."
          : `Va a pasar al plan Basic el ${formatearFecha(nueva.currentPeriodEnd)}. Hasta entonces sigue con su plan.`);
        router.push(RUTA_DEL_PLAN);
      } catch (err) {
        setError(copyDeError(err, { fallback: "No pudimos cambiar de plan. Inténtelo de nuevo." }));
        setBajando(false);
      }
    }

    async function programarCambio(destino: PlanDePago) {
      if (!suscripcion) return;
      setGuardandoCambio(true);
      setError(null);
      try {
        const nueva = await SuscripcionApi.pagar({
          plan: destino,
          billingPeriod: suscripcion.billingPeriod ?? "MONTHLY",
          // Bajar de plan no cobra nada hoy y usa la forma de pago guardada: no se manda token.
          // Un plan pago activo siempre la tiene; si faltara, el backend lo rechaza y se muestra el error.
        });
        avisarCambioDeSuscripcion(nueva);
        const dia = nueva.currentPeriodEnd ? formatearDiaMes(nueva.currentPeriodEnd) : null;
        toast.exito(dia ? `Su plan pasa a ${nombreDelPlan(destino)} el ${dia}.` : `Su plan pasa a ${nombreDelPlan(destino)} en el próximo cobro.`);
        router.push(RUTA_DEL_PLAN);
      } catch (err) {
        setError(copyDeError(err, { fallback: "No pudimos programar el cambio. Inténtelo de nuevo." }));
        setGuardandoCambio(false);
      }
    }

    const bajada = suscripcion
      ? `Tiene ${suscripcion.activeContracts}${suscripcion.limit === null ? "" : ` de ${suscripcion.limit}`} alquileres activos en el plan ${nombreDelPlan(suscripcion.plan)}.`
      : "Los tres planes tienen todas las funciones. Solo cambia cuántos alquileres activos puede tener.";
    return <div className="owner-workspace"><div className="owner-content">
      {volver}
      <header className="owner-page-head"><div><h1>Elija su plan</h1><p>{bajada}</p></div></header>
      {error && <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">{error}</span></p>}
      {programando && suscripcion && <ConfirmarBajada suscripcion={suscripcion} destino={planDeLista(planes, programando)} ocupado={guardandoCambio} onConfirmar={() => void programarCambio(programando)} onVolver={() => { setProgramando(null); setError(null); }} />}
      <PlanPicker
        planes={planes}
        actual={actual}
        // Al límite, el recomendador arranca con un alquiler más: es lo que vino a buscar.
        activosIniciales={suscripcion ? suscripcion.activeContracts + (suscripcion.limit !== null && suscripcion.activeContracts >= suscripcion.limit ? 1 : 0) : undefined}
        accionDe={accionDe}
        aviso={suscripcion?.plan === "BASIC" && suscripcion.trialAvailable ? `Pro y Ultra empiezan con ${DIAS_DE_PRUEBA} días gratis. El primer cobro es cuando termina la prueba.` : null}
      />
    </div></div>;
  }

  // --- Paso 2: checkout simulado del plan elegido ---
  const plan = planDeLista(planes, paso.plan);
  const periodo = paso.periodo;
  const activos = suscripcion?.activeContracts ?? 0;
  const total = costoDelPlan(plan, periodo, activos);
  const sinCobroHoy = pagarEmpiezaLaPrueba(suscripcion);
  const primerCobro = sinCobroHoy && suscripcion ? fechaDelPrimerCobro(suscripcion) : null;
  const aviso = avisoDelCambio(suscripcion, plan);

  async function confirmar() {
    setPagando(true);
    setError(null);
    try {
      const nueva = await SuscripcionApi.pagar({
        plan: plan.code as PlanDePago,
        billingPeriod: periodo,
        // Lo único del medio de pago que viaja: un token. Lo escrito en los campos de la tarjeta no se lee.
        ...(simulado ? { paymentMethodToken: rechazar ? "mock_decline" as const : "mock_ok" as const } : {}),
      });
      avisarCambioDeSuscripcion(nueva);
      // Sólo plan y período: ni montos ni datos de pago. Con Mercado Pago, `subscription_activated` sale al volver (RetornoDePago).
      track("subscription_started", { plan: plan.code as PlanDePago, billing_period: periodo });
      if (!nueva.redirectUrl && nueva.status === "ACTIVE") track("subscription_activated", { plan: nueva.plan, billing_period: periodo });
      // Con Mercado Pago el pago se hace allá: se sale de la app y se queda esperando (el botón sigue ocupado hasta que cambia la página).
      if (nueva.redirectUrl) return irAUrl(nueva.redirectUrl);
      const contratos = nueva.limit === null ? "sin tope de contratos activos" : `con hasta ${nueva.limit} contratos activos`;
      if (nueva.status === "TRIALING") {
        const cobro = nueva.nextCharge ?? (primerCobro ? { amount: total, date: primerCobro } : null);
        toast.exito(`Su prueba del plan ${nombreDelPlan(nueva.plan)} está activa, ${contratos}.${cobro ? ` El primer cobro, de ${formatearMonto(cobro.amount)}, es el ${formatearFecha(cobro.date)}.` : ""}`);
      } else {
        toast.exito(`Listo: ya tiene el plan ${nombreDelPlan(nueva.plan)}, ${contratos}.`);
      }
      router.push(RUTA_DEL_PLAN);
    } catch (err) {
      setError(esPagoRechazado(err)
        ? copyDeError(err)
        : copyDeError(err, { fallback: "No pudimos procesar el pago. No se cobró nada: inténtelo de nuevo." }));
      setPagando(false);
    }
  }

  const etiquetaDeConfirmar = !simulado ? "Continuar a Mercado Pago" : sinCobroHoy ? (suscripcion?.status === "TRIALING" ? "Confirmar" : "Empezar la prueba") : "Confirmar y activar";
  return <div className="owner-workspace"><div className="owner-content">
    <button type="button" className="owner-pago__volver owner-pago__volver--boton" onClick={() => { setPaso(null); setError(null); }} disabled={pagando}><Icon name="arrow" size={16} />Volver a los planes</button>
    <header className="owner-page-head">
      <div><h1>Confirmar su plan</h1><p>Plan {nombreDelPlan(plan.code)}, {etiquetaDelPeriodo(periodo).toLowerCase()}.</p></div>
    </header>
    {simulado && <p className="owner-plan__simulado owner-pago__simulado" role="note"><Icon name="alert" size={18} /><span>Pago de prueba: no se cobra nada.</span></p>}
    <div className="owner-pago">
      <div className="owner-pago__formulario">
        {simulado
          ? <section className="owner-card" aria-labelledby="pago-tarjeta">
          <h2 id="pago-tarjeta">Forma de pago</h2>
          {simulado && <p className="owner-card__copy">Estos datos son sólo ilustrativos: no se envían ni se guardan.</p>}
          <div className="owner-wizard-stack">
            <label className="owner-wizard-field"><span>Número de tarjeta</span><input inputMode="numeric" autoComplete="off" defaultValue="4242 4242 4242 4242" disabled={pagando} /></label>
            <div className="owner-wizard-duo">
              <label className="owner-wizard-field"><span>Vencimiento</span><input inputMode="numeric" autoComplete="off" defaultValue="12/28" disabled={pagando} /></label>
              <label className="owner-wizard-field"><span>Código</span><input inputMode="numeric" autoComplete="off" defaultValue="123" disabled={pagando} /></label>
            </div>
          </div>
          {simulado && <button type="button" role="switch" aria-checked={rechazar} className="owner-switch owner-pago__rechazo" onClick={() => setRechazar(!rechazar)} disabled={pagando}><span>Simular pago rechazado</span><i aria-hidden="true" /></button>}
        </section>
          : <section className="owner-card" aria-labelledby="pago-mp">
            <h2 id="pago-mp">Pago con Mercado Pago</h2>
            <p className="owner-card__copy">Va a terminar el pago en Mercado Pago. Al volver, activamos su plan apenas se acredite.</p>
          </section>}
      </div>
      <aside className="owner-pago__lateral">
        <Resumen plan={plan} periodo={periodo} activos={activos} total={total} primerCobro={primerCobro} />
        {aviso && <p className="owner-card__copy owner-pago__aviso">{aviso}</p>}
        {error && <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">{error}</span></p>}
        <button type="button" className="owner-button owner-pago__confirmar" onClick={() => void confirmar()} disabled={pagando} aria-busy={pagando || undefined}>
          {pagando ? <><Spinner />Confirmando…</> : etiquetaDeConfirmar}
        </button>
      </aside>
    </div>
  </div></div>;
}
