"use client";

import { useCallback, useEffect, useState } from "react";
import { SUSCRIPCION_CAMBIO, SuscripcionApi, type Suscripcion } from "@/lib/suscripcion";

export type CargaDeSuscripcion =
  | { fase: "cargando" }
  | { fase: "error" }
  | { fase: "lista"; suscripcion: Suscripcion };

/**
 * La suscripción del propietario, leída al montar y mantenida al día: cuando otra pantalla la cambia
 * (la sección Plan, el checkout, el cartel de límite) avisa con `avisarCambioDeSuscripcion` y todos los
 * que la usan se actualizan sin volver a pedirla.
 */
export function useSuscripcion(activo = true) {
  const [carga, setCarga] = useState<CargaDeSuscripcion>({ fase: "cargando" });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!activo) return;
    let vigente = true;
    SuscripcionApi.obtener()
      .then((suscripcion) => vigente && setCarga({ fase: "lista", suscripcion }))
      .catch(() => vigente && setCarga({ fase: "error" }));
    return () => { vigente = false; };
  }, [activo, intento]);

  useEffect(() => {
    const alCambiar = (evento: Event) => {
      setCarga({ fase: "lista", suscripcion: (evento as CustomEvent<Suscripcion>).detail });
    };
    window.addEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    return () => window.removeEventListener(SUSCRIPCION_CAMBIO, alCambiar);
  }, []);

  const recargar = useCallback(() => {
    setCarga({ fase: "cargando" });
    setIntento((n) => n + 1);
  }, []);

  return { carga, recargar };
}
