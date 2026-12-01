import { render, screen, waitFor } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import PagarPlan from "@/components/dashboard/PagarPlan";
import { SUSCRIPCION_CAMBIO, SuscripcionApi } from "@/lib/suscripcion";
import { ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import { GRATIS, PLANES, PROPIETARIO } from "@/tests/suscripcion-datos";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/dashboard/plan/pagar",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { planes: vi.fn(), obtener: vi.fn(), pagar: vi.fn() },
}));

const api = vi.mocked(SuscripcionApi);

/** Gratis con la prueba ya usada: el checkout cobra de verdad. */
const GRATIS_SIN_PRUEBA = { ...GRATIS, trialAvailable: false };

function abrir(suscripcion = GRATIS_SIN_PRUEBA) {
  api.planes.mockResolvedValue(PLANES);
  api.obtener.mockResolvedValue(suscripcion);
  render(<PagarPlan />);
}

const total = () => screen.getByText("Total hoy").parentElement!.querySelector("output")!;
const confirmar = () => screen.getByRole("button", { name: "Confirmar y activar" });

beforeEach(() => {
  vi.resetAllMocks();
});

describe("checkout simulado", () => {
  it("muestra siempre el aviso de pago de prueba y el total mensual sin extras", async () => {
    abrir();
    expect(await screen.findByRole("note")).toHaveTextContent("Pago de prueba: no se cobra nada.");
    expect(screen.getByRole("heading", { name: "Plan Propietario · Mensual" })).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 15.000");
  });

  it("si la suscripción no se pudo leer, igual avisa que es de prueba", async () => {
    api.planes.mockResolvedValue(PLANES);
    api.obtener.mockRejectedValue(new ApiError(500, "boom"));
    render(<PagarPlan />);
    expect(await screen.findByRole("note")).toHaveTextContent("Pago de prueba");
  });

  it("al pasar a anual el total sale del precio anual", async () => {
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Anual" }));
    expect(total()).toHaveTextContent("$ 150.000");
    expect(screen.getByRole("heading", { name: "Plan Propietario · Anual" })).toBeInTheDocument();
    expect(screen.getByText(/ahorra \$ 30\.000 por año/)).toBeInTheDocument();
  });

  it("los contratos extra suman al total y al límite, de 0 a 15", async () => {
    abrir();
    const sumar = await screen.findByRole("button", { name: "Sumar contratos extra" });
    await userEvent.click(sumar);
    await userEvent.click(sumar);
    expect(total()).toHaveTextContent("$ 19.000");
    expect(screen.getByText("2 contratos extra a $ 2.000")).toBeInTheDocument();
    expect(screen.getByText("Contratos activos").nextElementSibling).toHaveTextContent("12");

    for (let i = 0; i < 20; i += 1) await userEvent.click(sumar);
    expect(sumar).toBeDisabled();
    expect(total()).toHaveTextContent("$ 45.000");
    const restar = screen.getByRole("button", { name: "Restar contratos extra" });
    for (let i = 0; i < 20; i += 1) if (!restar.hasAttribute("disabled")) await userEvent.click(restar);
    expect(total()).toHaveTextContent("$ 15.000");
  });

  it("parte de lo que ya tiene contratado el propietario", async () => {
    abrir({ ...PROPIETARIO, billingPeriod: "YEARLY", extraContracts: 3, limit: 13 });
    await screen.findByRole("heading", { name: "Plan Propietario · Anual" });
    expect(total()).toHaveTextContent("$ 210.000");
    expect(screen.getByText(/es un cobro nuevo: se cobra hoy/)).toBeInTheDocument();
  });

  it("durante la prueba no cobra hoy y muestra el primer cobro al terminar", async () => {
    abrir({ ...PROPIETARIO, status: "TRIALING", trialEndsAt: "2026-12-20", nextCharge: null });
    expect(await screen.findByText("Hoy no se cobra nada")).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 el 20/12/2026")).toBeInTheDocument();
    expect(screen.queryByText("Total hoy")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
  });

  it("con la prueba disponible no cobra hoy y el primer cobro es dentro de 30 días", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-30T15:00:00Z"));
    try {
      abrir(GRATIS);
      expect(await screen.findByText("Hoy no se cobra nada")).toBeInTheDocument();
      expect(screen.getByText("$ 15.000 el 30/12/2026")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Empezar la prueba" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("con la prueba disponible, confirmar avisa que la prueba está activa y cuándo es el primer cobro", async () => {
    api.pagar.mockResolvedValue({ ...PROPIETARIO, status: "TRIALING", trialEndsAt: "2026-12-30", paymentMethodOnFile: true, nextCharge: { amount: 15000, date: "2026-12-30" } });
    abrir(GRATIS);
    await userEvent.click(await screen.findByRole("button", { name: "Empezar la prueba" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
    expect(screen.getByText(/Su prueba del plan Propietario está activa.*primer cobro, de \$ 15\.000, es el 30\/12\/2026/)).toBeInTheDocument();
  });

  it("la tarjeta es ilustrativa: lo dice y no viaja", async () => {
    api.pagar.mockResolvedValue(PROPIETARIO);
    abrir();
    expect(await screen.findByText(/sólo ilustrativos: no se envían ni se guardan/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Número de tarjeta"));
    await userEvent.type(screen.getByLabelText("Número de tarjeta"), "5031 7557 3453 0604");
    await userEvent.click(confirmar());
    await waitFor(() => expect(api.pagar).toHaveBeenCalled());
    expect(JSON.stringify(api.pagar.mock.calls[0])).not.toMatch(/5031|4242|tarjeta|card/i);
  });
});

describe("confirmar", () => {
  it("aprobado: manda mock_ok, avisa al resto del panel y vuelve a Configuración", async () => {
    const nueva = { ...PROPIETARIO, extraContracts: 2, limit: 12 };
    api.pagar.mockResolvedValue(nueva);
    const alCambiar = vi.fn();
    window.addEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    try {
      abrir();
      await userEvent.click(await screen.findByRole("button", { name: "Sumar contratos extra" }));
      await userEvent.click(screen.getByRole("button", { name: "Sumar contratos extra" }));
      await userEvent.click(confirmar());

      await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
      expect(api.pagar).toHaveBeenCalledWith({ plan: "OWNER", billingPeriod: "MONTHLY", extraContracts: 2, paymentMethodToken: "mock_ok" });
      expect(alCambiar).toHaveBeenCalledOnce();
      expect(screen.getByText(/ya tiene el plan Propietario, con hasta 12 contratos activos/)).toBeInTheDocument();
    } finally {
      window.removeEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    }
  });

  it("anual: manda el período anual", async () => {
    api.pagar.mockResolvedValue({ ...PROPIETARIO, billingPeriod: "YEARLY" });
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Anual" }));
    await userEvent.click(confirmar());
    await waitFor(() => expect(api.pagar).toHaveBeenCalledWith(expect.objectContaining({ billingPeriod: "YEARLY", extraContracts: 0 })));
  });

  it("simular pago rechazado: manda mock_decline, muestra el error y deja el formulario como estaba", async () => {
    api.pagar.mockRejectedValue(new ApiError(402, "declined", ERROR.PAYMENT_DECLINED));
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Anual" }));
    await userEvent.click(screen.getByRole("button", { name: "Sumar contratos extra" }));
    await userEvent.click(screen.getByRole("switch", { name: "Simular pago rechazado" }));
    await userEvent.click(confirmar());

    expect(await screen.findByRole("alert")).toHaveTextContent("Se rechazó el pago");
    expect(api.pagar).toHaveBeenCalledWith({ plan: "OWNER", billingPeriod: "YEARLY", extraContracts: 1, paymentMethodToken: "mock_decline" });
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Plan Propietario · Anual" })).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 170.000");
    expect(screen.getByRole("switch", { name: "Simular pago rechazado" })).toBeChecked();
    expect(confirmar()).toBeEnabled();
  });

  it("sin la opción activada manda mock_ok", async () => {
    api.pagar.mockResolvedValue(PROPIETARIO);
    abrir();
    expect(await screen.findByRole("switch", { name: "Simular pago rechazado" })).not.toBeChecked();
    await userEvent.click(confirmar());
    await waitFor(() => expect(api.pagar).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodToken: "mock_ok" })));
  });

  it("un plan no disponible se explica y no navega", async () => {
    api.pagar.mockRejectedValue(new ApiError(409, "x", ERROR.PLAN_NOT_AVAILABLE));
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("todavía no está disponible");
    expect(push).not.toHaveBeenCalled();
  });

  it("otro error no muestra texto técnico y deja reintentar", async () => {
    api.pagar.mockRejectedValue(new ApiError(500, "NullPointerException"));
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("No se cobró nada");
    expect(alerta).not.toHaveTextContent("NullPointer");
    expect(confirmar()).toBeEnabled();
  });

  it("mientras confirma no se puede tocar nada", async () => {
    api.pagar.mockReturnValue(new Promise(() => {}));
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    expect(screen.getByRole("button", { name: "Confirmando…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Anual" })).toBeDisabled();
  });
});

describe("carga", () => {
  it("si fallan los planes, lo dice y permite reintentar", async () => {
    api.planes.mockRejectedValueOnce(new ApiError(500, "boom")).mockResolvedValueOnce(PLANES);
    api.obtener.mockResolvedValue(GRATIS);
    render(<PagarPlan />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar los planes");
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Plan Propietario · Mensual" })).toBeInTheDocument();
  });

  it("si el plan Propietario no está disponible, no hay nada que pagar", async () => {
    api.planes.mockResolvedValue(PLANES.map((plan) => (plan.code === "OWNER" ? { ...plan, available: false } : plan)));
    api.obtener.mockResolvedValue(GRATIS);
    render(<PagarPlan />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar y activar" })).not.toBeInTheDocument();
  });

  it("vuelve a Configuración con un enlace", async () => {
    abrir();
    expect(await screen.findByRole("link", { name: "Volver a Configuración" })).toHaveAttribute("href", "/dashboard/configuracion#plan");
  });
});
