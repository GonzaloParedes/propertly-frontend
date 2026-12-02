import Nav from "./Nav";
import Hero from "./Hero";
import DejaDeHacer from "./DejaDeHacer";
import UnMes from "./UnMes";
import Momentos from "./Momentos";
import Empezar from "./Empezar";
import Precios from "./Precios";
import Preguntas from "./Preguntas";
import { PLANES_DE_RESPALDO, type PlanPublico } from "@/lib/suscripcion";
import { CtaFinal, Pie } from "./Cierre";
import "./landing.css";
import "./landing-scroll.css";

/**
 * Landing de `/`. Lo que se ve avanza con el scroll, al estilo de las páginas
 * de producto de Apple (landing-scroll.css). Sin soporte o con movimiento
 * reducido, se ve estática.
 */
export default function Landing({ planes = PLANES_DE_RESPALDO }: Readonly<{ planes?: readonly PlanPublico[] }>) {
  return <div className="lp lp--scroll">
    <Nav />
    <main>
      <Hero />
      <DejaDeHacer />
      <UnMes />
      <Momentos />
      <Empezar />
      <Precios planes={planes} />
      <Preguntas planes={planes} />
      <CtaFinal />
    </main>
    <Pie />
  </div>;
}
