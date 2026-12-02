import { Sparkles } from "lucide-react";
import type { AdminMetricsResponse } from "@/lib/backend-types";
import { ESTADOS_DE_LLAMADA, formatearMes, formatearNumero, formatearUsd } from "@/lib/admin-metricas";
import { Dato, Datos, SeccionAdmin, Subtitulo } from "./DatosAdmin";

export default function UsoDeIA({ metricas }: Readonly<{ metricas: AdminMetricsResponse }>) {
  const uso = metricas.ai?.usageInPeriod;
  const presupuesto = metricas.ai?.budget;
  return (
    <SeccionAdmin id="ia" title="Uso de IA" icon={<Sparkles aria-hidden="true" className="size-5" />}>
      <Datos>
        <Dato etiqueta="Llamadas" valor={formatearNumero(uso?.calls)} nota="En el período" />
        <Dato etiqueta="Costo" valor={formatearUsd(uso?.costUsd)} nota="En el período" />
        <Dato etiqueta="Promedio por llamada" valor={formatearUsd(uso?.avgCostPerCallUsd)} />
        <Dato etiqueta="Usuarios distintos" valor={formatearNumero(uso?.distinctUsers)} />
        {ESTADOS_DE_LLAMADA.map((e) => <Dato key={e.clave} etiqueta={e.etiqueta} valor={formatearNumero(uso?.callsByStatus?.[e.clave])} />)}
      </Datos>
      <Subtitulo>Presupuesto mensual</Subtitulo>
      <Datos>
        <Dato etiqueta="Mes" valor={formatearMes(presupuesto?.currentMonth)} />
        <Dato etiqueta="Tope" valor={formatearUsd(presupuesto?.monthlyBudgetUsd)} />
        <Dato etiqueta="Gastado" valor={formatearUsd(presupuesto?.spentUsd)} />
        <Dato etiqueta="Reservado" valor={formatearUsd(presupuesto?.reservedUsd)} />
        <Dato etiqueta="Remanente" valor={formatearUsd(presupuesto?.remainingUsd)} />
      </Datos>
    </SeccionAdmin>
  );
}
