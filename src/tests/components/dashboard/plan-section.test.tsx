import { render, screen, waitFor, within } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import PlanSection from "@/components/dashboard/PlanSection";
import { ApiError } from "@/lib/api";
import { hoyEnArgentina } from "@/lib/formato";
import { SuscripcionApi, sumarDias, type Suscripcion } from "@/lib/suscripcion";
import { COBROS, SUB_BASIC, SUB_PRO, SUB_ULTRA } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { obtener: vi.fn(), cobros: vi.fn(), iniciarPrueba: vi.fn(), cancelar: vi.fn(), reanudar: vi.fn(), pagar: vi.fn(), planes: vi.fn() },
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/dashboard/configuracion",
  useSearchParams: () => new URLSearchParams(),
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

describe("plan Basic", () => {
  it("muestra el plan, el uso y una única acción: Ver planes", async () => {
    abrir(SUB_BASIC, []);
    expect(await screen.findByText("Plan Basic")).toBeInTheDocument();
    expect(screen.getByText("1 de 2 contratos activos")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Contratos activos" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("link", { name: "Ver planes" })).toHaveAttribute("href", "/dashboard/plan/pagar");
    expect(screen.queryByRole("button", { name: "Probar Pro 30 días gratis" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar plan" })).not.toBeInTheDocument();
  });

  it("con o sin prueba disponible la acción es la misma", async () => {
    abrir({ ...SUB_BASIC, trialAvailable: false }, []);
    await screen.findByText("Plan Basic");
    expect(screen.getByRole("link", { name: "Ver planes" })).toBeInTheDocument();
  });

  it("en Basic, sin nada que cobrar, no habla de facturación de prueba", async () => {
    abrir(SUB_BASIC, []);
    await screen.findByText("Plan Basic");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("en Basic con una forma de pago cargada sí lo avisa", async () => {
    abrir({ ...SUB_BASIC, paymentMethodOnFile: true }, []);
    expect(await screen.findByRole("note")).toHaveTextContent("Facturación de prueba");
  });

  it("en un plan pago avisa que el cobro es de prueba cuando la facturación es simulada", async () => {
    abrir(SUB_PRO, []);
    expect(await screen.findByRole("note")).toHaveTextContent("Facturación de prueba");
  });

  it("no lo dice si la facturación es real", async () => {
    abrir({ ...SUB_PRO, simulatedBilling: false }, []);
    await screen.findByText("Plan Pro");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("con más contratos que el límite lo explica", async () => {
    abrir({ ...SUB_BASIC, activeContracts: 6 }, []);
    expect(await screen.findByText("6 de 2 contratos activos")).toBeInTheDocument();
    expect(screen.getByText(/Siguen funcionando, pero no puede cargar otro/)).toBeInTheDocument();
  });
});

describe("plan Ultra", () => {
  it("no tiene barra de uso: dice cuántos contratos tiene, sin tope, y cuántos se cobran de más", async () => {
    abrir(SUB_ULTRA, []);
    expect(await screen.findByText("Plan Ultra")).toBeInTheDocument();
    expect(screen.getByText("23 contratos activos (sin tope)")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByText(/3 contratos de más sobre los 20 incluidos/)).toBeInTheDocument();
    expect(screen.getByText("Contratos de más")).toBeInTheDocument();
    expect(screen.getByText("$ 40.000 · 23/12/2026")).toBeInTheDocument();
  });

  it("con 20 o menos explica que los de más se cobran en cada período", async () => {
    abrir({ ...SUB_ULTRA, activeContracts: 12, billableExtraContracts: 0 }, []);
    expect(await screen.findByText("12 contratos activos (sin tope)")).toBeInTheDocument();
    expect(screen.getByText(/por encima de los incluidos se suman al cobro/)).toBeInTheDocument();
  });
});

describe("esperando a Mercado Pago", () => {
  const pendiente = { ...SUB_BASIC, status: "PENDING_PAYMENT" as const, simulatedBilling: false };

  it("dice que espera la confirmación, sin cancelar, y ofrece volver a intentar", async () => {
    abrir(pendiente, []);
    expect(await screen.findByText("Esperando el pago")).toBeInTheDocument();
    expect(screen.getByText(/Esperando la confirmación de Mercado Pago/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancelar|Reanudar|Mantener/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a intentar" })).toHaveAttribute("href", "/dashboard/plan/pagar");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("estando en un plan pago tampoco ofrece cancelar mientras espera", async () => {
    abrir({ ...SUB_PRO, status: "PENDING_PAYMENT", simulatedBilling: false }, []);
    await screen.findByText("Esperando el pago");
    expect(screen.queryByRole("button", { name: "Cancelar plan" })).not.toBeInTheDocument();
  });

  it("si reanudar pide un checkout nuevo, avisa y lleva al selector de planes", async () => {
    abrir({ ...SUB_PRO, cancelAtPeriodEnd: true, nextCharge: null, simulatedBilling: false }, []);
    api.reanudar.mockRejectedValue(new ApiError(409, "checkout", "urn:alquia:error:checkout-required"));
    await userEvent.click(await screen.findByRole("button", { name: "Reanudar" }));
    expect(await screen.findByText(/hace falta volver a elegirlo y pagarlo/)).toBeInTheDocument();
    expect(push).toHaveBeenCalledWith("/dashboard/plan/pagar");
  });
});

describe("cambio programado", () => {
  const programado = { ...SUB_ULTRA, scheduledPlan: "PRO" as const, scheduledBillingPeriod: "MONTHLY" as const, nextCharge: { amount: 15000, date: "2026-12-23" } };

  it("dice a qué plan pasa y cuándo, y muestra el cobro del plan nuevo", async () => {
    abrir(programado, []);
    expect(await screen.findByText("Pasa a Pro el 23/12. Hasta entonces sigue con el plan Ultra.")).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 · 23/12/2026")).toBeInTheDocument();
  });

  it("Mantener Ultra deshace el cambio", async () => {
    abrir(programado, []);
    api.reanudar.mockResolvedValue(SUB_ULTRA);
    await userEvent.click(await screen.findByRole("button", { name: "Mantener Ultra" }));
    expect(api.reanudar).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mantener Ultra" })).not.toBeInTheDocument());
    expect(screen.queryByText(/Pasa a Pro/)).not.toBeInTheDocument();
    expect(screen.getByText("Sigue con su plan Ultra.")).toBeInTheDocument();
  });

  it("sin cambio programado no ofrece Mantener", async () => {
    abrir(SUB_ULTRA, []);
    await screen.findByText("Plan Ultra");
    expect(screen.queryByRole("button", { name: /Mantener/ })).not.toBeInTheDocument();
  });
});

describe("plan Pro", () => {
  it("muestra la facturación, el próximo cobro y los cobros anteriores", async () => {
    abrir(SUB_PRO);
    expect(await screen.findByText("Plan Pro")).toBeInTheDocument();
    expect(screen.getByText("3 de 10 contratos activos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planes" })).toBeInTheDocument();
    expect(screen.getByText("Mensual")).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 · 23/12/2026")).toBeInTheDocument();
    const cobros = await screen.findAllByRole("listitem");
    expect(within(cobros[0]).getByText("Aprobado")).toBeInTheDocument();
    expect(within(cobros[1]).getByText("Rechazado")).toBeInTheDocument();
  });

  it("sin cobros lo dice", async () => {
    abrir(SUB_PRO, []);
    expect(await screen.findByText("Todavía no hay cobros.")).toBeInTheDocument();
  });

  it("pide confirmación para cancelar y dice hasta cuándo sigue activo", async () => {
    abrir(SUB_PRO, []);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    const confirmacion = screen.getByRole("group", { name: "¿Cancelar el plan Pro?" });
    expect(confirmacion).toHaveTextContent("sigue activo hasta el 23/12/2026");
    expect(api.cancelar).not.toHaveBeenCalled();
  });

  it("al confirmar la cancelación muestra que sigue activo hasta el fin del período y ofrece Reanudar", async () => {
    abrir(SUB_PRO, []);
    api.cancelar.mockResolvedValue({ ...SUB_PRO, cancelAtPeriodEnd: true, nextCharge: null });
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar plan" }));
    expect(await screen.findByText("Su plan sigue activo hasta el 23/12/2026 y no se renueva.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reanudar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar plan" })).not.toBeInTheDocument();
  });

  it("volver de la confirmación no cancela nada", async () => {
    abrir(SUB_PRO, []);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    await userEvent.click(screen.getByRole("button", { name: "No, mantener" }));
    expect(api.cancelar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancelar plan" })).toBeInTheDocument();
  });

  it("si cancelar falla, el error queda dentro de la confirmación", async () => {
    abrir(SUB_PRO, []);
    api.cancelar.mockRejectedValue(new ApiError(500, "boom"));
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar plan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos completar la acción");
    expect(screen.getByRole("group", { name: /Cancelar el plan/ })).toBeInTheDocument();
  });

  it("Reanudar vuelve a dejar el plan con su próximo cobro", async () => {
    abrir({ ...SUB_PRO, cancelAtPeriodEnd: true, nextCharge: null }, []);
    api.reanudar.mockResolvedValue(SUB_PRO);
    await userEvent.click(await screen.findByRole("button", { name: "Reanudar" }));
    expect(await screen.findByRole("button", { name: "Cancelar plan" })).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 · 23/12/2026")).toBeInTheDocument();
  });
});

describe("en prueba", () => {
  const prueba = { ...SUB_PRO, status: "TRIALING" as const, currentPeriodEnd: null };

  it("sin forma de pago ofrece cargarla y avisa que vuelve a Basic", async () => {
    abrir({ ...prueba, trialEndsAt: enDias(23), nextCharge: null, paymentMethodOnFile: false }, []);
    expect(await screen.findByText(/el plan vuelve a Basic cuando termine la prueba/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cargar forma de pago" })).toHaveAttribute("href", "/dashboard/plan/pagar?plan=PRO&periodo=MONTHLY");
    expect(screen.queryByRole("link", { name: "Ver planes" })).not.toBeInTheDocument();
  });

  it("con forma de pago muestra el primer cobro y ofrece cambiar de plan", async () => {
    abrir({ ...prueba, trialEndsAt: enDias(23), paymentMethodOnFile: true, nextCharge: { amount: 15000, date: "2026-12-23" } }, []);
    expect(await screen.findByText("Primer cobro")).toBeInTheDocument();
    expect(screen.getByText("$ 15.000 el 23/12/2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planes" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Cargar forma de pago" })).not.toBeInTheDocument();
  });

  it("cancelar la prueba avisa que termina ahora", async () => {
    abrir({ ...SUB_PRO, status: "TRIALING", trialEndsAt: enDias(23), nextCharge: null, currentPeriodEnd: null }, []);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar plan" }));
    expect(screen.getByRole("group", { name: "¿Cancelar la prueba?" })).toHaveTextContent("termina ahora y vuelve al plan Basic");
    api.cancelar.mockResolvedValue({ ...SUB_BASIC, trialAvailable: false });
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar la prueba" }));
    await waitFor(() => expect(screen.getByText("Plan Basic")).toBeInTheDocument());
  });
});

describe("pago en mora", () => {
  it("avisa que no se pudo cobrar y hasta cuándo hay tiempo", async () => {
    abrir({ ...SUB_PRO, status: "PAST_DUE", pastDueSince: "2026-11-28" }, []);
    expect(await screen.findByText("Pago pendiente")).toBeInTheDocument();
    expect(screen.getByText(/No pudimos cobrar la renovación\. Si no se regulariza antes del 05\/12\/2026/)).toBeInTheDocument();
  });
});

describe("carga", () => {
  it("si falla permite reintentar", async () => {
    api.obtener.mockRejectedValueOnce(new ApiError(500, "boom")).mockResolvedValueOnce(SUB_BASIC);
    api.cobros.mockResolvedValue([]);
    render(<PlanSection />);
    expect(await screen.findByText("No pudimos cargar su plan.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Plan Basic")).toBeInTheDocument();
  });
});
