import { useState } from "react";
import { render, screen, waitFor } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import OwnerWorkspace from "@/components/dashboard/OwnerWorkspace";
import { ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import { SuscripcionApi } from "@/lib/suscripcion";
import { SUB_BASIC, SUB_PRO } from "@/tests/suscripcion-datos";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

// El asistente real tiene sus propios tests. Éste es un doble con un campo (el «borrador») y un botón
// que termina como si el backend hubiera rechazado el alta por el límite del plan.
vi.mock("@/components/dashboard/CreationWizard", () => ({
  default: function AsistenteFalso({ onLimiteDeContratos }: { onLimiteDeContratos?: (err: ApiError) => void }) {
    const [texto, setTexto] = useState("");
    return <section aria-label="Asistente de nuevo contrato">
      <input aria-label="Alquiler" value={texto} onChange={(event) => setTexto(event.target.value)} />
      <button type="button" onClick={() => onLimiteDeContratos?.(new ApiError(409, "limit", ERROR.PLAN_ACTIVE_CONTRACT_LIMIT_REACHED, null, { limit: 2, current: 2, plan: "FREE" }))}>Crear contrato</button>
    </section>;
  },
}));

vi.mock("@/lib/backend-client", () => ({
  AlquiaBackendClient: {
    tenants: { list: vi.fn() },
    contracts: { list: vi.fn() },
    properties: { list: vi.fn() },
    invoices: { list: vi.fn() },
    preInvoices: { list: vi.fn() },
    contractDrafts: { list: vi.fn() },
    propertyDrafts: { list: vi.fn() },
    contractImports: { quota: vi.fn() },
  },
}));

vi.mock("@/lib/suscripcion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/suscripcion")>()),
  SuscripcionApi: { obtener: vi.fn(), iniciarPrueba: vi.fn() },
}));

import { AlquiaBackendClient } from "@/lib/backend-client";
const obtener = vi.mocked(SuscripcionApi.obtener);
const iniciarPrueba = vi.mocked(SuscripcionApi.iniciarPrueba);
const borradores = vi.mocked(AlquiaBackendClient.contractDrafts.list);

const AL_LIMITE = { ...SUB_BASIC, activeContracts: 2 };
const EN_PRUEBA = { ...SUB_PRO, status: "TRIALING" as const, trialEndsAt: "2026-12-30", activeContracts: 2, limit: 10, nextCharge: null };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(AlquiaBackendClient.contracts.list).mockResolvedValue([]);
  borradores.mockResolvedValue([]);
});

async function abrir() {
  render(<OwnerWorkspace initialView="contratos" />);
  await userEvent.click(await screen.findByRole("button", { name: "Nuevo contrato" }));
}

const asistente = () => screen.queryByRole("region", { name: "Asistente de nuevo contrato" });

describe("«Nuevo contrato» con el plan al límite", () => {
  it("abre el cartel en lugar del asistente", async () => {
    obtener.mockResolvedValue(AL_LIMITE);
    await abrir();
    expect(await screen.findByRole("dialog", { name: "Llegó al límite de su plan" })).toBeInTheDocument();
    expect(asistente()).not.toBeInTheDocument();
    expect(screen.getByText(/El plan Basic incluye 2 contratos activos/)).toBeInTheDocument();
  });

  it("con contratos que caben abre el asistente", async () => {
    obtener.mockResolvedValue(SUB_BASIC);
    await abrir();
    expect(await screen.findByRole("region", { name: "Asistente de nuevo contrato" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("si no se puede leer la suscripción, deja crear igual", async () => {
    obtener.mockRejectedValue(new ApiError(500, "boom"));
    await abrir();
    expect(await screen.findByRole("region", { name: "Asistente de nuevo contrato" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("al límite pasa por delante de los borradores guardados", async () => {
    obtener.mockResolvedValue(AL_LIMITE);
    render(<OwnerWorkspace initialView="contratos" />);
    const nuevo = await screen.findByRole("button", { name: "Nuevo contrato" });
    // La lista de Contratos ya leyó los borradores al cargar; lo que importa es que el clic no los ofrezca.
    borradores.mockClear();
    await userEvent.click(nuevo);
    await screen.findByRole("dialog", { name: "Llegó al límite de su plan" });
    expect(borradores).not.toHaveBeenCalled();
  });

  it("empezar la prueba cierra el cartel y abre el asistente", async () => {
    obtener.mockResolvedValue(AL_LIMITE);
    iniciarPrueba.mockResolvedValue(EN_PRUEBA);
    await abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Probar Pro 30 días gratis" }));

    expect(await screen.findByRole("region", { name: "Asistente de nuevo contrato" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(iniciarPrueba).toHaveBeenCalledOnce();
    expect(screen.getByText(/Empezó su prueba de 30 días del plan Pro\. Puede tener hasta 10 contratos activos\./)).toBeInTheDocument();
  });

  it("sin prueba disponible, el cartel lleva a los planes", async () => {
    obtener.mockResolvedValue({ ...AL_LIMITE, trialAvailable: false });
    await abrir();
    expect(await screen.findByRole("link", { name: "Ver planes" })).toHaveAttribute("href", "/dashboard/plan/pagar");
    expect(screen.queryByRole("button", { name: "Probar Pro 30 días gratis" })).not.toBeInTheDocument();
  });

  it("cerrar el cartel no abre nada", async () => {
    obtener.mockResolvedValue(AL_LIMITE);
    await abrir();
    await userEvent.click((await screen.findAllByRole("button", { name: "Cerrar" }))[0]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(asistente()).not.toBeInTheDocument();
  });
});

describe("rechazo del backend al final del asistente", () => {
  it("abre el cartel encima y conserva lo cargado", async () => {
    obtener.mockResolvedValueOnce(SUB_BASIC).mockResolvedValue(AL_LIMITE);
    await abrir();
    await userEvent.type(await screen.findByLabelText("Alquiler"), "450000");
    await userEvent.click(screen.getByRole("button", { name: "Crear contrato" }));

    expect(await screen.findByRole("dialog", { name: "Llegó al límite de su plan" })).toBeInTheDocument();
    expect(screen.getByLabelText("Alquiler")).toHaveValue("450000");
  });

  it("si la prueba se inicia desde ahí, el cartel se va y el asistente sigue con lo suyo", async () => {
    obtener.mockResolvedValueOnce(SUB_BASIC).mockResolvedValue(AL_LIMITE);
    iniciarPrueba.mockResolvedValue(EN_PRUEBA);
    await abrir();
    await userEvent.type(await screen.findByLabelText("Alquiler"), "450000");
    await userEvent.click(screen.getByRole("button", { name: "Crear contrato" }));
    await userEvent.click(await screen.findByRole("button", { name: "Probar Pro 30 días gratis" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Alquiler")).toHaveValue("450000");
    expect(screen.getByText(/Ya puede terminar de cargar el contrato/)).toBeInTheDocument();
  });

  it("si la suscripción no se puede leer, igual abre el cartel con lo que dijo el backend", async () => {
    obtener.mockResolvedValueOnce(SUB_BASIC).mockRejectedValue(new ApiError(500, "boom"));
    await abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Crear contrato" }));

    expect(await screen.findByText(/El plan Basic incluye 2 contratos activos/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Probar Pro 30 días gratis" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planes" })).toBeInTheDocument();
  });
});
