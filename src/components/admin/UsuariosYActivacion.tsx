import { Users } from "lucide-react";
import type { AdminMetricsResponse } from "@/lib/backend-types";
import { formatearNumero, formatearPromedio } from "@/lib/admin-metricas";
import { Dato, Datos, SeccionAdmin, Subtitulo } from "./DatosAdmin";
import GraficoUsuariosActivos from "./GraficoUsuariosActivos";

export default function UsuariosYActivacion({ metricas }: Readonly<{ metricas: AdminMetricsResponse }>) {
  const { users, activation } = metricas;
  return (
    <SeccionAdmin id="usuarios" title="Usuarios y activación" icon={<Users aria-hidden="true" className="size-5" />}>
      <Datos>
        <Dato etiqueta="Usuarios totales" valor={formatearNumero(users?.total)} />
        <Dato etiqueta="Nuevos en el período" valor={formatearNumero(users?.newInPeriod)} />
        <Dato etiqueta="Con correo verificado" valor={formatearNumero(users?.emailVerified)} />
        <Dato etiqueta="Particulares" valor={formatearNumero(users?.individuals)} />
        <Dato etiqueta="Inmobiliarias" valor={formatearNumero(users?.realEstateAgencies)} />
        <Dato etiqueta="Activos en el período" valor={formatearNumero(users?.activeInPeriod)} nota="Con último ingreso en el período" />
        <Dato etiqueta="Activos de negocio" valor={formatearNumero(users?.businessActiveInPeriod)} />
        <Dato etiqueta="Con al menos 1 propiedad" valor={formatearNumero(activation?.usersWithProperty)} />
        <Dato etiqueta="Con al menos 1 contrato activo" valor={formatearNumero(activation?.usersWithActiveContract)} />
        <Dato etiqueta="Propiedades por usuario activo" valor={formatearPromedio(activation?.avgPropertiesPerActiveUser)} nota="Promedio" />
        <Dato etiqueta="Contratos por usuario activo" valor={formatearPromedio(activation?.avgContractsPerActiveUser)} nota="Promedio" />
      </Datos>
      <Subtitulo>Usuarios activos por día</Subtitulo>
      <GraficoUsuariosActivos datos={users?.dailyActiveUsers ?? []} />
    </SeccionAdmin>
  );
}
