"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Cargando } from "@/components/ui/Spinner";
import { track } from "@/lib/analytics";
import { RUTA_DE_PAGO, RUTA_DEL_PLAN, SuscripcionApi, avisarCambioDeSuscripcion, nombreDelPlan, type Suscripcion } from "@/lib/suscripcion";

/** Mercado Pago confirma por su cuenta: se vuelve a leer cada tanto antes de rendirse. */
export const ESPERA_ENTRE_LECTURAS_MS = 2000;
export const LECTURAS_MAXIMAS = 6;

type Estado =
  | { fase: "leyendo" }
  | { fase: "activo"; suscripcion: Suscripcion }
  | { fase: "esperando" }
  | { fase: "no-autorizado" }
  | { fase: "error" };

function resolver(s: Suscripcion): Estado | null {
  if (s.status === "PENDING_PAYMENT") return null;
  if ((s.status === "ACTIVE" || s.status === "TRIALING") && s.plan !== "BASIC") return { fase: "activo", suscripcion: s };
  return { fase: "no-autorizado" };
}

/**
 * A donde vuelve el propietario de Mercado Pago (`/dashboard/plan/retorno`, ALQ-235). Lo que dice sale de
 * `GET /users/me/subscription`, nunca de la URL: cualquiera puede escribir `?status=approved`. Si el pago todavía
 * no se acreditó (`PENDING_PAYMENT`) lee de nuevo unas veces y después avisa que le llega un correo.
 */
export default function RetornoDePago() {
  const [estado, setEstado] = useState<Estado>({ fase: "leyendo" });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    async function leer(vez: number) {
      try {
        const suscripcion = await SuscripcionApi.obtener();
        if (!vigente) return;
        const listo = resolver(suscripcion);
        if (listo) {
          if (listo.fase === "activo") {
            avisarCambioDeSuscripcion(suscripcion);
            track("subscription_activated", { plan: suscripcion.plan, billing_period: suscripcion.billingPeriod });
          }
          return setEstado(listo);
        }
        if (vez >= LECTURAS_MAXIMAS) return setEstado({ fase: "esperando" });
        temporizador = setTimeout(() => void leer(vez + 1), ESPERA_ENTRE_LECTURAS_MS);
      } catch {
        if (vigente) setEstado({ fase: "error" });
      }
    }
    void leer(1);
    return () => { vigente = false; clearTimeout(temporizador); };
  }, [intento]);

  let contenido: React.ReactNode;
  switch (estado.fase) {
    case "leyendo":
      contenido = <Cargando>Confirmando su pago…</Cargando>;
      break;
    case "activo":
      contenido = <>
        <p className="owner-plan__nombre" role="status">Listo, su plan {nombreDelPlan(estado.suscripcion.plan)} está activo.</p>
        <p className="owner-card__copy">Ya puede cargar hasta {estado.suscripcion.limit === null ? "los contratos que necesite" : `${estado.suscripcion.limit} contratos activos`}.</p>
        <Link href={RUTA_DEL_PLAN} className="owner-button owner-button--small">Ir a Configuración › Plan</Link>
      </>;
      break;
    case "esperando":
      contenido = <>
        <p className="owner-card__copy" role="status">Mercado Pago todavía no confirmó el pago. Le avisamos por correo cuando se acredite.</p>
        <Link href={RUTA_DEL_PLAN} className="owner-button owner-button--small">Ir a Configuración › Plan</Link>
      </>;
      break;
    case "no-autorizado":
      contenido = <>
        <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">No se autorizó el pago, así que su plan no cambió.</span></p>
        <Link href={RUTA_DE_PAGO} className="owner-button owner-button--small">Volver a los planes</Link>
      </>;
      break;
    default:
      contenido = <>
        <p className="owner-wizard-alert" role="alert"><Icon name="alert" size={19} /><span className="owner-wizard-alert__texto">No pudimos leer su plan.</span></p>
        <button type="button" className="owner-button owner-button--secondary owner-button--small" onClick={() => { setEstado({ fase: "leyendo" }); setIntento((n) => n + 1); }}>Reintentar</button>
      </>;
  }

  return <div className="owner-workspace"><div className="owner-content">
    <header className="owner-page-head"><div><h1>Su pago</h1></div></header>
    <section className="owner-card owner-pago__retorno" aria-live="polite">{contenido}</section>
  </div></div>;
}
