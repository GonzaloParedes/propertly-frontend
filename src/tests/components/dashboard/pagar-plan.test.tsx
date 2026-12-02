import { render, screen, waitFor, within } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import PagarPlan from "@/components/dashboard/PagarPlan";
import { SUSCRIPCION_CAMBIO, SuscripcionApi, type Suscripcion } from "@/lib/suscripcion";
import { ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import { PLANES_API, SUB_BASIC, SUB_PRO, SUB_ULTRA } from "@/tests/suscripcion-datos";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/dashboard/plan/pagar",
  useSearchParams: () => new URLSearchParams(),
}));

const irAUrl = vi.fn();
vi.mock("@/lib/navegacion", () => ({ irAUrl: (url: string) => irAUrl(url) }));

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { planes: vi.fn(), obtener: vi.fn(), pagar: vi.fn(), cancelar: vi.fn() },
}));

const api = vi.mocked(SuscripcionApi);

vi.mock("@/lib/analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analytics")>()),
  track: vi.fn(),
}));
import { track } from "@/lib/analytics";

/** Basic con la prueba ya usada y 2 de 2 contratos: el checkout cobra de verdad. */
const BASIC_SIN_PRUEBA: Suscripcion = { ...SUB_BASIC, trialAvailable: false, activeContracts: 2 };
const BASIC_CON_PRUEBA: Suscripcion = { ...SUB_BASIC, activeContracts: 2 };

function abrir(suscripcion: Suscripcion = BASIC_CON_PRUEBA, props: React.ComponentProps<typeof PagarPlan> = {}) {
  api.planes.mockResolvedValue(PLANES_API);
  api.obtener.mockResolvedValue(suscripcion);
  render(<PagarPlan {...props} />);
}

const tarjeta = (nombre: string) => within(screen.getByRole("article", { name: nombre }));
const total = () => screen.getByText("Total hoy").parentElement!.querySelector("output")!;
const confirmar = (nombre = "Confirmar y activar") => screen.getByRole("button", { name: nombre });

async function elegir(plan: string, boton: string) {
  await screen.findByRole("heading", { name: "Elija su plan" });
  await userEvent.click(tarjeta(plan).getByRole("button", { name: boton }));
}

beforeEach(() => vi.resetAllMocks());

