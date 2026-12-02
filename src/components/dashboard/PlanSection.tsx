"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Cargando, Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { useSuscripcion } from "@/hooks/useSuscripcion";
import { copyDeError } from "@/lib/error-codes";
import { formatearDiaMes, formatearFecha, formatearMonto } from "@/lib/formato";
import {
  RUTA_DE_PAGO,
  SuscripcionApi,
  avisarCambioDeSuscripcion,
  requiereNuevoCheckout,
  diasDePruebaRestantes,
  etiquetaDelPeriodo,
  fechaDeInstante,
  finDeLaGracia,
  nombreDelPlan,
  porcentajeDeUso,
  textoDeDiasRestantes,
  type Cobro,
  type Suscripcion,
} from "@/lib/suscripcion";

type Accion = "cancelar" | "reanudar" | "mantener";

function Pastilla({ tono, icono, children }: Readonly<{ tono: "ok" | "warn" | "info" | "bad"; icono: IconName; children: React.ReactNode }>) {
  return <span className={`owner-status owner-status--${tono}`}><Icon name={icono} size={16} />{children}</span>;
}

function EstadoDelPlan({ suscripcion }: Readonly<{ suscripcion: Suscripcion }>) {
  if (suscripcion.status === "PENDING_PAYMENT") return <Pastilla tono="info" icono="clock">Esperando el pago</Pastilla>;
  if (suscripcion.status === "PAST_DUE") return <Pastilla tono="warn" icono="alert">Pago pendiente</Pastilla>;
  if (suscripcion.cancelAtPeriodEnd && suscripcion.currentPeriodEnd) {
    return <Pastilla tono="warn" icono="clock">Termina el {formatearFecha(suscripcion.currentPeriodEnd)}</Pastilla>;
  }
  if (suscripcion.status === "TRIALING") return <Pastilla tono="info" icono="clock">En prueba</Pastilla>;
  return <Pastilla tono="ok" icono="check">Activo</Pastilla>;
}

function textoDelEstado(suscripcion: Suscripcion): string | null {
  if (suscripcion.status === "PENDING_PAYMENT") return "Esperando la confirmación de Mercado Pago. Su plan nuevo se activa apenas se acredite el pago; mientras tanto sigue con el plan de hoy.";
  const dias = diasDePruebaRestantes(suscripcion);
  if (dias !== null) {
    const base = `Período de prueba: ${textoDeDiasRestantes(dias)}.`;
    return suscripcion.paymentMethodOnFile ? base : `${base} Sin una forma de pago cargada, el plan vuelve a Basic cuando termine la prueba.`;
  }
  if (suscripcion.status === "PAST_DUE") {
    const hasta = finDeLaGracia(suscripcion);
    return `No pudimos cobrar la renovación.${hasta ? ` Si no se regulariza antes del ${formatearFecha(hasta)}, vuelve al plan Basic.` : ""}`;
  }
  if (suscripcion.scheduledPlan && suscripcion.currentPeriodEnd && !suscripcion.cancelAtPeriodEnd) {
    return `Pasa a ${nombreDelPlan(suscripcion.scheduledPlan)} el ${formatearDiaMes(suscripcion.currentPeriodEnd)}. Hasta entonces sigue con el plan ${nombreDelPlan(suscripcion.plan)}.`;
  }
  if (suscripcion.cancelAtPeriodEnd && suscripcion.currentPeriodEnd) {
    return `Su plan sigue activo hasta el ${formatearFecha(suscripcion.currentPeriodEnd)} y no se renueva.`;
  }
  return null;
}

