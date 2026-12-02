import { PLANES_DE_RESPALDO, planesORespaldo, type PlanPublico } from "@/lib/suscripcion";

const REVALIDAR_CADA_SEGUNDOS = 3600;
const ESPERA_MAXIMA_MS = 3000;

/**
 * Los planes para la landing (ALQ-100), leídos en el servidor de `GET /plans`, que es público: no hay sesión.
 * Se revalidan cada hora. Sin `NEXT_PUBLIC_API_URL`, o si el backend no contesta a tiempo o contesta mal, la página
 * sale igual con los precios de ALQ-232 (`PLANES_DE_RESPALDO`): una landing sin precios no se publica.
 */
export async function planesPublicos(): Promise<PlanPublico[]> {
  const base = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!base) return [...PLANES_DE_RESPALDO];
  try {
    const respuesta = await fetch(`${base.replace(/\/+$/, "")}/plans`, {
      next: { revalidate: REVALIDAR_CADA_SEGUNDOS },
      signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
    });
    if (!respuesta.ok) return [...PLANES_DE_RESPALDO];
    return planesORespaldo(await respuesta.json());
  } catch {
    return [...PLANES_DE_RESPALDO];
  }
}
