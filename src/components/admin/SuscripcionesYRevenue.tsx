import { CreditCard } from "lucide-react";
import type { AdminMetricsResponse } from "@/lib/backend-types";
import {
  ESTADOS_DE_SUSCRIPCION, PLANES, formatearDinero, formatearNumero, formatearTasa,
} from "@/lib/admin-metricas";
import { Dato, Datos, SeccionAdmin, Subtitulo } from "./DatosAdmin";

export default function SuscripcionesYRevenue({ metricas }: Readonly<{ metricas: AdminMetricsResponse }>) {
  const subs = metricas.subscriptions;
  const cobros = subs?.realChargesInPeriod;
  const trial = subs?.trialConversion;
  return (
    <SeccionAdmin id="suscripciones" title="Suscripciones y revenue" icon={<CreditCard aria-hidden="true" className="size-5" />}>
      <Subtitulo>Por plan</Subtitulo>
      <Datos>
        {PLANES.map((p) => <Dato key={p.clave} etiqueta={p.etiqueta} valor={formatearNumero(subs?.byPlan?.[p.clave])} />)}
      </Datos>
      <Subtitulo>Por estado</Subtitulo>
      <Datos>
        {ESTADOS_DE_SUSCRIPCION.map((e) => <Dato key={e.clave} etiqueta={e.etiqueta} valor={formatearNumero(subs?.byStatus?.[e.clave])} />)}
      </Datos>
      <Subtitulo>Ingresos</Subtitulo>
      <Datos>
        <Dato etiqueta="MRR estimado" valor={formatearDinero(subs?.estimatedMrr?.amount, subs?.estimatedMrr?.currency)} />
        <Dato etiqueta="Cobros reales" valor={formatearDinero(cobros?.amount, cobros?.currency)} nota={`${formatearNumero(cobros?.count)} cobros en el período`} />
        <Dato etiqueta="Cobros rechazados" valor={formatearNumero(cobros?.declinedCount)} nota="En el período" />
      </Datos>
      <Subtitulo>Conversión de prueba a pago</Subtitulo>
      <p className="text-[15px]" style={{ color: "var(--text-2)" }}>Es histórica: no cambia con el período elegido.</p>
      <Datos>
        <Dato etiqueta="Pruebas iniciadas" valor={formatearNumero(trial?.started)} />
        <Dato etiqueta="Convertidas a pago" valor={formatearNumero(trial?.converted)} />
        <Dato etiqueta="En prueba hoy" valor={formatearNumero(trial?.trialing)} />
        <Dato etiqueta="Tasa de conversión" valor={formatearTasa(trial?.rate)} />
      </Datos>
      <Subtitulo>Riesgo</Subtitulo>
      <Datos>
        <Dato etiqueta="Cancelan al fin del período" valor={formatearNumero(subs?.cancelAtPeriodEnd)} />
        <Dato etiqueta="En mora" valor={formatearNumero(subs?.pastDue)} />
      </Datos>
    </SeccionAdmin>
  );
}
