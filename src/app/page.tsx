import type { Metadata } from "next";
import Landing from "@/components/landing-v2/Landing";
import { planesPublicos } from "@/lib/planes-publicos";

export const metadata: Metadata = {
  title: "Alquia | Sus alquileres, en orden y a la vista",
  description: "Gratis hasta 2 alquileres. Vea qué cobró, qué vence y qué espera su confirmación en cada propiedad. Su inquilino sube el comprobante desde un enlace y usted lo confirma.",
};

// Los precios de la sección «Precios» salen de GET /plans y se renuevan cada hora.
export const revalidate = 3600;

export default async function Home() {
  return <Landing planes={await planesPublicos()} />;
}
