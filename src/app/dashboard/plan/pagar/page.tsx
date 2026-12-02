import PagarPlan from "@/components/dashboard/PagarPlan";

/** `?plan=PRO&periodo=MONTHLY` abre directo el checkout de ese plan (lo usa «Cargar forma de pago»). */
export default async function PagarPlanPage({ searchParams }: Readonly<{ searchParams?: Promise<{ plan?: string; periodo?: string }> }>) {
  const { plan, periodo } = (await searchParams) ?? {};
  return <PagarPlan planInicial={plan} periodoInicial={periodo} />;
}
