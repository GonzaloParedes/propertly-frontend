import { Icon } from "@/components/ui/Icon";
import { planPublico, PLANES_DE_RESPALDO, type PlanPublico } from "@/lib/suscripcion";

/*
 * Cada respuesta dice sólo lo que la app hace hoy. Los precios salen de los mismos planes que la sección
 * «Precios» (de `GET /plans`, o su respaldo), así que la respuesta no se desactualiza sola.
 */
const pesos = (monto: number) => `$${monto.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;

function preguntas(planes: readonly PlanPublico[]): readonly { pregunta: string; respuesta: React.ReactNode }[] {
  const basic = planPublico(planes, "BASIC");
  const pro = planPublico(planes, "PRO");
  const ultra = planPublico(planes, "ULTRA");
  return [
    {
      pregunta: "¿Cuánto cuesta?",
      respuesta: <>
        El plan Basic es gratis hasta {basic.includedContracts} contratos activos. Desde el tercero, Pro cuesta {pesos(pro.monthly.baseAmount)} por mes e incluye hasta {pro.includedContracts}, y Ultra cuesta {pesos(ultra.monthly.baseAmount)} por mes con {ultra.includedContracts} incluidos. Puede cargar todas las propiedades que quiera. <a href="#precios">Ver los planes</a>.
      </>,
    },
    {
      pregunta: "¿Qué pasa cuando cargo el tercer contrato?",
      respuesta: "Puede probar Pro o Ultra 30 días gratis. El primer cobro es cuando termina la prueba, y sus contratos siguen funcionando igual.",
    },
    {
      pregunta: "¿Qué cuenta como contrato activo?",
      respuesta: "Cada contrato vigente o que empieza más adelante. Los contratos terminados o vencidos no cuentan y quedan guardados para consultar.",
    },
    {
      pregunta: "¿Puedo cancelar cuando quiera?",
      respuesta: "Sí. Mantiene el plan hasta el fin del período pagado y después vuelve al plan Basic, sin perder sus datos.",
    },
    {
      pregunta: "¿Mi inquilino tiene que crear una cuenta?",
      respuesta: "No. Recibe un enlace por correo y desde ahí ve sus cuotas y sube los comprobantes.",
    },
    {
      pregunta: "¿Quién recibe los recordatorios?",
      respuesta: "Su inquilino, por correo. Usted elige con cuántos días de anticipación se envían, si se repiten después del vencimiento, o si no se envían.",
    },
    {
      pregunta: "¿Sirve para contratos que se ajustan por índice?",
      respuesta: "Sí. Puede cargar ajustes por ICL o IPC, por porcentaje o por monto fijo, con la frecuencia que fije el contrato.",
    },
    {
      pregunta: "¿Puedo guardar el contrato firmado?",
      respuesta: "Sí. Adjunte el PDF o una foto del contrato firmado y descárguelo cuando lo necesite.",
    },
  ];
}

export default function Preguntas({ planes = PLANES_DE_RESPALDO }: Readonly<{ planes?: readonly PlanPublico[] }>) {
  return <section className="lp-seccion lp-preguntas" id="preguntas" aria-labelledby="lp-preguntas-titulo">
    <div className="lp-wrap lp-preguntas__grilla">
      <h2 id="lp-preguntas-titulo">Preguntas frecuentes</h2>
      <div className="lp-preguntas__lista">
        {preguntas(planes).map((item) => <details key={item.pregunta}>
          <summary>{item.pregunta}<Icon name="plus" size={20} /></summary>
          <p>{item.respuesta}</p>
        </details>)}
      </div>
    </div>
  </section>;
}
