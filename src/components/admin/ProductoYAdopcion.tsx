import { Boxes } from "lucide-react";
import type { AdminMetricsResponse } from "@/lib/backend-types";
import { formatearNumero } from "@/lib/admin-metricas";
import { Dato, Datos, SeccionAdmin, Subtitulo } from "./DatosAdmin";

export default function ProductoYAdopcion({ metricas }: Readonly<{ metricas: AdminMetricsResponse }>) {
  const { activation, adoption } = metricas;
  const abl = adoption?.abl;
  const ia = adoption?.aiImports;
  const portal = adoption?.tenantPortal;
  return (
    <SeccionAdmin id="producto" title="Producto y adopción" icon={<Boxes aria-hidden="true" className="size-5" />}>
      <Datos>
        <Dato etiqueta="Propiedades totales" valor={formatearNumero(activation?.properties?.total)} />
        <Dato etiqueta="Propiedades nuevas" valor={formatearNumero(activation?.properties?.newInPeriod)} nota="En el período" />
        <Dato etiqueta="Contratos totales" valor={formatearNumero(activation?.contracts?.total)} />
        <Dato etiqueta="Contratos activos" valor={formatearNumero(activation?.contracts?.active)} />
        <Dato etiqueta="Contratos nuevos" valor={formatearNumero(activation?.contracts?.newInPeriod)} nota="En el período" />
        <Dato etiqueta="Facturas" valor={formatearNumero(activation?.invoicesInPeriod)} nota="En el período" />
        <Dato etiqueta="Pagos" valor={formatearNumero(activation?.paymentsInPeriod)} nota="En el período" />
      </Datos>
      <Subtitulo>ABL</Subtitulo>
      <Datos>
        <Dato etiqueta="Propiedades con períodos" valor={formatearNumero(abl?.propertiesWithPeriods)} />
        <Dato etiqueta="Usuarios con períodos" valor={formatearNumero(abl?.usersWithPeriods)} />
        <Dato etiqueta="Períodos actualizados" valor={formatearNumero(abl?.periodsUpdatedInPeriod)} nota="En el período" />
      </Datos>
      <Subtitulo>Lectura de contratos con IA</Subtitulo>
      <Datos>
        <Dato etiqueta="Lecturas iniciadas" valor={formatearNumero(ia?.importsInPeriod)} nota="En el período" />
        <Dato etiqueta="Usuarios que las usaron" valor={formatearNumero(ia?.usersInPeriod)} />
        <Dato etiqueta="Lecturas completadas" valor={formatearNumero(ia?.completedInPeriod)} />
      </Datos>
      <Subtitulo>Portal de inquilinos y avisos</Subtitulo>
      <Datos>
        <Dato etiqueta="Contratos con avisos activados" valor={formatearNumero(portal?.contractsWithNotificationsEnabled)} />
        <Dato etiqueta="Contratos con enlace enviado" valor={formatearNumero(portal?.contractsWithAccessLinkSent)} />
        <Dato etiqueta="Enlaces enviados" valor={formatearNumero(portal?.accessLinksSentInPeriod)} nota="En el período" />
        <Dato etiqueta="Avisos enviados" valor={formatearNumero(portal?.notificationsSentInPeriod)} nota="En el período" />
      </Datos>
    </SeccionAdmin>
  );
}
