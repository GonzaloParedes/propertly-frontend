import type { Ref } from "react";
import { AYUDAS_JERGA } from "@/lib/ayudas-jerga";

type Clave = keyof typeof AYUDAS_JERGA;

/**
 * Línea de ayuda siempre visible para un término de jerga. Texto secundario
 * que hace wrap: se lee en 390 px sin hover. No es un tooltip.
 */
export function AyudaJerga({ termino, texto, id, ref }: Readonly<{
  termino?: Clave;
  texto?: string;
  id?: string;
  ref?: Ref<HTMLElement>;
}>) {
  const contenido = texto ?? (termino ? AYUDAS_JERGA[termino] : null);
  if (!contenido) return null;
  return <small className="owner-ayuda" id={id} ref={ref}>{contenido}</small>;
}