function UsoDeContratos({ suscripcion }: Readonly<{ suscripcion: Suscripcion }>) {
  const { activeContracts, limit, billableExtraContracts } = suscripcion;
  if (limit === null) {
    // Ultra no tiene tope: no hay barra contra un límite, sólo cuántos tiene y cuántos se cobran de más.
    const incluidos = activeContracts - billableExtraContracts;
    return <div className="owner-plan__uso">
      <p className="owner-plan__uso-texto"><b>{activeContracts} contratos activos (sin tope)</b></p>
      <p className="owner-card__copy">
        {billableExtraContracts > 0
          ? `${billableExtraContracts} ${billableExtraContracts === 1 ? "contrato de más" : "contratos de más"} sobre los ${incluidos} incluidos: se suman al cobro de cada período.`
          : "Los contratos activos por encima de los incluidos se suman al cobro de cada período."}
      </p>
    </div>;
  }
  const porcentaje = porcentajeDeUso(activeContracts, limit);
  return <div className="owner-plan__uso">
    <div className="owner-plan__barra" role="progressbar" aria-label="Contratos activos" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(activeContracts, limit)}>
      <span style={{ width: `${porcentaje}%` }} />
    </div>
    <p className="owner-plan__uso-texto"><b>{activeContracts} de {limit} contratos activos</b><span aria-hidden="true">{porcentaje}%</span></p>
    {activeContracts > limit && <p className="owner-card__copy">Tiene más contratos activos que los que admite su plan. Siguen funcionando, pero no puede cargar otro hasta tener menos de {limit}.</p>}
  </div>;
}

function Detalle({ suscripcion }: Readonly<{ suscripcion: Suscripcion }>) {
  if (suscripcion.plan === "BASIC") return null;
  const { billingPeriod, billableExtraContracts, nextCharge } = suscripcion;
  let proximo = "Ninguno";
  if (nextCharge) proximo = `${formatearMonto(nextCharge.amount)} · ${formatearFecha(nextCharge.date)}`;
  else if (suscripcion.status === "TRIALING") proximo = "Ninguno: falta cargar la forma de pago";
  else if (suscripcion.cancelAtPeriodEnd) proximo = "Ninguno: el plan no se renueva";
  return <dl className="owner-definition">
    {billingPeriod && <div><dt>Facturación</dt><dd>{etiquetaDelPeriodo(billingPeriod)}</dd></div>}
    {billableExtraContracts > 0 && <div><dt>Contratos de más</dt><dd>{billableExtraContracts}</dd></div>}
    {suscripcion.status === "TRIALING" && nextCharge
      ? <div><dt>Primer cobro</dt><dd>{formatearMonto(nextCharge.amount)} el {formatearFecha(nextCharge.date)}</dd></div>
      : <div><dt>Próximo cobro</dt><dd>{proximo}</dd></div>}
  </dl>;
}

function ListaDeCobros({ cobros }: Readonly<{ cobros: Cobro[] | "error" | null }>) {
  let contenido: React.ReactNode;
  if (cobros === null) contenido = <Cargando>Cargando los cobros…</Cargando>;
  else if (cobros === "error") contenido = <p className="owner-card__copy">No pudimos cargar los cobros. Vuelva a intentarlo más tarde.</p>;
  else if (cobros.length === 0) contenido = <p className="owner-card__copy">Todavía no hay cobros.</p>;
  else {
    contenido = <ul className="owner-plan__cobros">
      {cobros.map((cobro) => <li key={cobro.id}>
        <span><b>{formatearMonto(cobro.amount)}</b><small>{formatearFecha(fechaDeInstante(cobro.createdAt))} · período del {formatearFecha(cobro.periodStart)} al {formatearFecha(cobro.periodEnd)}</small></span>
        {cobro.simulated && <span className="owner-plan__simulado-tag">Simulado</span>}
        {cobro.status === "APPROVED"
          ? <Pastilla tono="ok" icono="check">Aprobado</Pastilla>
          : <Pastilla tono="bad" icono="alert">Rechazado</Pastilla>}
      </li>)}
    </ul>;
  }
  return <div className="owner-plan__cobros-bloque"><h3>Cobros</h3>{contenido}</div>;
}

