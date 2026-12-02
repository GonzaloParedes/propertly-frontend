import { render, screen, waitFor, within } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import PlanSection from "@/components/dashboard/PlanSection";
import { ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import { hoyEnArgentina } from "@/lib/formato";
import { SuscripcionApi, sumarDias, type Suscripcion } from "@/lib/suscripcion";
import { COBROS, GRATIS, PROPIETARIO } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { obtener: vi.fn(), cobros: vi.fn(), iniciarPrueba: vi.fn(), cancelar: vi.fn(), reanudar: vi.fn(), pagar: vi.fn(), planes: vi.fn() },
}));

const api = vi.mocked(SuscripcionApi);

function abrir(suscripcion: Suscripcion, cobros = COBROS) {
  api.obtener.mockResolvedValue(suscripcion);
  api.cobros.mockResolvedValue(cobros);
  return render(<PlanSection />);
}

/** Una fecha `dias` días adelante, como la manda el backend. */
function enDias(dias: number): string {
  return sumarDias(hoyEnArgentina(), dias);
}

beforeEach(() => vi.resetAllMocks());

describe("plan Gratis", () => {
  it("muestra el plan, el uso y ofrece la prueba", async () => {
    abrir(GRATIS, []);
    expect(await screen.findByText("Plan Gratis")).toBeInTheDocument();
    expect(screen.getByText("1 de 2 contratos activos")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Contratos activos" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("button", { name: "Probar 30 días gratis" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cambiar de plan" })).toHaveAttribute("href", "/dashboard/plan/pagar");
    expect(screen.queryByRole("button", { name: "Cancelar plan" })).not.toBeInTheDocument();
  });

  it("sin prueba disponible no la ofrece", async () => {
    abrir({ ...GRATIS, trialAvailable: false }, []);
    await screen.findByText("Plan Gratis");
    expect(screen.queryByRole("button", { name: "Probar 30 días gratis" })).not.toBeInTheDocument();
  });

  it("en Gratis, sin nada que cobrar, no habla de facturación de prueba", async () => {
    abrir(GRATIS, []);
    await screen.findByText("Plan Gratis");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("en Gratis con una forma de pago cargada sí lo avisa", async () => {
    abrir({ ...GRATIS, paymentMethodOnFile: true }, []);
    expect(await screen.findByRole("note")).toHaveTextContent("Facturación de prueba");
  });

  it("en un plan pago avisa que el cobro es de prueba cuando la facturación es simulada", async () => {
    abrir(PROPIETARIO, []);
    expect(await screen.findByRole("note")).toHaveTextContent("Facturación de prueba");
  });

  it("no lo dice si la facturación es real", async () => {
    abrir({ ...PROPIETARIO, simulatedBilling: false }, []);
    await screen.findByText("Plan Propietario");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("con más contratos que el límite lo explica", async () => {
    abrir({ ...GRATIS, activeContracts: 6 }, []);
    expect(await screen.findByText("6 de 2 contratos activos")).toBeInTheDocument();
    expect(screen.getByText(/Siguen funcionando, pero no puede cargar otro/)).toBeInTheDocument();
  });
});

describe("probar 30 días gratis", () => {
  it("empieza la prueba y muestra los días que quedan", async () => {
    abrir(GRATIS, []);
    api.iniciarPrueba.mockResolvedValue({ ...PROPIETARIO, status: "TRIALING", trialEndsAt: enDias(30), limit: 10, activeContracts: 1, nextCharge: null });
    await userEvent.click(await screen.findByRole("button", { name: "Probar 30 días gratis" }));
    expect(await screen.findByText("Plan Propietario")).toBeInTheDocument();
    expect(screen.getByText(/Período de prueba: quedan \d+ días\./)).toBeInTheDocument();
    expect(screen.getByText("1 de 10 contratos activos")).toBeInTheDocument();
    expect(screen.getByText(/Empezó su prueba de 30 días/)).toBeInTheDocument();
  });

  it("si el backend la rechaza lo dice en español y deja el plan como estaba", async () => {
    abrir(GRATIS, []);
    api.iniciarPrueba.mockRejectedValue(new ApiError(409, "Trial not available", ERROR.TRIAL_NOT_AVAILABLE));
    await userEvent.click(await screen.findByRole("button", { name: "Probar 30 días gratis" }));
    expect(await screen.findByText(/Ya usó la prueba gratis/)).toBeInTheDocument();
    expect(screen.getByText("Plan Gratis")).toBeInTheDocument();
  });
});

describe("plan Propietario", () => {
  it("muestra la facturación, el próximo cobro y los cobros anteriores", async () => {
    abrir({ ...PROPIETARIO, extraContracts: 2, limit: 12 });
    expect(await screen.findByText("Plan Propietario")).toBeInTheDocument();
    expect(screen.getByText("3 de 12 contratos activos")).toBeInTheDocument();
    expect(screen.getByText("Mensual")).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 · 23/12/2026")).toBeInTheDocument();
    const cobros = await screen.findAllByRole("listitem");
    expect(within(cobros[0]).getByText("Aprobado")).toBeInTheDocument();
    expect(within(cobros[1]).getByText("Rechazado")).toBeInTheDocument();
  });

  it("sin cobros lo dice", async () => {
    abrir(PROPIETARIO, []);
    expect(await screen.findByText("Todavía no hay cobros.")).toBeInTheDocument();
  });

  it("pide confirmación para cancelar y dice hasta cuándo sigue activo", async () => {
    abrir(PROPIETARIO, []);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    const confirmacion = screen.getByRole("group", { name: "¿Cancelar el plan Propietario?" });
    expect(confirmacion).toHaveTextContent("sigue activo hasta el 23/12/2026");
    expect(api.cancelar).not.toHaveBeenCalled();
  });

  it("al confirmar la cancelación muestra que sigue activo hasta el fin del período y ofrece Reanudar", async () => {
    abrir(PROPIETARIO, []);
    api.cancelar.mockResolvedValue({ ...PROPIETARIO, cancelAtPeriodEnd: true, nextCharge: null });
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar plan" }));
    expect(await screen.findByText("Su plan sigue activo hasta el 23/12/2026 y no se renueva.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reanudar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar plan" })).not.toBeInTheDocument();
  });

  it("volver de la confirmación no cancela nada", async () => {
    abrir(PROPIETARIO, []);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    await userEvent.click(screen.getByRole("button", { name: "No, mantener" }));
    expect(api.cancelar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancelar plan" })).toBeInTheDocument();
  });

  it("si cancelar falla, el error queda dentro de la confirmación", async () => {
    abrir(PROPIETARIO, []);
    api.cancelar.mockRejectedValue(new ApiError(500, "boom"));
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar plan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos completar la acción");
    expect(screen.getByRole("group", { name: /Cancelar el plan/ })).toBeInTheDocument();
  });

  it("Reanudar vuelve a dejar el plan con su próximo cobro", async () => {
    abrir({ ...PROPIETARIO, cancelAtPeriodEnd: true, nextCharge: null }, []);
    api.reanudar.mockResolvedValue(PROPIETARIO);
    await userEvent.click(await screen.findByRole("button", { name: "Reanudar" }));
    expect(await screen.findByRole("button", { name: "Cancelar plan" })).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 · 23/12/2026")).toBeInTheDocument();
  });
});

describe("en prueba", () => {
  const prueba = { ...PROPIETARIO, status: "TRIALING" as const, currentPeriodEnd: null };

  it("sin forma de pago ofrece cargarla y avisa que vuelve a Gratis", async () => {
    abrir({ ...prueba, trialEndsAt: enDias(23), nextCharge: null, paymentMethodOnFile: false }, []);
    expect(await screen.findByText(/el plan vuelve a Gratis cuando termine la prueba/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cargar forma de pago" })).toHaveAttribute("href", "/dashboard/plan/pagar");
    expect(screen.queryByRole("link", { name: "Cambiar de plan" })).not.toBeInTheDocument();
  });

  it("con forma de pago muestra el primer cobro y ofrece cambiar de plan", async () => {
    abrir({ ...prueba, trialEndsAt: enDias(23), paymentMethodOnFile: true, nextCharge: { amount: 15000, date: "2026-12-23" } }, []);
    expect(await screen.findByText("Primer cobro")).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 el 23/12/2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cambiar de plan" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Cargar forma de pago" })).not.toBeInTheDocument();
  });

  it("cancelar la prueba avisa que termina ahora", async () => {
    abrir({ ...PROPIETARIO, status: "TRIALING", trialEndsAt: enDias(23), nextCharge: null, currentPeriodEnd: null }, []);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    expect(screen.getByRole("group", { name: "¿Cancelar la prueba?" })).toHaveTextContent("termina ahora y vuelve al plan Gratis");
    api.cancelar.mockResolvedValue({ ...GRATIS, trialAvailable: false });
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar la prueba" }));
    await waitFor(() => expect(screen.getByText("Plan Gratis")).toBeInTheDocument());
  });
});

describe("pago en mora", () => {
  it("avisa que no se pudo cobrar y hasta cuándo hay tiempo", async () => {
    abrir({ ...PROPIETARIO, status: "PAST_DUE", pastDueSince: "2026-11-28" }, []);
    expect(await screen.findByText("Pago pendiente")).toBeInTheDocument();
    expect(screen.getByText(/No pudimos cobrar la renovación\. Si no se regulariza antes del 05\/12\/2026/)).toBeInTheDocument();
  });
});

describe("carga", () => {
  it("si falla permite reintentar", async () => {
    api.obtener.mockRejectedValueOnce(new ApiError(500, "boom")).mockResolvedValueOnce(GRATIS);
    api.cobros.mockResolvedValue([]);
    render(<PlanSection />);
    expect(await screen.findByText("No pudimos cargar su plan.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Plan Gratis")).toBeInTheDocument();
  });
});
