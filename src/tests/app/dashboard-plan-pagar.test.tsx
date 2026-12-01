import { render, screen } from "@/tests/render";
import PagarPlanPage from "@/app/dashboard/plan/pagar/page";
import { SuscripcionApi } from "@/lib/suscripcion";
import { GRATIS, PLANES } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { planes: vi.fn(), obtener: vi.fn(), pagar: vi.fn() },
}));

describe("/dashboard/plan/pagar", () => {
  it("es la pantalla del checkout", async () => {
    vi.mocked(SuscripcionApi.planes).mockResolvedValue(PLANES);
    vi.mocked(SuscripcionApi.obtener).mockResolvedValue({ ...GRATIS, trialAvailable: false });
    render(<PagarPlanPage />);
    expect(await screen.findByRole("heading", { name: "Cambiar de plan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar y activar" })).toBeInTheDocument();
  });
});