function ConfirmarCancelacion({ suscripcion, ocupado, error, onConfirmar, onVolver }: Readonly<{
  suscripcion: Suscripcion;
  ocupado: boolean;
  error: string | null;
  onConfirmar: () => void;
  onVolver: () => void;
}>) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  const enPrueba = suscripcion.status === "TRIALING";
  const hasta = suscripcion.currentPeriodEnd ? formatearFecha(suscripcion.currentPeriodEnd) : null;
  const consecuencia = "Sus contratos se conservan, pero no podrá cargar otro si ya supera el máximo de ese plan.";
  let texto: string;
  if (enPrueba) texto = `La prueba termina ahora y vuelve al plan Basic. ${consecuencia}`;
  else if (hasta) texto = `Su plan sigue activo hasta el ${hasta} y no se le vuelve a cobrar. Después pasa al plan Basic. ${consecuencia}`;
  else texto = `Su plan sigue activo hasta que termine el período pagado y no se le vuelve a cobrar. Después pasa al plan Basic. ${consecuencia}`;
  return <div ref={panel} tabIndex={-1} role="group" aria-labelledby="plan-cancelar-titulo" className="owner-plan__confirmar">
    <b id="plan-cancelar-titulo">{enPrueba ? "¿Cancelar la prueba?" : `¿Cancelar el plan ${nombreDelPlan(suscripcion.plan)}?`}</b>
    <p>{texto}</p>
    {error && <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">{error}</span></p>}
    <div className="owner-plan__acciones">
      <button type="button" className="owner-button owner-button--danger owner-button--small" onClick={onConfirmar} disabled={ocupado} aria-busy={ocupado || undefined}>
        {ocupado && <Spinner />}{enPrueba ? "Sí, cancelar la prueba" : "Sí, cancelar plan"}
      </button>
      <button type="button" className="owner-button owner-button--quiet owner-button--small" onClick={onVolver} disabled={ocupado}>No, mantener</button>
    </div>
  </div>;
}

/**
 * La sección «Plan» de Configuración (ALQ-237): qué plan tiene, cuánto usa, lo que se le va a cobrar y
 * lo que puede hacer (ver planes, cancelar, reanudar). El ancla `#plan` es a donde apunta el cartel del panel.
 */
