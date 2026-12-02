"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Dialog from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError } from "@/lib/api";
import { copyDeError, ERROR } from "@/lib/error-codes";
import { track } from "@/lib/analytics";
import {
  DIAS_DE_PRUEBA,
  RUTA_DE_PAGO,
  SuscripcionApi,
  avisarCambioDeSuscripcion,
  nombreDelPlan,
  porcentajeDeUso,
  type CodigoDePlan,
  type Suscripcion,
} from "@/lib/suscripcion";

/** Lo que el cartel necesita saber: dónde está el propietario y qué se le puede ofrecer. */
export interface DatosDelLimite {
  plan: CodigoDePlan;
  limite: number;
  activos: number;
  trialAvailable: boolean;
}

export function datosDelLimiteDe(suscripcion: Suscripcion): DatosDelLimite {
  return { plan: suscripcion.plan, limite: suscripcion.limit ?? 0, activos: suscripcion.activeContracts, trialAvailable: suscripcion.trialAvailable };
}

const ENFOCABLES = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

function descripcion({ plan, limite, trialAvailable }: DatosDelLimite): string {
  const incluye = `El plan ${nombreDelPlan(plan)} incluye ${limite} ${limite === 1 ? "contrato activo" : "contratos activos"}.`;
  if (trialAvailable) return `${incluye} Para cargar otro contrato, pruebe Pro o Ultra ${DIAS_DE_PRUEBA} días sin cargo.`;
  if (plan === "PRO") return `${incluye} Para cargar otro contrato, pase a Ultra: incluye 20 y no tiene tope.`;
  return `${incluye} Para cargar otro contrato, elija un plan con más lugar.`;
}

/**
 * El cartel de límite (ALQ-238): aparece en lugar del asistente cuando el plan ya no admite otro contrato
 * activo, o encima del asistente cuando el backend lo rechaza al final. Ofrece la prueba gratis si la hay
 * y siempre el camino a los planes. Es modal: toma el foco al abrirse, lo deja adentro con Tab, se cierra con Escape
 * y devuelve el foco a lo que lo abrió.
 */
export default function LimiteDeContratos({ datos, onPruebaIniciada, onClose }: Readonly<{
  datos: DatosDelLimite;
  /** La prueba empezó: el panel sigue con lo que el propietario quería hacer. */
  onPruebaIniciada: (suscripcion: Suscripcion) => void;
  onClose: () => void;
}>) {
  const panel = useRef<HTMLDivElement>(null);
  const [iniciando, setIniciando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pruebaDisponible, setPruebaDisponible] = useState(datos.trialAvailable);
  const alCerrar = useRef(onClose);
  useEffect(() => { alCerrar.current = onClose; });

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const contenedor = panel.current;
    contenedor?.querySelector<HTMLElement>("[data-principal]")?.focus();
    function alTeclear(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        alCerrar.current();
        return;
      }
      if (event.key !== "Tab" || !contenedor) return;
      const items = Array.from(contenedor.closest("dialog")?.querySelectorAll<HTMLElement>(ENFOCABLES) ?? []);
      if (items.length === 0) return;
      const primero = items[0];
      const ultimo = items[items.length - 1];
      if (event.shiftKey && document.activeElement === primero) {
        event.preventDefault();
        ultimo.focus();
      } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primero.focus();
      }
    }
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      if (anterior?.isConnected) anterior.focus();
    };
  }, []);

  async function probar() {
    setIniciando(true);
    setError(null);
    try {
      const nueva = await SuscripcionApi.iniciarPrueba("PRO");
      avisarCambioDeSuscripcion(nueva);
      track("subscription_started", { plan: "PRO", trial: true });
      onPruebaIniciada(nueva);
    } catch (err) {
      if (err instanceof ApiError && err.type === ERROR.TRIAL_NOT_AVAILABLE) setPruebaDisponible(false);
      setError(copyDeError(err, { fallback: "No pudimos empezar la prueba. Inténtelo de nuevo." }));
      setIniciando(false);
    }
  }

  const porcentaje = porcentajeDeUso(datos.activos, datos.limite);
  const verPlanes = <Link href={RUTA_DE_PAGO} data-principal={pruebaDisponible ? undefined : ""} className={`owner-button ${pruebaDisponible ? "owner-button--secondary" : ""}`}>Ver planes</Link>;
  return <Dialog title="Llegó al límite de su plan" onClose={iniciando ? undefined : onClose}>
    <div ref={panel} className="owner-dialog__body owner-limite">
      <span className="owner-limite__icono"><Icon name="building" size={22} /></span>
      <p>{descripcion({ ...datos, trialAvailable: pruebaDisponible })}</p>
      <div className="owner-plan__uso">
        <div className="owner-plan__barra" role="progressbar" aria-label="Contratos activos" aria-valuemin={0} aria-valuemax={datos.limite} aria-valuenow={Math.min(datos.activos, datos.limite)}>
          <span style={{ width: `${porcentaje}%` }} />
        </div>
        <p className="owner-plan__uso-texto"><b>{datos.activos} de {datos.limite}</b><span>Plan {nombreDelPlan(datos.plan)}</span></p>
      </div>
      {error && <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">{error}</span></p>}
      <div className="owner-limite__acciones">
        {pruebaDisponible && (
          <button type="button" data-principal="" className="owner-button" onClick={() => void probar()} disabled={iniciando} aria-busy={iniciando || undefined}>
            {iniciando && <Spinner />}Probar Pro {DIAS_DE_PRUEBA} días gratis
          </button>
        )}
        {verPlanes}
      </div>
    </div>
  </Dialog>;
}
