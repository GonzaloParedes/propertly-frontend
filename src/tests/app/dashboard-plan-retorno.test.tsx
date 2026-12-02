import { render, screen } from "@/tests/render";
import RetornoPage from "@/app/dashboard/plan/retorno/page";
import { SuscripcionApi } from "@/lib/suscripcion";
import { SUB_PRO } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { obtener: vi.fn() },
}));

describe("/dashboard/plan/retorno", () => {
  it("es la pantalla de retorno de Mercado Pago", async () => {
    vi.mocked(SuscripcionApi.obtener).mockResolvedValue(SUB_PRO);
    render(<RetornoPage />);
    expect(await screen.findByText("Listo, su plan Pro está activo.")).toBeInTheDocument();
  });
});
