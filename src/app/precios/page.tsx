import type { Metadata } from "next";
import Nav from "@/components/landing-v2/Nav";
import Precios from "@/components/landing-v2/Precios";
import { Pie } from "@/components/landing-v2/Cierre";
import { planesPublicos } from "@/lib/planes-publicos";
import "@/components/landing-v2/landing.css";

export const metadata: Metadata = {
  title: "Precios | Alquia",
  description: "Gratis hasta 2 alquileres con el plan Basic. Pro desde $15.000 por mes y Ultra desde $25.000. Propiedades ilimitadas y 30 días de prueba sin cargo.",
};

export const revalidate = 3600;

export default async function PreciosPage() {
  const planes = await planesPublicos();
  return <div className="lp">
    <Nav enPrecios />
    <main>
      <Precios planes={planes} />
    </main>
    <Pie enPrecios />
  </div>;
}
