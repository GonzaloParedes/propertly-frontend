"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { Cargando } from "@/components/ui/Spinner";
import { useMetricasAdmin } from "@/hooks/useMetricasAdmin";
import { RANGO_POR_DEFECTO, describirPeriodo, formatearInstante } from "@/lib/admin-metricas";
import type { AdminMetricsRange } from "@/lib/backend-types";
import ProductoYAdopcion from "./ProductoYAdopcion";
import ResumenEjecutivo from "./ResumenEjecutivo";
import SelectorDePeriodo from "./SelectorDePeriodo";
import SuscripcionesYRevenue from "./SuscripcionesYRevenue";
import UsoDeIA from "./UsoDeIA";
import UsuariosYActivacion from "./UsuariosYActivacion";

/** Tablero interno de founders (ALQ-250): sólo lectura, sin enlaces desde la app. */
export default function PanelAdmin() {
  const router = useRouter();
  const [rango, setRango] = useState<AdminMetricsRange>(RANGO_POR_DEFECTO);
  const { carga, reintentar } = useMetricasAdmin(rango);

  // Mismo criterio que el panel: sin sesión se va al login.
  useEffect(() => {
    if (carga.fase === "sin-sesion") router.replace("/login");
  }, [carga.fase, router]);

  return (
    <main className="mx-auto flex w-full max-w-[1100px] min-w-0 flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-3">
        <h1 className="font-heading text-[28px] font-bold">Métricas de Alquia</h1>
        {carga.fase !== "sin-acceso" && <SelectorDePeriodo valor={rango} onChange={setRango} />}
      </header>

      {(carga.fase === "cargando" || carga.fase === "sin-sesion") && <Cargando centered>Cargando las métricas…</Cargando>}

      {carga.fase === "sin-acceso" && (
        <ErrorAlert>No tenés acceso a esta sección.</ErrorAlert>
      )}

      {carga.fase === "error" && (
        <div className="flex flex-col items-start gap-3">
          <ErrorAlert>No pudimos cargar las métricas. Probá de nuevo en un rato.</ErrorAlert>
          <Button variant="secondary" onClick={reintentar}>Reintentar</Button>
        </div>
      )}

      {carga.fase === "lista" && (
        <>
          <p className="text-[15px] break-words" style={{ color: "var(--text-2)" }}>
            <strong>Período:</strong> {describirPeriodo(carga.metricas)}
            <br />
            <strong>Actualizado:</strong> {formatearInstante(carga.metricas.generatedAt)} (hora de Buenos Aires)
          </p>
          <ResumenEjecutivo metricas={carga.metricas} />
          <UsuariosYActivacion metricas={carga.metricas} />
          <ProductoYAdopcion metricas={carga.metricas} />
          <SuscripcionesYRevenue metricas={carga.metricas} />
          <UsoDeIA metricas={carga.metricas} />
        </>
      )}
    </main>
  );
}
