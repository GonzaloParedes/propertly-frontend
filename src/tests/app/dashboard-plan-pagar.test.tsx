import { render, screen } from "@/tests/render";
import PagarPlanPage from "@/app/dashboard/plan/pagar/page";
import { SuscripcionApi } from "@/lib/suscripcion";
import { PLANES_API, SUB_BASIC } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { planes: vi.fn(), obtener: vi.fn(), pagar: vi.fn(), cancelar: vi.fn() },
}));

describe("/dashboard/plan/pagar", () => {
  beforeEach(() => {
    vi.mocked(SuscripcionApi.planes).mockResolvedValue(PLANES_API);
    vi.mocked(SuscripcionApi.obtener).mockResolvedValue({ ...SUB_BASIC, trialAvailable: false });
  });

  it("es el selector de planes", async () => {
    render(await PagarPlanPage({}));
    expect(await screen.findByRole("heading", { name: "Elija su plan" })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("con ?plan=PRO abre el checkout de ese plan", async () => {
    render(await PagarPlanPage({ searchParams: Promise.resolve({ plan: "PRO", periodo: "MONTHLY" }) }));
    expect(await screen.findByRole("heading", { name: "Confirmar su plan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar y activar" })).toBeInTheDocument();
  });
});
