"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useSuscripcion } from "@/hooks/useSuscripcion";
import { formatearFecha } from "@/lib/formato";
import { RUTA_DEL_PLAN, avisoDePlan, textoDeDiasRestantes, type AvisoDePlan } from "@/lib/suscripcion";

function mensajeDelAviso(aviso: AvisoDePlan): { titulo: string; detalle: string } {
  if (aviso.tipo === "pendiente") {
    return { titulo: "Esperando la confirmación de Mercado Pago", detalle: "Su plan nuevo se activa apenas se acredite el pago. Mientras tanto sigue con el plan de hoy." };
  }
  if (aviso.tipo === "mora") {
    return {
      titulo: "No pudimos cobrar su plan",
      detalle: aviso.hasta
        ? `Regularice el pago antes del ${formatearFecha(aviso.hasta)} para no volver al plan Basic.`
        : "Regularice el pago para no volver al plan Basic.",
    };
  }
  return {
    titulo: aviso.dias <= 0 ? "Su prueba termina hoy" : `A su prueba gratis le ${textoDeDiasRestantes(aviso.dias)}`,
    detalle: aviso.sinFormaDePago
      ? "Cargue una forma de pago para seguir con su plan; si no, vuelve al plan Basic cuando termine la prueba."
      : "Se le cobra al terminar la prueba y sigue con sus contratos activos sin interrupciones.",
  };
}

/**
 * El cartel del panel (ALQ-237): aparece en todas las pantallas cuando la prueba termina en 7 días o menos,
 * o cuando el último pago no se pudo cobrar, y lleva a la sección Plan. Si la suscripción no se puede leer, no se muestra:
 * un cartel no vale un error en cada pantalla.
 */
export default function BannerDePlan() {
  const { carga } = useSuscripcion();
  if (carga.fase !== "lista") return null;
  const aviso = avisoDePlan(carga.suscripcion);
  if (!aviso) return null;
  const { titulo, detalle } = mensajeDelAviso(aviso);
  return <div className="owner-plan-banner">
    <div className="owner-plan-banner__interior">
      <aside className="owner-notice owner-notice--warn" aria-label="Aviso sobre su plan">
        <span className="owner-notice__icon"><Icon name="alert" /></span>
        <div><strong>{titulo}</strong><p>{detalle}</p></div>
        <Link href={RUTA_DEL_PLAN} className="owner-button owner-button--secondary owner-button--small owner-notice__action">{aviso.tipo === "prueba" && aviso.sinFormaDePago ? "Cargar forma de pago" : "Ver mi plan"}</Link>
      </aside>
    </div>
  </div>;
}
