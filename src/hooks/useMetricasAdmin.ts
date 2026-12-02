"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, AuthExpiredError } from "@/lib/api";
import { AlquiaBackendClient } from "@/lib/backend-client";
import type { AdminMetricsRange, AdminMetricsResponse } from "@/lib/backend-types";

export type CargaDeMetricas =
  | { fase: "cargando" }
  | { fase: "lista"; metricas: AdminMetricsResponse }
  /** 401: la sesión no existe o venció. Quien lo usa redirige al login. */
  | { fase: "sin-sesion" }
  /** 403: el usuario no está en la allowlist de founders. */
  | { fase: "sin-acceso" }
  | { fase: "error" };

type Resultado = Exclude<CargaDeMetricas, { fase: "cargando" }>;

/**
 * Las métricas del rango pedido. Cada resultado se guarda con la clave (rango + intento) que lo
 * pidió y sólo vale para esa clave: al cambiar de rango o reintentar se vuelve a «cargando» y
 * nunca se muestra lo de un rango anterior, ni siquiera un instante antes de un 401/403.
 */
export function useMetricasAdmin(rango: AdminMetricsRange) {
  const [intento, setIntento] = useState(0);
  const [guardado, setGuardado] = useState<{ clave: string; resultado: Resultado } | null>(null);
  const clave = `${rango}:${intento}`;

  useEffect(() => {
    let vigente = true;
    const guardar = (resultado: Resultado) => vigente && setGuardado({ clave, resultado });
    AlquiaBackendClient.admin
      .getMetrics(rango)
      .then((metricas) => guardar({ fase: "lista", metricas }))
      .catch((err: unknown) => {
        if (err instanceof AuthExpiredError || (err instanceof ApiError && err.status === 401)) guardar({ fase: "sin-sesion" });
        else if (err instanceof ApiError && err.status === 403) guardar({ fase: "sin-acceso" });
        else guardar({ fase: "error" });
      });
    return () => { vigente = false; };
  }, [clave]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const carga: CargaDeMetricas = guardado?.clave === clave ? guardado.resultado : { fase: "cargando" };
  return { carga, reintentar };
}