export default function PlanSection() {
  const toast = useToast();
  const router = useRouter();
  const { carga, recargar } = useSuscripcion();
  const [cobros, setCobros] = useState<Cobro[] | "error" | null>(null);
  const [ocupado, setOcupado] = useState<Accion | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [errorAlCancelar, setErrorAlCancelar] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    SuscripcionApi.cobros()
      .then((lista) => vigente && setCobros(lista))
      .catch(() => vigente && setCobros("error"));
    return () => { vigente = false; };
  }, []);

  async function ejecutar(accion: Accion, llamar: () => Promise<Suscripcion>, mensaje: (nueva: Suscripcion) => string): Promise<boolean> {
    setOcupado(accion);
    try {
      const nueva = await llamar();
      avisarCambioDeSuscripcion(nueva);
      toast.exito(mensaje(nueva));
      return true;
    } catch (err) {
      const copia = copyDeError(err, { fallback: "No pudimos completar la acción. Inténtelo de nuevo." });
      if (requiereNuevoCheckout(err)) {
        toast.aviso(copia);
        router.push(RUTA_DE_PAGO);
      } else if (accion === "cancelar") setErrorAlCancelar(copia);
      else toast.error(copia);
      return false;
    } finally {
      setOcupado(null);
    }
  }

  const reanudar = () => void ejecutar("reanudar", SuscripcionApi.reanudar,
    (nueva) => nueva.nextCharge ? `Retomamos su plan. Se renueva el ${formatearFecha(nueva.nextCharge.date)}.` : "Retomamos su plan.");
  const mantener = () => void ejecutar("mantener", SuscripcionApi.reanudar, (nueva) => `Sigue con su plan ${nombreDelPlan(nueva.plan)}.`);
  async function cancelar() {
    setErrorAlCancelar(null);
    const hecho = await ejecutar("cancelar", SuscripcionApi.cancelar, (nueva) =>
      nueva.plan === "BASIC" || !nueva.currentPeriodEnd
        ? "Cancelamos la prueba. Volvió al plan Basic."
        : `Cancelamos la renovación. Su plan sigue activo hasta el ${formatearFecha(nueva.currentPeriodEnd)}.`);
    if (hecho) setConfirmando(false);
  }

  let contenido: React.ReactNode;
  if (carga.fase === "cargando") contenido = <Cargando>Cargando su plan…</Cargando>;
  else if (carga.fase === "error") {
    contenido = <>
      <p className="owner-card__copy" role="alert">No pudimos cargar su plan.</p>
      <button type="button" className="owner-button owner-button--secondary owner-button--small" onClick={recargar}>Reintentar</button>
    </>;
  } else {
    const s = carga.suscripcion;
    const estado = textoDelEstado(s);
    const pendiente = s.status === "PENDING_PAYMENT";
    const pagado = s.plan !== "BASIC" && !pendiente;
    const sinFormaDePago = s.status === "TRIALING" && !s.paymentMethodOnFile;
    contenido = <>
      <div className="owner-plan__cabeza">
        <strong className="owner-plan__nombre">Plan {nombreDelPlan(s.plan)}</strong>
        <EstadoDelPlan suscripcion={s} />
      </div>
      {estado && <p className="owner-card__copy">{estado}</p>}
      <UsoDeContratos suscripcion={s} />
      <Detalle suscripcion={s} />
      {s.simulatedBilling && (pagado || s.status === "TRIALING" || s.paymentMethodOnFile) && <p className="owner-plan__simulado" role="note"><Icon name="alert" size={18} /><span>Facturación de prueba: los cobros de este plan son simulados y no se mueve dinero.</span></p>}
      {confirmando
        ? <ConfirmarCancelacion suscripcion={s} ocupado={ocupado === "cancelar"} error={errorAlCancelar} onConfirmar={() => void cancelar()} onVolver={() => { setConfirmando(false); setErrorAlCancelar(null); }} />
        : <div className="owner-plan__acciones">
          <Link href={sinFormaDePago ? `${RUTA_DE_PAGO}?plan=${s.plan}&periodo=${s.billingPeriod ?? "MONTHLY"}` : RUTA_DE_PAGO} className="owner-button owner-button--small">{(() => { if (pendiente) return "Volver a intentar"; return sinFormaDePago ? "Cargar forma de pago" : "Ver planes"; })()}</Link>
          {pagado && !s.cancelAtPeriodEnd && s.scheduledPlan && (
            <button type="button" className="owner-button owner-button--secondary owner-button--small" onClick={mantener} disabled={ocupado !== null} aria-busy={ocupado === "mantener" || undefined}>
              {ocupado === "mantener" && <Spinner />}Mantener {nombreDelPlan(s.plan)}
            </button>
          )}
          {pagado && s.cancelAtPeriodEnd && (
            <button type="button" className="owner-button owner-button--small" onClick={reanudar} disabled={ocupado !== null} aria-busy={ocupado === "reanudar" || undefined}>
              {ocupado === "reanudar" && <Spinner />}Reanudar
            </button>
          )}
          {pagado && !s.cancelAtPeriodEnd && (
            <button type="button" className="owner-button owner-button--danger owner-button--small" onClick={() => setConfirmando(true)} disabled={ocupado !== null}>Cancelar plan</button>
          )}
        </div>}
    </>;
  }

  return <section id="plan" className="owner-card owner-card--plan" aria-labelledby="plan-titulo">
    <h2 id="plan-titulo">Plan</h2>
    {contenido}
    {carga.fase === "lista" && <ListaDeCobros cobros={cobros} />}
  </section>;
}
