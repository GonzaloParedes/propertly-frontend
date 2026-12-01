"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Counter from "@/components/ui/Counter";
import { Icon } from "@/components/ui/Icon";
import { Cargando, Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { copyDeError } from "@/lib/error-codes";
import { formatearFecha, formatearMonto } from "@/lib/formato";
import {
  DIAS_DE_PRUEBA,
  RUTA_DEL_PLAN,
  SuscripcionApi,
  fechaDelPrimerCobro,
  pagarEmpiezaLaPrueba,
  avisarCambioDeSuscripcion,
  esPagoRechazado,
  etiquetaDelPeriodo,
  limiteConExtras,
  maximoDeExtras,
  nombreDelPlan,
  totalDelPlan,
  type Plan,
  type PeriodoDeCobro,
  type Suscripcion,
} from "@/lib/suscripcion";

type Carga =
  | { fase: "cargando" }
  | { fase: "error" }
  | { fase: "lista"; plan: Plan; otros: Plan[]; suscripcion: Suscripcion | null };

/** Qué le pasa al período y a los días de prueba al pagar de nuevo, dicho antes de cobrar. */
function avisoDelCambio(suscripcion: Suscripcion | null): string | null {
  if (!suscripcion) return null;
  if (suscripcion.status === "TRIALING") return "Durante la prueba no se cobra nada: conserva los días que le quedan y el primer cobro es cuando termina.";
  if (pagarEmpiezaLaPrueba(suscripcion)) return `Empieza su prueba de ${DIAS_DE_PRUEBA} días sin cobro. El primer cobro es cuando termina.`;
  if (suscripcion.plan === "OWNER") return "Cambiar el período o los contratos extra es un cobro nuevo: se cobra hoy y el período empieza hoy, sin descontar lo ya pagado.";
  return null;
}

function Resumen({ plan, periodo, extras, total, primerCobro }: Readonly<{ plan: Plan; periodo: PeriodoDeCobro; extras: number; total: number; primerCobro: string | null }>) {
  const precio = periodo === "YEARLY" ? plan.yearly : plan.monthly;
  const porPeriodo = periodo === "YEARLY" ? "por año" : "por mes";
  return <section className="owner-card owner-pago__resumen" aria-labelledby="pago-resumen">
    <h2 id="pago-resumen">Plan {nombreDelPlan(plan.code)} · {etiquetaDelPeriodo(periodo)}</h2>
    <dl className="owner-definition">
      <div><dt>Contratos activos</dt><dd>{limiteConExtras(plan, extras)}</dd></div>
      <div><dt>Plan base ({plan.includedContracts} contratos)</dt><dd>{formatearMonto(precio.baseAmount)} {porPeriodo}</dd></div>
      {extras > 0 && <div><dt>{extras} {extras === 1 ? "contrato extra" : "contratos extra"} a {formatearMonto(precio.extraContractAmount)}</dt><dd>{formatearMonto(extras * precio.extraContractAmount)} {porPeriodo}</dd></div>}
    </dl>
    {primerCobro === null
      ? <p className="owner-pago__total"><span>Total hoy</span><output>{formatearMonto(total)}</output></p>
      : <>
        <p className="owner-pago__total"><output>Hoy no se cobra nada</output></p>
        <dl className="owner-definition"><div><dt>Primer cobro</dt><dd>{formatearMonto(total)} el {formatearFecha(primerCobro)}</dd></div></dl>
      </>}
  </section>;
}

/**
 * El checkout simulado (ALQ-238), en `/dashboard/plan/pagar`. Elige período y contratos extra, muestra el total
 * que sale de `GET /plans` y confirma con un token, nunca con datos de tarjeta: los campos de la tarjeta son
 * sólo ilustrativos y no se leen. Aprobado vuelve a Configuración con el plan nuevo; rechazado muestra el error y deja el formulario como estaba.
 */
export default function PagarPlan() {
  const router = useRouter();
  const toast = useToast();
  const [carga, setCarga] = useState<Carga>({ fase: "cargando" });
  const [intento, setIntento] = useState(0);
  const [periodo, setPeriodo] = useState<PeriodoDeCobro | null>(null);
  const [extras, setExtras] = useState<number | null>(null);
  const [rechazar, setRechazar] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    Promise.all([SuscripcionApi.planes(), SuscripcionApi.obtener().catch(() => null)])
      .then(([planes, suscripcion]) => {
        if (!vigente) return;
        const plan = planes.find((candidato) => candidato.code === "OWNER" && candidato.available);
        if (!plan) return setCarga({ fase: "error" });
        setCarga({ fase: "lista", plan, otros: planes.filter((candidato) => candidato !== plan), suscripcion });
      })
      .catch(() => vigente && setCarga({ fase: "error" }));
    return () => { vigente = false; };
  }, [intento]);

  const volver = <Link href={RUTA_DEL_PLAN} className="owner-pago__volver"><Icon name="arrow" size={16} />Volver a Configuración</Link>;
  if (carga.fase === "cargando") return <div className="owner-workspace"><div className="owner-content">{volver}<Cargando>Cargando los planes…</Cargando></div></div>;
  if (carga.fase === "error") {
    return <div className="owner-workspace"><div className="owner-content">
      {volver}
      <header className="owner-page-head"><div><h1>Cambiar de plan</h1></div></header>
      <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">No pudimos cargar los planes.</span></p>
      <p><button type="button" className="owner-button owner-button--secondary owner-button--small" onClick={() => { setCarga({ fase: "cargando" }); setIntento((n) => n + 1); }}>Reintentar</button></p>
    </div></div>;
  }

  const { plan, otros, suscripcion } = carga;
  const actual = suscripcion?.plan === "OWNER" ? suscripcion : null;
  const periodoElegido = periodo ?? actual?.billingPeriod ?? "MONTHLY";
  const tope = maximoDeExtras(plan);
  const extrasElegidos = Math.min(extras ?? actual?.extraContracts ?? 0, tope);
  const total = totalDelPlan(plan, periodoElegido, extrasElegidos);
  const ahorro = plan.monthly.baseAmount * 12 - plan.yearly.baseAmount;
  const simulado = suscripcion?.simulatedBilling !== false;
  const sinCobroHoy = pagarEmpiezaLaPrueba(suscripcion);
  const primerCobro = sinCobroHoy && suscripcion ? fechaDelPrimerCobro(suscripcion) : null;
  const aviso = avisoDelCambio(suscripcion);
  const proximamente = otros.find((otro) => otro.code === "AGENCY" && !otro.available);

  async function confirmar() {
    setPagando(true);
    setError(null);
    try {
      const nueva = await SuscripcionApi.pagar({
        plan: "OWNER",
        billingPeriod: periodoElegido,
        extraContracts: extrasElegidos,
        // Lo único del medio de pago que viaja: un token. Lo escrito en los campos de la tarjeta no se lee.
        paymentMethodToken: rechazar ? "mock_decline" : "mock_ok",
      });
      avisarCambioDeSuscripcion(nueva);
      if (nueva.status === "TRIALING") {
        const cobro = nueva.nextCharge ?? (primerCobro ? { amount: total, date: primerCobro } : null);
        toast.exito(`Su prueba del plan ${nombreDelPlan(nueva.plan)} está activa, con hasta ${nueva.limit} contratos activos.${cobro ? ` El primer cobro, de ${formatearMonto(cobro.amount)}, es el ${formatearFecha(cobro.date)}.` : ""}`);
      } else {
        toast.exito(`Listo: ya tiene el plan ${nombreDelPlan(nueva.plan)}, con hasta ${nueva.limit} contratos activos.`);
      }
      router.push(RUTA_DEL_PLAN);
    } catch (err) {
      setError(esPagoRechazado(err)
        ? copyDeError(err)
        : copyDeError(err, { fallback: "No pudimos procesar el pago. No se cobró nada: inténtelo de nuevo." }));
      setPagando(false);
    }
  }

  return <div className="owner-workspace"><div className="owner-content">
    {volver}
    <header className="owner-page-head">
      <div><h1>Cambiar de plan</h1><p>Plan {nombreDelPlan(plan.code)}: {plan.includedContracts} contratos activos y hasta {maximoDeExtras(plan)} más si los necesita.</p></div>
    </header>
    {simulado && <p className="owner-plan__simulado owner-pago__simulado" role="note"><Icon name="alert" size={18} /><span>Pago de prueba: no se cobra nada.</span></p>}
    <div className="owner-pago">
      <div className="owner-pago__formulario">
        <section className="owner-card" aria-labelledby="pago-plan">
          <h2 id="pago-plan">Su plan</h2>
          <fieldset className="owner-fieldset owner-wizard-chips">
            <legend className="sr-only">Período de cobro</legend>
            {(["MONTHLY", "YEARLY"] as const).map((valor) => (
              <button key={valor} type="button" aria-pressed={periodoElegido === valor} onClick={() => setPeriodo(valor)} disabled={pagando}>{etiquetaDelPeriodo(valor)}</button>
            ))}
          </fieldset>
          {ahorro > 0 && <p className="owner-card__copy">El plan anual ahorra {formatearMonto(ahorro)} por año frente a pagar los 12 meses.</p>}
          <Counter label="Contratos extra" value={extrasElegidos} min={0} max={tope} onChange={setExtras} />
          <p className="owner-card__copy">Cada contrato extra suma {formatearMonto((periodoElegido === "YEARLY" ? plan.yearly : plan.monthly).extraContractAmount)} {periodoElegido === "YEARLY" ? "por año" : "por mes"}. Puede cambiarlo cuando quiera.</p>
          {proximamente && <p className="owner-card__copy">El plan {nombreDelPlan(proximamente.code)} todavía no está disponible.</p>}
        </section>
        <section className="owner-card" aria-labelledby="pago-tarjeta">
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
      </div>
      <aside className="owner-pago__lateral">
        <Resumen plan={plan} periodo={periodoElegido} extras={extrasElegidos} total={total} primerCobro={primerCobro} />
        {aviso && <p className="owner-card__copy owner-pago__aviso">{aviso}</p>}
        {error && <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">{error}</span></p>}
        <button type="button" className="owner-button owner-pago__confirmar" onClick={() => void confirmar()} disabled={pagando} aria-busy={pagando || undefined}>
          {pagando ? <><Spinner />Confirmando…</> : (sinCobroHoy ? (suscripcion?.status === "TRIALING" ? "Confirmar" : "Empezar la prueba") : "Confirmar y activar")}
        </button>
      </aside>
    </div>
  </div></div>;
}
