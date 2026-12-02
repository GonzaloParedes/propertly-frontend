import PlanPicker from "@/components/planes/PlanPicker";
import { PLANES_DE_RESPALDO, type PlanPublico } from "@/lib/suscripcion";

/*
 * «Precios» (ALQ-100, ALQ-245). Es el selector de planes que también usa la app en «Cambiar de plan», en su versión
 * de la landing. Los precios llegan de `GET /plans` (o de su respaldo) por props. Sólo promete lo que la app hace hoy.
 */
export default function Precios({ planes = PLANES_DE_RESPALDO }: Readonly<{ planes?: readonly PlanPublico[] }>) {
  return <section className="lp-seccion lp-precios" id="precios" aria-labelledby="lp-precios-titulo">
    <div className="lp-wrap">
      <div className="lp-encabezado">
        <h2 id="lp-precios-titulo">Gratis hasta 2 alquileres. Pague recién cuando crezca.</h2>
        <p>Los tres planes tienen todas las funciones. Solo cambia cuántos alquileres activos puede tener.</p>
      </div>
      <div className="lp-precios__selector">
        <PlanPicker planes={planes} />
      </div>
    </div>
  </section>;
}
