import { act, render, screen } from "@/tests/render";
import RetornoDePago, { ESPERA_ENTRE_LECTURAS_MS, LECTURAS_MAXIMAS } from "@/components/dashboard/RetornoDePago";
import { ApiError } from "@/lib/api";
import { SUSCRIPCION_CAMBIO, SuscripcionApi } from "@/lib/suscripcion";
import { SUB_BASIC, SUB_PRO, SUB_ULTRA } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { obtener: vi.fn() },
}));

const obtener = vi.mocked(SuscripcionApi.obtener);
const PENDIENTE = { ...SUB_BASIC, status: "PENDING_PAYMENT" as const, simulatedBilling: false };

vi.mock("@/lib/analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analytics")>()),
  track: vi.fn(),
}));
import { track } from "@/lib/analytics";

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

async function esperar(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

describe("retorno de Mercado Pago", () => {
  it("con el plan ya activo lo dice y enlaza a Configuración › Plan", async () => {
    obtener.mockResolvedValue({ ...SUB_PRO, simulatedBilling: false });
    const alCambiar = vi.fn();
    window.addEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    try {
      render(<RetornoDePago />);
      await esperar(0);
      expect(screen.getByText("Listo, su plan Pro está activo.")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Configuración › Plan/ })).toHaveAttribute("href", "/dashboard/configuracion#plan");
      expect(alCambiar).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    }
  });

  it("Ultra se dice sin tope", async () => {
    obtener.mockResolvedValue(SUB_ULTRA);
    render(<RetornoDePago />);
    await esperar(0);
    expect(screen.getByText("Listo, su plan Ultra está activo.")).toBeInTheDocument();
    expect(screen.getByText(/los contratos que necesite/)).toBeInTheDocument();
  });

  it("una prueba activa también cuenta como plan activo", async () => {
    obtener.mockResolvedValue({ ...SUB_PRO, status: "TRIALING" });
    render(<RetornoDePago />);
    await esperar(0);
    expect(screen.getByText("Listo, su plan Pro está activo.")).toBeInTheDocument();
  });

  it("si todavía está pendiente vuelve a leer y se activa cuando llega la confirmación", async () => {
    obtener.mockResolvedValueOnce(PENDIENTE).mockResolvedValueOnce(PENDIENTE).mockResolvedValue(SUB_PRO);
    render(<RetornoDePago />);
    await esperar(0);
    expect(screen.getByText("Confirmando su pago…")).toBeInTheDocument();
    await esperar(ESPERA_ENTRE_LECTURAS_MS);
    await esperar(ESPERA_ENTRE_LECTURAS_MS);
    expect(obtener).toHaveBeenCalledTimes(3);
    expect(screen.getByText("Listo, su plan Pro está activo.")).toBeInTheDocument();
  });

  it("si nunca se confirma, lee unas veces y avisa que le llega un correo", async () => {
    obtener.mockResolvedValue(PENDIENTE);
    render(<RetornoDePago />);
    await esperar(ESPERA_ENTRE_LECTURAS_MS * LECTURAS_MAXIMAS);
    expect(obtener).toHaveBeenCalledTimes(LECTURAS_MAXIMAS);
    expect(screen.getByText("Mercado Pago todavía no confirmó el pago. Le avisamos por correo cuando se acredite.")).toBeInTheDocument();
    await esperar(ESPERA_ENTRE_LECTURAS_MS * 3);
    expect(obtener).toHaveBeenCalledTimes(LECTURAS_MAXIMAS);
  });

  it("si el pago no se autorizó, lo dice y lleva de vuelta a los planes", async () => {
    obtener.mockResolvedValue({ ...SUB_BASIC, simulatedBilling: false });
    render(<RetornoDePago />);
    await esperar(0);
    expect(screen.getByRole("alert")).toHaveTextContent("No se autorizó el pago");
    expect(screen.getByRole("link", { name: "Volver a los planes" })).toHaveAttribute("href", "/dashboard/plan/pagar");
  });

  it("si la suscripción no se puede leer, permite reintentar", async () => {
    obtener.mockRejectedValueOnce(new ApiError(500, "boom")).mockResolvedValue(SUB_PRO);
    render(<RetornoDePago />);
    await esperar(0);
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos leer su plan");
    await act(async () => { screen.getByRole("button", { name: "Reintentar" }).click(); });
    await esperar(0);
    expect(screen.getByText("Listo, su plan Pro está activo.")).toBeInTheDocument();
  });

  it("no mira la URL: el resultado sale siempre de la suscripción", async () => {
    window.history.pushState({}, "", "/dashboard/plan/retorno?status=approved&preapproval_id=x");
    obtener.mockResolvedValue({ ...SUB_BASIC, simulatedBilling: false });
    render(<RetornoDePago />);
    await esperar(0);
    expect(screen.queryByText(/está activo/)).not.toBeInTheDocument();
    window.history.pushState({}, "", "/");
  });
});

describe("analítica (ALQ-249)", () => {
  it("registra subscription_activated con plan y período cuando se confirma el pago", async () => {
    obtener.mockResolvedValue({ ...SUB_PRO, billingPeriod: "YEARLY", simulatedBilling: false });
    render(<RetornoDePago />);
    await esperar(0);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("subscription_activated", { plan: "PRO", billing_period: "YEARLY" });
  });

  it("no registra nada mientras el pago está pendiente ni si no se autorizó", async () => {
    obtener.mockResolvedValue(PENDIENTE);
    render(<RetornoDePago />);
    await esperar(0);
    await esperar(ESPERA_ENTRE_LECTURAS_MS * LECTURAS_MAXIMAS);
    expect(track).not.toHaveBeenCalled();
  });
});
