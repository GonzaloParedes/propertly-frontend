import { AYUDAS_JERGA } from "@/lib/ayudas-jerga";

type Clave = keyof typeof AYUDAS_JERGA;

/**
 * Línea de ayuda siempre visible para un término de jerga. Texto secundario
 * que hace wrap: se lee en 390 px sin hover. No es un tooltip.
 */
export function AyudaJerga({ termino, texto, id }: Readonly<{ termino?: Clave; texto?: string; id?: string }>) {
  const contenido = texto ?? (termino ? AYUDAS_JERGA[termino] : null);
  if (!contenido) return null;
  return <small className="owner-ayuda" id={id}>{contenido}</small>;
}