describe("paso 1: elegir plan", () => {
  it("muestra los tres planes y dice dónde está el propietario", async () => {
    abrir();
    expect(await screen.findByRole("heading", { name: "Elija su plan" })).toBeInTheDocument();
    expect(screen.getByText("Tiene 2 de 2 alquileres activos en el plan Basic.")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.queryByText(/Inmobiliaria|Propietario/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /extra/i })).not.toBeInTheDocument();
  });

  it("en Basic con la prueba disponible: Basic es su plan actual y Pro y Ultra empiezan 30 días gratis", async () => {
    abrir();
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(tarjeta("Basic").getByRole("button", { name: "Su plan actual" })).toBeDisabled();
    expect(tarjeta("Basic").getByText("Su plan")).toBeInTheDocument();
    for (const plan of ["Pro", "Ultra"]) {
      expect(tarjeta(plan).getByRole("button", { name: "Empezar 30 días gratis" })).toBeEnabled();
      expect(tarjeta(plan).getByText("Hoy no se cobra nada.")).toBeInTheDocument();
    }
    expect(screen.getByText(/Pro y Ultra empiezan con 30 días gratis/)).toBeInTheDocument();
  });

  it("el recomendador arranca con los contratos activos que tiene", async () => {
    abrir({ ...BASIC_CON_PRUEBA, plan: "PRO", limit: 10, activeContracts: 9, trialAvailable: false });
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(screen.getByLabelText("¿Cuántos alquileres activos tiene?")).toHaveValue("9");
    expect(screen.getByText("Pro · $15.000 por mes")).toBeInTheDocument();
  });

  it("al límite, el recomendador arranca con uno más y recomienda el plan siguiente", async () => {
    abrir(BASIC_CON_PRUEBA);
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(screen.getByLabelText("¿Cuántos alquileres activos tiene?")).toHaveValue("3");
    expect(screen.getByText("Pro · $15.000 por mes")).toBeInTheDocument();
  });

  it("en Basic sin prueba, Pro y Ultra se eligen y se cobran hoy", async () => {
    abrir(BASIC_SIN_PRUEBA);
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(tarjeta("Pro").getByRole("button", { name: "Elegir Pro" })).toBeInTheDocument();
    expect(tarjeta("Pro").getByText("Se cobra hoy.")).toBeInTheDocument();
    expect(screen.queryByText(/30 días gratis/)).not.toBeInTheDocument();
  });

  it("en Pro: su plan actual con el próximo cobro, Pasar a Ultra y Cambiar a Basic", async () => {
    abrir(SUB_PRO);
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(tarjeta("Pro").getByRole("button", { name: "Su plan actual" })).toBeDisabled();
    expect(tarjeta("Pro").getByText("Próximo cobro: $15.000 el 23/12")).toBeInTheDocument();
    expect(tarjeta("Ultra").getByRole("button", { name: "Pasar a Ultra" })).toBeInTheDocument();
    expect(tarjeta("Ultra").getByText("Se cobra desde hoy.")).toBeInTheDocument();
    expect(tarjeta("Basic").getByRole("button", { name: "Cambiar a Basic" })).toBeInTheDocument();
    expect(tarjeta("Basic").getByText("Al terminar el período pagado.")).toBeInTheDocument();
  });

  it("Cambiar a Basic cancela la renovación y vuelve a Configuración", async () => {
    api.cancelar.mockResolvedValue({ ...SUB_PRO, cancelAtPeriodEnd: true, nextCharge: null });
    const alCambiar = vi.fn();
    window.addEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    try {
      abrir(SUB_PRO);
      await elegir("Basic", "Cambiar a Basic");
      await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
      expect(api.cancelar).toHaveBeenCalledOnce();
      expect(alCambiar).toHaveBeenCalledOnce();
      expect(screen.getByText(/Va a pasar al plan Basic el 23\/12\/2026/)).toBeInTheDocument();
    } finally {
      window.removeEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    }
  });

  it("si cambiar a Basic falla lo dice y no navega", async () => {
    api.cancelar.mockRejectedValue(new ApiError(500, "boom"));
    abrir(SUB_PRO);
    await elegir("Basic", "Cambiar a Basic");
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cambiar de plan");
    expect(push).not.toHaveBeenCalled();
  });

  it("en Ultra el plan actual está marcado y Pro se puede elegir desde el próximo cobro", async () => {
    abrir(SUB_ULTRA);
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(screen.getByText("Tiene 23 alquileres activos en el plan Ultra.")).toBeInTheDocument();
    expect(tarjeta("Ultra").getByRole("button", { name: "Su plan actual" })).toBeDisabled();
    expect(tarjeta("Pro").getByRole("button", { name: "Cambiar a Pro" })).toBeEnabled();
    expect(tarjeta("Pro").getByText("Desde el próximo cobro (23/12).")).toBeInTheDocument();
    expect(screen.queryByText(/Primero cancele/)).not.toBeInTheDocument();
  });

  it("Cambiar a Pro pide confirmación sin pago ni tarjeta y no llama a nada todavía", async () => {
    abrir(SUB_ULTRA);
    await elegir("Pro", "Cambiar a Pro");
    const confirmacion = screen.getByRole("group", { name: "¿Cambiar a Pro?" });
    expect(confirmacion).toHaveTextContent("Sigue con el plan Ultra hasta el 23/12. Desde ahí pasa a Pro por $15.000 por mes. Hoy no se cobra nada.");
    expect(screen.queryByLabelText("Número de tarjeta")).not.toBeInTheDocument();
    expect(api.pagar).not.toHaveBeenCalled();
    await userEvent.click(within(confirmacion).getByRole("button", { name: "No, mantener Ultra" }));
    expect(screen.queryByRole("group", { name: "¿Cambiar a Pro?" })).not.toBeInTheDocument();
  });

  it("confirmar programa el cambio sin token, avisa cuándo pasa y vuelve a Configuración", async () => {
    api.pagar.mockResolvedValue({ ...SUB_ULTRA, scheduledPlan: "PRO", scheduledBillingPeriod: "MONTHLY" });
    const alCambiar = vi.fn();
    window.addEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    try {
      abrir(SUB_ULTRA);
      await elegir("Pro", "Cambiar a Pro");
      await userEvent.click(screen.getByRole("button", { name: "Sí, cambiar a Pro" }));
      await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
      expect(api.pagar).toHaveBeenCalledWith({ plan: "PRO", billingPeriod: "MONTHLY" });
      expect(alCambiar).toHaveBeenCalledOnce();
      expect(screen.getByText("Su plan pasa a Pro el 23/12.")).toBeInTheDocument();
    } finally {
      window.removeEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    }
  });

  it("si programar el cambio falla lo dice dentro de la página y no navega", async () => {
    api.pagar.mockRejectedValue(new ApiError(500, "boom"));
    abrir(SUB_ULTRA);
    await elegir("Pro", "Cambiar a Pro");
    await userEvent.click(screen.getByRole("button", { name: "Sí, cambiar a Pro" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos programar el cambio");
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("group", { name: "¿Cambiar a Pro?" })).toBeInTheDocument();
  });

  it("con un cambio programado, la tarjeta de destino dice «Programado para el dd/mm» y la actual sigue siendo Su plan actual", async () => {
    abrir({ ...SUB_ULTRA, scheduledPlan: "PRO", scheduledBillingPeriod: "MONTHLY", nextCharge: { amount: 15000, date: "2026-12-23" } });
    await screen.findByRole("heading", { name: "Elija su plan" });
    expect(tarjeta("Pro").getByRole("button", { name: "Programado para el 23/12" })).toBeDisabled();
    expect(tarjeta("Ultra").getByRole("button", { name: "Su plan actual" })).toBeDisabled();
    expect(tarjeta("Ultra").getByText("Próximo cobro: $15.000 el 23/12")).toBeInTheDocument();
  });

  it("en prueba sin forma de pago, el plan actual ofrece cargarla", async () => {
    abrir({ ...SUB_PRO, status: "TRIALING", trialEndsAt: "2026-12-30", paymentMethodOnFile: false, nextCharge: null });
    await elegir("Pro", "Cargar forma de pago");
    expect(await screen.findByRole("heading", { name: "Confirmar su plan" })).toBeInTheDocument();
    expect(confirmar("Confirmar")).toBeInTheDocument();
  });

  it("si la suscripción no se pudo leer, igual muestra los planes", async () => {
    api.planes.mockResolvedValue(PLANES_API);
    api.obtener.mockRejectedValue(new ApiError(500, "boom"));
    render(<PagarPlan />);
    expect(await screen.findByRole("heading", { name: "Elija su plan" })).toBeInTheDocument();
    expect(tarjeta("Basic").getByRole("button", { name: "Elegir Basic" })).toBeDisabled();
  });
});

describe("paso 2: checkout simulado", () => {
  it("muestra el aviso de pago de prueba y no manda datos de tarjeta", async () => {
    api.pagar.mockResolvedValue(SUB_PRO);
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    expect(await screen.findByRole("note")).toHaveTextContent("Pago de prueba: no se cobra nada.");
    expect(screen.getByRole("heading", { name: "Plan Pro · Mensual" })).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 15.000");
    expect(screen.getByText(/sólo ilustrativos: no se envían ni se guardan/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Número de tarjeta"));
    await userEvent.type(screen.getByLabelText("Número de tarjeta"), "5031 7557 3453 0604");
    await userEvent.click(confirmar());
    await waitFor(() => expect(api.pagar).toHaveBeenCalled());
    expect(JSON.stringify(api.pagar.mock.calls[0])).not.toMatch(/5031|4242|tarjeta|card/i);
  });

  it("el período elegido en las tarjetas llega al checkout: Ultra anual", async () => {
    api.pagar.mockResolvedValue({ ...SUB_ULTRA, billingPeriod: "YEARLY" });
    abrir(BASIC_SIN_PRUEBA);
    await screen.findByRole("heading", { name: "Elija su plan" });
    await userEvent.click(screen.getByRole("button", { name: /Anual/ }));
    await userEvent.click(tarjeta("Ultra").getByRole("button", { name: "Elegir Ultra" }));
    expect(await screen.findByRole("heading", { name: "Plan Ultra · Anual" })).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 250.000");
    await userEvent.click(confirmar());
    await waitFor(() => expect(api.pagar).toHaveBeenCalledWith({ plan: "ULTRA", billingPeriod: "YEARLY", paymentMethodToken: "mock_ok" }));
  });

  it("Ultra cuenta los contratos de más al momento: con 23 son 3 a $5.000 y el total $40.000", async () => {
    abrir({ ...BASIC_SIN_PRUEBA, activeContracts: 23 });
    await elegir("Ultra", "Elegir Ultra");
    expect(await screen.findByText("3 contratos de más a $ 5.000")).toBeInTheDocument();
    expect(screen.getByText("20 incluidos, sin tope")).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 40.000");
  });

  it("con la prueba disponible no cobra hoy y el primer cobro es dentro de 30 días", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-30T15:00:00Z"));
    try {
      abrir();
      await elegir("Pro", "Empezar 30 días gratis");
      expect(await screen.findByText("Hoy no se cobra nada")).toBeInTheDocument();
      expect(screen.getByText("$ 15.000 el 30/12/2026")).toBeInTheDocument();
      expect(screen.queryByText("Total hoy")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Empezar la prueba" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("durante la prueba no cobra hoy y muestra el primer cobro al terminar", async () => {
    abrir({ ...SUB_PRO, status: "TRIALING", trialEndsAt: "2026-12-20", nextCharge: null, activeContracts: 12 });
    await elegir("Ultra", "Pasar a Ultra");
    expect(await screen.findByText("Hoy no se cobra nada")).toBeInTheDocument();
    expect(screen.getByText("$ 25.000 el 20/12/2026")).toBeInTheDocument();
    expect(screen.getByText(/conserva los días que le quedan/)).toBeInTheDocument();
    expect(confirmar("Confirmar")).toBeInTheDocument();
  });

  it("empezar la prueba avisa que está activa y cuándo es el primer cobro, y vuelve a Configuración", async () => {
    api.pagar.mockResolvedValue({ ...SUB_PRO, status: "TRIALING", trialEndsAt: "2026-12-30", nextCharge: { amount: 15000, date: "2026-12-30" } });
    const alCambiar = vi.fn();
    window.addEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    try {
      abrir();
      await elegir("Pro", "Empezar 30 días gratis");
      await userEvent.click(await screen.findByRole("button", { name: "Empezar la prueba" }));
      await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
      expect(api.pagar).toHaveBeenCalledWith({ plan: "PRO", billingPeriod: "MONTHLY", paymentMethodToken: "mock_ok" });
      expect(alCambiar).toHaveBeenCalledOnce();
      expect(screen.getByText(/Su prueba del plan Pro está activa.*primer cobro, de \$ 15\.000, es el 30\/12\/2026/)).toBeInTheDocument();
    } finally {
      window.removeEventListener(SUSCRIPCION_CAMBIO, alCambiar);
    }
  });

  it("aprobado: toast con el plan nuevo y vuelta a Configuración", async () => {
    api.pagar.mockResolvedValue(SUB_PRO);
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
    expect(screen.getByText(/ya tiene el plan Pro, con hasta 10 contratos activos/)).toBeInTheDocument();
  });

  it("Ultra aprobado dice que no tiene tope", async () => {
    api.pagar.mockResolvedValue(SUB_ULTRA);
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Ultra", "Elegir Ultra");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    expect(await screen.findByText(/ya tiene el plan Ultra, sin tope de contratos activos/)).toBeInTheDocument();
  });

  it("simular pago rechazado: manda mock_decline, muestra el error y deja el formulario como estaba", async () => {
    api.pagar.mockRejectedValue(new ApiError(402, "declined", ERROR.PAYMENT_DECLINED));
    abrir(BASIC_SIN_PRUEBA);
    await screen.findByRole("heading", { name: "Elija su plan" });
    await userEvent.click(screen.getByRole("button", { name: /Anual/ }));
    await userEvent.click(tarjeta("Pro").getByRole("button", { name: "Elegir Pro" }));
    await userEvent.click(await screen.findByRole("switch", { name: "Simular pago rechazado" }));
    await userEvent.click(confirmar());

    expect(await screen.findByRole("alert")).toHaveTextContent("Se rechazó el pago");
    expect(api.pagar).toHaveBeenCalledWith({ plan: "PRO", billingPeriod: "YEARLY", paymentMethodToken: "mock_decline" });
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Plan Pro · Anual" })).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 150.000");
    expect(screen.getByRole("switch", { name: "Simular pago rechazado" })).toBeChecked();
    expect(confirmar()).toBeEnabled();
  });

  it("otro error no muestra texto técnico y deja reintentar", async () => {
    api.pagar.mockRejectedValue(new ApiError(500, "NullPointerException"));
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("No se cobró nada");
    expect(alerta).not.toHaveTextContent("NullPointer");
    expect(confirmar()).toBeEnabled();
  });

  it("un plan no disponible se explica y no navega", async () => {
    api.pagar.mockRejectedValue(new ApiError(409, "x", ERROR.PLAN_NOT_AVAILABLE));
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("todavía no está disponible");
    expect(push).not.toHaveBeenCalled();
  });

  it("mientras confirma no se puede tocar nada", async () => {
    api.pagar.mockReturnValue(new Promise(() => {}));
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    expect(screen.getByRole("button", { name: "Confirmando…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Volver a los planes" })).toBeDisabled();
  });

  it("Volver a los planes regresa al selector", async () => {
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Volver a los planes" }));
    expect(await screen.findByRole("heading", { name: "Elija su plan" })).toBeInTheDocument();
  });

  it("con ?plan= salta directo al checkout de ese plan y período", async () => {
    abrir(SUB_PRO, { planInicial: "ULTRA", periodoInicial: "YEARLY" });
    expect(await screen.findByRole("heading", { name: "Plan Ultra · Anual" })).toBeInTheDocument();
  });

  it("un ?plan= desconocido se ignora y muestra el selector", async () => {
    abrir(SUB_PRO, { planInicial: "OWNER" });
    expect(await screen.findByRole("heading", { name: "Elija su plan" })).toBeInTheDocument();
  });
});

describe("con Mercado Pago (facturación real)", () => {
  const REAL: Suscripcion = { ...BASIC_SIN_PRUEBA, simulatedBilling: false };

  it("el checkout muestra el resumen y «Continuar a Mercado Pago», sin tarjeta ni pago rechazado ni aviso de prueba", async () => {
    abrir(REAL);
    await elegir("Pro", "Elegir Pro");
    expect(await screen.findByRole("heading", { name: "Plan Pro · Mensual" })).toBeInTheDocument();
    expect(total()).toHaveTextContent("$ 15.000");
    expect(screen.getByRole("button", { name: "Continuar a Mercado Pago" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Número de tarjeta")).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Simular pago rechazado" })).not.toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(screen.getByText(/terminar el pago en Mercado Pago/)).toBeInTheDocument();
  });

  it("antes de la prueba dice que hoy no se cobra nada y cuándo es el primer cobro", async () => {
    abrir({ ...REAL, trialAvailable: true });
    await elegir("Pro", "Empezar 30 días gratis");
    expect(await screen.findByText("Hoy no se cobra nada")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar a Mercado Pago" })).toBeInTheDocument();
  });

  it("al confirmar manda el plan y el período sin token, y va a la página de Mercado Pago", async () => {
    api.pagar.mockResolvedValue({ ...REAL, status: "PENDING_PAYMENT", redirectUrl: "https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=abc" });
    abrir(REAL);
    await elegir("Ultra", "Elegir Ultra");
    await userEvent.click(await screen.findByRole("button", { name: "Continuar a Mercado Pago" }));
    await waitFor(() => expect(irAUrl).toHaveBeenCalledWith("https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=abc"));
    expect(api.pagar).toHaveBeenCalledWith({ plan: "ULTRA", billingPeriod: "MONTHLY" });
    expect(push).not.toHaveBeenCalled();
  });

  it("sin redirectUrl sigue el flujo de siempre", async () => {
    api.pagar.mockResolvedValue(SUB_PRO);
    abrir(REAL);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Continuar a Mercado Pago" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/configuracion#plan"));
    expect(irAUrl).not.toHaveBeenCalled();
  });

  it("si el backend rechaza el pedido lo dice y deja reintentar", async () => {
    api.pagar.mockRejectedValue(new ApiError(502, "mp down"));
    abrir(REAL);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Continuar a Mercado Pago" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se cobró nada");
    expect(screen.getByRole("button", { name: "Continuar a Mercado Pago" })).toBeEnabled();
  });
});

describe("carga", () => {
  it("si fallan los planes, lo dice y permite reintentar", async () => {
    api.planes.mockRejectedValueOnce(new ApiError(500, "boom")).mockResolvedValueOnce(PLANES_API);
    api.obtener.mockResolvedValue(BASIC_SIN_PRUEBA);
    render(<PagarPlan />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar los planes");
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Elija su plan" })).toBeInTheDocument();
  });

  it("vuelve a Configuración con un enlace", async () => {
    abrir();
    expect(await screen.findByRole("link", { name: "Volver a Configuración" })).toHaveAttribute("href", "/dashboard/configuracion#plan");
  });
});

describe("analítica (ALQ-249)", () => {
  it("Ultra anual: registra subscription_started con plan y período, y activated si queda activo", async () => {
    api.pagar.mockResolvedValue({ ...SUB_ULTRA, billingPeriod: "YEARLY" });
    abrir(BASIC_SIN_PRUEBA);
    await screen.findByRole("heading", { name: "Elija su plan" });
    await userEvent.click(screen.getByRole("button", { name: /Anual/ }));
    await userEvent.click(tarjeta("Ultra").getByRole("button", { name: "Elegir Ultra" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(track).toHaveBeenCalledWith("subscription_started", { plan: "ULTRA", billing_period: "YEARLY" });
    expect(track).toHaveBeenCalledWith("subscription_activated", { plan: "ULTRA", billing_period: "YEARLY" });
    // Ni montos ni nada del medio de pago.
    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toMatch(/\d{4,}|mock_ok|tarjeta/);
  });

  it("con Mercado Pago sólo registra started (la activación llega al volver)", async () => {
    api.pagar.mockResolvedValue({ ...BASIC_SIN_PRUEBA, simulatedBilling: false, status: "PENDING_PAYMENT", redirectUrl: "https://www.mercadopago.com.ar/x" });
    abrir({ ...BASIC_SIN_PRUEBA, simulatedBilling: false });
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Continuar a Mercado Pago" }));
    await waitFor(() => expect(irAUrl).toHaveBeenCalled());
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("subscription_started", { plan: "PRO", billing_period: "MONTHLY" });
  });

  it("un pago rechazado no registra nada", async () => {
    api.pagar.mockRejectedValue(new ApiError(402, "x", ERROR.PAYMENT_DECLINED));
    abrir(BASIC_SIN_PRUEBA);
    await elegir("Pro", "Elegir Pro");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y activar" }));
    await screen.findByRole("alert");
    expect(track).not.toHaveBeenCalled();
  });
});
