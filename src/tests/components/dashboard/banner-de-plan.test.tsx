import { render, screen } from "@/tests/render";
import BannerDePlan from "@/components/dashboard/BannerDePlan";
import { ApiError } from "@/lib/api";
import { hoyEnArgentina } from "@/lib/formato";
import { SuscripcionApi, sumarDias, type Suscripcion } from "@/lib/suscripcion";
import { SUB_BASIC, SUB_PRO } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { obtener: vi.fn() },
}));

const obtener = vi.mocked(SuscripcionApi.obtener);

function enDias(dias: number): string {
  return sumarDias(hoyEnArgentina(), dias);
}

function conSuscripcion(suscripcion: Suscripcion) {
  obtener.mockResolvedValue(suscripcion);
  return render(<BannerDePlan />);
}

beforeEach(() => vi.resetAllMocks());

describe("cartel del plan", () => {
  it("con la prueba por terminar dice cuántos días quedan y lleva a la sección Plan", async () => {
    conSuscripcion({ ...SUB_PRO, status: "TRIALING", trialEndsAt: enDias(5), nextCharge: null, paymentMethodOnFile: false });
    const aviso = await screen.findByRole("complementary", { name: "Aviso sobre su plan" });
    expect(aviso).toHaveTextContent(/A su prueba gratis le quedan \d+ días/);
    expect(aviso).toHaveTextContent("Cargue una forma de pago");
    expect(screen.getByRole("link", { name: "Cargar forma de pago" })).toHaveAttribute("href", "/dashboard/configuracion#plan");
  });

  it("con forma de pago cargada dice que se cobra al terminar", async () => {
    conSuscripcion({ ...SUB_PRO, status: "TRIALING", trialEndsAt: enDias(5), paymentMethodOnFile: true });
    expect(await screen.findByText(/Se le cobra al terminar la prueba/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver mi plan" })).toBeInTheDocument();
  });

  it("con el pago esperando a Mercado Pago lo dice", async () => {
    conSuscripcion({ ...SUB_PRO, status: "PENDING_PAYMENT", simulatedBilling: false });
    expect(await screen.findByText("Esperando la confirmación de Mercado Pago")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver mi plan" })).toHaveAttribute("href", "/dashboard/configuracion#plan");
  });

  it("con el pago en mora avisa hasta cuándo se puede regularizar", async () => {
    conSuscripcion({ ...SUB_PRO, status: "PAST_DUE", pastDueSince: "2026-11-28" });
    expect(await screen.findByText("No pudimos cobrar su plan")).toBeInTheDocument();
    expect(screen.getByText(/antes del 05\/12\/2026/)).toBeInTheDocument();
  });

  it("con la prueba lejos no aparece", async () => {
    conSuscripcion({ ...SUB_PRO, status: "TRIALING", trialEndsAt: enDias(20), nextCharge: null });
    await vi.waitFor(() => expect(obtener).toHaveBeenCalled());
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("en un plan normal no aparece", async () => {
    conSuscripcion(SUB_BASIC);
    await vi.waitFor(() => expect(obtener).toHaveBeenCalled());
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("si la suscripción no se puede leer no muestra nada", async () => {
    obtener.mockRejectedValue(new ApiError(500, "boom"));
    render(<BannerDePlan />);
    await vi.waitFor(() => expect(obtener).toHaveBeenCalled());
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });
});
