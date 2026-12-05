/**
 * Líneas de ayuda para la jerga que aparece en la app (ALQ-273). Van siempre
 * visibles, nunca en un tooltip, y en «vos»: una frase corta, sin más jerga.
 */
export const AYUDAS_JERGA = {
  ICL: "Índice del BCRA que ajusta los alquileres según inflación y salarios",
  IPC: "Índice de precios al consumidor (inflación) que publica el INDEC",
  liquidacion: "Resumen de lo que cobraste y lo que te queda después de gastos y comisiones",
  cobranzas: "Las cuotas que tenés que cobrar y las que ya cobraste",
  importeSinConfirmar: "Calculamos el monto con el índice; revisalo y confirmalo antes de cobrar",
} as const;

/** La ayuda de un índice de ajuste («ICL» o «IPC»); `null` para cualquier otra cosa. */
export function ayudaDeIndice(nombre: string | null | undefined): string | null {
  if (nombre === "ICL" || nombre === "IPC") return AYUDAS_JERGA[nombre];
  return null;
}
