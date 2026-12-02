import { render, screen, waitFor } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import LimiteDeContratos, { type DatosDelLimite } from "@/components/dashboard/LimiteDeContratos";
import { ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import { SuscripcionApi } from "@/lib/suscripcion";
import { SUB_PRO } from "@/tests/suscripcion-datos";

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { iniciarPrueba: vi.fn() },
}));

const iniciarPrueba = vi.mocked(SuscripcionApi.iniciarPrueba);

vi.mock("@/lib/analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analytics")>()),
  track: vi.fn(),
}));
import { track } from "@/lib/analytics";
const BASIC_AL_LIMITE: DatosDelLimite = { plan: "BASIC", limite: 2, activos: 2, trialAvailable: true };

function abrir(datos: DatosDelLimite = BASIC_AL_LIMITE) {
  const onPruebaIniciada = vi.fn();
  const onClose = vi.fn();
  render(<LimiteDeContratos datos={datos} onPruebaIniciada={onPruebaIniciada} onClose={onClose} />);
  return { onPruebaIniciada, onClose };
}

beforeEach(() => vi.resetAllMocks());

describe("cartel de límite de contratos", () => {
  it("dice cuántos contratos incluye el plan y cuántos usa", () => {
    abrir();
    expect(screen.getByRole("heading", { name: "Llegó al límite de su plan" })).toBeInTheDocument();
    expect(screen.getByText(/El plan Basic incluye 2 contratos activos\./)).toBeInTheDocument();
    expect(screen.getByText("2 de 2")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Contratos activos" })).toHaveAttribute("aria-valuenow", "2");
  });

  it("con la prueba disponible menciona Pro o Ultra", () => {
    abrir();
    expect(screen.getByText(/pruebe Pro o Ultra 30 días sin cargo/)).toBeInTheDocument();
  });

  it("con la prueba disponible ofrece probar 30 días gratis y ver planes", () => {
    abrir();
    expect(screen.getByRole("button", { name: "Probar Pro 30 días gratis" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planes" })).toHaveAttribute("href", "/dashboard/plan/pagar");
  });

  it("sin prueba disponible sólo ofrece ver planes", () => {
    abrir({ ...BASIC_AL_LIMITE, trialAvailable: false });
    expect(screen.queryByRole("button", { name: "Probar Pro 30 días gratis" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planes" })).toBeInTheDocument();
  });

  it("en el plan Pro sugiere pasar a Ultra", () => {
    abrir({ plan: "PRO", limite: 10, activos: 10, trialAvailable: false });
    expect(screen.getByText(/El plan Pro incluye 10 contratos activos\. .*Ultra: incluye 20 y no tiene tope/)).toBeInTheDocument();
  });

  it("al empezar la prueba lo avisa para que el panel siga con el contrato", async () => {
    const nueva = { ...SUB_PRO, status: "TRIALING" as const };
    iniciarPrueba.mockResolvedValue(nueva);
    const { onPruebaIniciada } = abrir();
    await userEvent.click(screen.getByRole("button", { name: "Probar Pro 30 días gratis" }));
    expect(iniciarPrueba).toHaveBeenCalledWith("PRO");
    await waitFor(() => expect(onPruebaIniciada).toHaveBeenCalledWith(nueva));
  });

  it("si la prueba ya se usó lo dice, deja de ofrecerla y mantiene Ver planes", async () => {
    iniciarPrueba.mockRejectedValue(new ApiError(409, "x", ERROR.TRIAL_NOT_AVAILABLE));
    const { onPruebaIniciada } = abrir();
    await userEvent.click(screen.getByRole("button", { name: "Probar Pro 30 días gratis" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ya usó la prueba gratis");
    expect(screen.queryByRole("button", { name: "Probar Pro 30 días gratis" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planes" })).toBeInTheDocument();
    expect(onPruebaIniciada).not.toHaveBeenCalled();
  });

  it("si la prueba falla por otra causa deja reintentar", async () => {
    iniciarPrueba.mockRejectedValue(new ApiError(500, "boom"));
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Probar Pro 30 días gratis" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos");
    expect(screen.getByRole("button", { name: "Probar Pro 30 días gratis" })).toBeEnabled();
  });
});

describe("foco", () => {
  it("al abrirse toma el foco la acción principal", () => {
    abrir();
    expect(screen.getByRole("button", { name: "Probar Pro 30 días gratis" })).toHaveFocus();
  });

  it("sin prueba, la acción principal es Ver planes", () => {
    abrir({ ...BASIC_AL_LIMITE, trialAvailable: false });
    expect(screen.getByRole("link", { name: "Ver planes" })).toHaveFocus();
  });

  it("Escape lo cierra", async () => {
    const { onClose } = abrir();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("Tab no saca el foco del cartel", async () => {
    abrir();
    const cartel = screen.getByRole("dialog");
    for (let i = 0; i < 8; i += 1) {
      await userEvent.tab();
      expect(cartel).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("al cerrarse devuelve el foco a lo que lo abrió", () => {
    const disparador = document.createElement("button");
    document.body.append(disparador);
    disparador.focus();
    const { unmount } = render(<LimiteDeContratos datos={BASIC_AL_LIMITE} onPruebaIniciada={vi.fn()} onClose={vi.fn()} />);
    unmount();
    expect(disparador).toHaveFocus();
    disparador.remove();
  });
});

describe("analítica (ALQ-249)", () => {
  it("al empezar la prueba registra subscription_started con plan y trial, nada más", async () => {
    iniciarPrueba.mockResolvedValue({ ...SUB_PRO, status: "TRIALING" as const });
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Probar Pro 30 días gratis" }));
    await waitFor(() => expect(track).toHaveBeenCalledWith("subscription_started", { plan: "PRO", trial: true }));
  });

  it("si la prueba falla no registra nada", async () => {
    iniciarPrueba.mockRejectedValue(new ApiError(500, "boom"));
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Probar Pro 30 días gratis" }));
    await screen.findByRole("alert");
    expect(track).not.toHaveBeenCalled();
  });
});
