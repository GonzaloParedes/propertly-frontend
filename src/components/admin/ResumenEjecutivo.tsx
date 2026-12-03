import { LayoutDashboard } from "lucide-react";
import type { AdminMetricsResponse } from "@/lib/backend-types";
import { formatearArs, formatearDinero, formatearNumero, suscripcionesProUltra } from "@/lib/admin-metricas";
import { Dato, Datos, SeccionAdmin } from "./DatosAdmin";

export default function ResumenEjecutivo({ metricas }: Readonly<{ metricas: AdminMetricsResponse }>) {
  const { users, subscriptions } = metricas;
  const cobros = subscriptions?.realChargesInPeriod;
  return (
    <SeccionAdmin id="resumen" title="Resumen ejecutivo" description="Lo esencial del período." icon={<LayoutDashboard aria-hidden="true" className="size-5" />}>
      <Datos>
        <Dato etiqueta="Usuarios totales" valor={formatearNumero(users?.total)} />
        <Dato etiqueta="Usuarios activos" valor={formatearNumero(users?.activeInPeriod)} nota="Con ingreso en el período" />
        <Dato etiqueta="Suscripciones Pro + Ultra" valor={formatearNumero(suscripcionesProUltra(subscriptions?.byPlan))} nota="Incluye en prueba, en mora y pago pendiente" />
        <Dato etiqueta="MRR estimado" valor={formatearDinero(subscriptions?.estimatedMrr?.amount, subscriptions?.estimatedMrr?.currency)} />
        <Dato etiqueta="Cobros reales" valor={formatearArs(cobros?.amount)} nota={`${formatearNumero(cobros?.count)} cobros en el período`} />
      </Datos>
    </SeccionAdmin>
  );
}
