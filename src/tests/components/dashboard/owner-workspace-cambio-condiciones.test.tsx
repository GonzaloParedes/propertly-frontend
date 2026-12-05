import { render, screen, waitFor, within } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import OwnerWorkspace from "@/components/dashboard/OwnerWorkspace";
import { ApiError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import type { ContractResponse } from "@/lib/backend-types";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

vi.mock("@/lib/backend-client", () => ({
  AlquiaBackendClient: {
    tenants: { list: vi.fn() },
    properties: { list: vi.fn(), archive: vi.fn() },
    invoices: { list: vi.fn() },
    contracts: {
      list: vi.fn(),
      get: vi.fn(),
      rentIncrements: vi.fn(),
      getTenantAccess: vi.fn(),
      scheduleSchemaChange: vi.fn(),
      rescheduleSchemaChange: vi.fn(),
      discardScheduledSchemaChange: vi.fn(),
      terminate: vi.fn(),
    },
  },
}));

import { AlquiaBackendClient } from "@/lib/backend-client";
const mockList = vi.mocked(AlquiaBackendClient.contracts.list);
const mockGet = vi.mocked(AlquiaBackendClient.contracts.get);
const mockIncrements = vi.mocked(AlquiaBackendClient.contracts.rentIncrements);
const mockSchedule = vi.mocked(AlquiaBackendClient.contracts.scheduleSchemaChange);
const mockReschedule = vi.mocked(AlquiaBackendClient.contracts.rescheduleSchemaChange);
const mockDiscard = vi.mocked(AlquiaBackendClient.contracts.discardScheduledSchemaChange);
const mockTerminate = vi.mocked(AlquiaBackendClient.contracts.terminate);

function contrato(over: Partial<ContractResponse> = {}): ContractResponse {
  return {
    id: 100,
    property: {
      id: 10,
      street: "Av. Rivadavia",
      number: "2340",
      floorUnit: "5.º A",
      city: "CABA",
      province: "CABA",
      latitude: -34.6037, longitude: -58.3816, category: "APARTMENT",
    },
    tenant: {
      id: 1,
      firstName: "Jorge",
      lastName: "Paletta",
      taxId: "20224567899",
      email: "jorge@ejemplo.com",
      phoneNumber: "+5491144552210",
    },
    initialRentAmount: 400000,
    startDate: "2025-03-01",
    termMonths: 36,
    dueDay: 10,
    endDate: "2099-12-31",
    status: "ACTIVE",
    incrementMethod: "FIXED_PERCENTAGE",
    incrementFrequencyMonths: 3,
    incrementValue: 8,
    currentRent: 478691,
    tenantNotificationsEnabled: true,
    ...over,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mockIncrements.mockResolvedValue([]);
});

async function abrir(c: ContractResponse, sucesor?: ContractResponse) {
  mockList.mockResolvedValue(sucesor ? [c, sucesor] : [c]);
  mockGet.mockImplementation(async (id) => (sucesor && id === sucesor.id ? sucesor : c));
  render(<OwnerWorkspace initialView="contratos" />);
  await userEvent.click(await screen.findByRole("button", { name: /Av\. Rivadavia/ }));
  await screen.findByText(/Contrato con Jorge Paletta/);
}

describe("cambiar condiciones · acción", () => {
  it("se ofrece en un contrato vigente sin cambio programado", async () => {
    await abrir(contrato());
    expect(screen.getByRole("button", { name: "Cambiar condiciones" })).toBeInTheDocument();
  });

  it("no se ofrece en un contrato que ya no rige", async () => {
    mockList.mockResolvedValue([contrato({ status: "TERMINATED" })]);
    mockGet.mockResolvedValue(contrato({ status: "TERMINATED" }));
    render(<OwnerWorkspace initialView="contratos" />);
    await userEvent.click(await screen.findByRole("button", { name: "Filtros" }));
    await userEvent.click(screen.getByRole("button", { name: /Finalizados/ }));
    await userEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    await userEvent.click(await screen.findByRole("button", { name: /Av\. Rivadavia/ }));
    await screen.findByText(/Contrato con Jorge Paletta/);
    expect(screen.queryByRole("button", { name: "Cambiar condiciones" })).not.toBeInTheDocument();
  });
});

describe("cambiar condiciones · programar", () => {
  async function hastaLaRevision() {
    await abrir(contrato());
    await userEvent.click(screen.getByRole("button", { name: "Cambiar condiciones" }));
    const alquiler = await screen.findByLabelText("Nuevo alquiler mensual");
    await userEvent.clear(alquiler);
    await userEvent.type(alquiler, "700000");
    await userEvent.click(screen.getByRole("button", { name: "Revisar cambio" }));
  }

  it("parte de las condiciones actuales", async () => {
    await abrir(contrato());
    await userEvent.click(screen.getByRole("button", { name: "Cambiar condiciones" }));
    expect(await screen.findByLabelText("Nuevo alquiler mensual")).toHaveValue("478.691");
    expect(screen.getByLabelText("Porcentaje de aumento")).toHaveValue("8");
  });

  it("revisa antes de mandar y aclara que lo anterior no cambia", async () => {
    await hastaLaRevision();
    expect(screen.getByText(/Las cuotas anteriores a ese mes no cambian/)).toBeInTheDocument();
    expect(screen.getByText(/Alquiler de \$ 700\.000 por mes/)).toBeInTheDocument();
    expect(mockSchedule).not.toHaveBeenCalled();
  });

  it("confirma contra el endpoint del contrato, con el mes como primer día", async () => {
    mockSchedule.mockResolvedValue(contrato({ id: 200, status: "SCHEDULED" }));
    await hastaLaRevision();
    await userEvent.click(screen.getByRole("button", { name: "Programar cambio" }));

    await waitFor(() => expect(mockSchedule).toHaveBeenCalledTimes(1));
    expect(mockSchedule).toHaveBeenCalledWith(100, {
      effectiveFrom: expect.stringMatching(/^\d{4}-\d{2}-01$/),
      rentBaseline: 700000,
      dueDay: 10,
      incrementMethod: "FIXED_PERCENTAGE",
      incrementFrequencyMonths: 3,
      incrementValue: 8,
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/Cambio programado desde/)).toBeInTheDocument();
  });

  it("no manda nada si falta el porcentaje y lo dice en el campo", async () => {
    await abrir(contrato());
    await userEvent.click(screen.getByRole("button", { name: "Cambiar condiciones" }));
    await userEvent.clear(await screen.findByLabelText("Porcentaje de aumento"));
    await userEvent.click(screen.getByRole("button", { name: "Revisar cambio" }));

    expect(screen.getByText("Escriba un porcentaje mayor a cero.")).toBeInTheDocument();
    expect(mockSchedule).not.toHaveBeenCalled();
  });

  it("si el backend rechaza por una cuota paga, dice el motivo y conserva lo escrito", async () => {
    mockSchedule.mockRejectedValue(
      new ApiError(
        409,
        "Cannot schedule a schema change over a paid predecessor invoice",
        ERROR.SCHEMA_CHANGE_OVER_PAID_INVOICE
      )
    );
    await hastaLaRevision();
    await userEvent.click(screen.getByRole("button", { name: "Programar cambio" }));

    const dialogo = await screen.findByRole("dialog");
    expect(await within(dialogo).findByText(/Hay una cuota ya paga desde ese mes/)).toBeInTheDocument();
    expect(within(dialogo).getByLabelText("Nuevo alquiler mensual")).toHaveValue("700.000");
  });
});

// Fecha fija (sólo `Date`, para no frenar los timers de la prueba): el 15/11/2026 el cambio de
// diciembre todavía se puede tocar; el 1/12/2026 ya no (ALQ-37).
function hoy(iso: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${iso}T15:00:00Z`));
}

describe("cambio programado en el detalle", () => {
  afterEach(() => vi.useRealTimers());

  const sucesor = (over: Partial<ContractResponse> = {}) =>
    contrato({
      id: 200,
      status: "SCHEDULED",
      startDate: "2026-12-01",
      initialRentAmount: 700000,
      dueDay: 5,
      incrementFrequencyMonths: 6,
      incrementValue: 10,
      predecessorContractId: 100,
      ...over,
    });
  const vigente = () => contrato({ successorContractId: 200 });

  // Lo que ve el detalle después de recargar: `activo` y, si sigue, su sucesor.
  function recarga(activo: ContractResponse, programado?: ContractResponse) {
    mockGet.mockImplementation(async (id) => (programado && id === programado.id ? programado : activo));
  }

  const aviso = () => screen.getByText(/Cambio programado desde/).closest(".owner-empty-callout") as HTMLElement;

  describe("las acciones del aviso", () => {
    it("con el cambio en un mes futuro, el aviso ofrece Editar y Cancelar cambio, y el encabezado ninguna", async () => {
      hoy("2026-11-15");
      await abrir(vigente(), sucesor());

      expect(await screen.findByText("Cambio programado desde diciembre 2026")).toBeInTheDocument();
      expect(screen.getByText(/Alquiler de \$ 700\.000/)).toBeInTheDocument();
      expect(screen.queryByText("Este contrato fue reemplazado")).not.toBeInTheDocument();
      expect(within(aviso()).getByRole("button", { name: "Editar" })).toBeInTheDocument();
      expect(within(aviso()).getByRole("button", { name: "Cancelar cambio" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cambiar condiciones" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Editar cambio programado" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Finalizar contrato" })).toBeInTheDocument();
    });

    it("las acciones del aviso son secundarias, no tienen más peso que el encabezado", async () => {
      hoy("2026-11-15");
      await abrir(vigente(), sucesor());
      await screen.findByText(/Cambio programado desde/);
      expect(within(aviso()).getByRole("button", { name: "Editar" })).toHaveClass("owner-button--secondary");
      expect(within(aviso()).getByRole("button", { name: "Cancelar cambio" })).toHaveClass("owner-button--secondary");
    });

    it("el primer día del mes del cambio, el aviso lo muestra sin acciones", async () => {
      hoy("2026-12-01");
      await abrir(vigente(), sucesor());

      expect(await screen.findByText("Cambio programado desde diciembre 2026")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cancelar cambio" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cambiar condiciones" })).not.toBeInTheDocument();
    });

    it("el último día del mes anterior todavía las ofrece, aunque en UTC ya sea el mes siguiente", async () => {
      // 30/11 a las 22:00 en Argentina ya es 1/12 en UTC: el borde se decide con el día argentino.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-12-01T01:00:00Z"));
      await abrir(vigente(), sucesor());
      await screen.findByText(/Cambio programado desde/);
      expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    });

    it("sin cambio programado, el encabezado ofrece Cambiar condiciones", async () => {
      await abrir(contrato());
      expect(screen.getByRole("button", { name: "Cambiar condiciones" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    });
  });

  describe("editar", () => {
    async function abrirLaEdicion(programado = sucesor()) {
      hoy("2026-11-15");
      await abrir(vigente(), programado);
      await userEvent.click(await screen.findByRole("button", { name: "Editar" }));
      return screen.findByRole("dialog", { name: "Editar cambio programado" });
    }

    it("abre el formulario con lo programado, no con lo vigente", async () => {
      const dialogo = await abrirLaEdicion(sucesor({ initialRentAmount: 650000 }));
      expect(within(dialogo).getByLabelText("Rige desde")).toHaveValue("2026-12-01");
      expect(within(dialogo).getByLabelText("Nuevo alquiler mensual")).toHaveValue("650.000");
      expect(within(dialogo).getByLabelText("Porcentaje de aumento")).toHaveValue("10");
      expect(within(dialogo).getByText("Día de vencimiento")).toBeInTheDocument();
    });

    it("guardar sin tocar nada manda el mismo alquiler, centavos incluidos, y nombra el cambio", async () => {
      mockReschedule.mockResolvedValue(sucesor());
      const dialogo = await abrirLaEdicion(sucesor({ initialRentAmount: 700000.5 }));
      expect(within(dialogo).getByLabelText("Nuevo alquiler mensual")).toHaveValue("700.000,5");
      await userEvent.click(within(dialogo).getByRole("button", { name: "Revisar cambio" }));
      expect(within(dialogo).getByText(/Alquiler de \$ 700\.000,5 por mes/)).toBeInTheDocument();
      await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar cambio" }));

      await waitFor(() => expect(mockReschedule).toHaveBeenCalledTimes(1));
      expect(mockReschedule).toHaveBeenCalledWith(
        100,
        {
          effectiveFrom: "2026-12-01",
          rentBaseline: 700000.5,
          dueDay: 5,
          incrementMethod: "FIXED_PERCENTAGE",
          incrementFrequencyMonths: 6,
          incrementValue: 10,
        },
        200
      );
      expect(mockSchedule).not.toHaveBeenCalled();
    });

    it("se puede corregir un alquiler con centavos escribiendo con coma", async () => {
      mockReschedule.mockResolvedValue(sucesor());
      const dialogo = await abrirLaEdicion();
      const alquiler = within(dialogo).getByLabelText("Nuevo alquiler mensual");
      await userEvent.clear(alquiler);
      await userEvent.type(alquiler, "750.000,25");
      expect(alquiler).toHaveValue("750.000,25");
      await userEvent.click(within(dialogo).getByRole("button", { name: "Revisar cambio" }));
      await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar cambio" }));
      await waitFor(() => expect(mockReschedule).toHaveBeenCalledTimes(1));
      expect(mockReschedule.mock.calls[0][1].rentBaseline).toBe(750000.25);
    });

    it("al editar el alquiler, cierra, recarga, avisa, y el aviso muestra el nuevo importe sin tocar lo vigente", async () => {
      mockReschedule.mockResolvedValue(sucesor({ initialRentAmount: 600000 }));
      const dialogo = await abrirLaEdicion();
      const alquiler = within(dialogo).getByLabelText("Nuevo alquiler mensual");
      await userEvent.clear(alquiler);
      await userEvent.type(alquiler, "600000");
      recarga(vigente(), sucesor({ initialRentAmount: 600000 }));
      await userEvent.click(within(dialogo).getByRole("button", { name: "Revisar cambio" }));
      await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar cambio" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByText("Cambio programado actualizado.")).toBeInTheDocument();
      expect(await screen.findByText(/Alquiler de \$ 600\.000/)).toBeInTheDocument();
      expect(screen.getByText("$ 478.691")).toBeInTheDocument();
    });

    it("si hay una cuota paga en el mes elegido, el diálogo sigue abierto con lo escrito y el aviso conserva el cambio anterior", async () => {
      mockReschedule.mockRejectedValue(
        new ApiError(409, "paid", ERROR.SCHEMA_CHANGE_OVER_PAID_INVOICE)
      );
      const dialogo = await abrirLaEdicion();
      const alquiler = within(dialogo).getByLabelText("Nuevo alquiler mensual");
      await userEvent.clear(alquiler);
      await userEvent.type(alquiler, "600000");
      await userEvent.click(within(dialogo).getByRole("button", { name: "Revisar cambio" }));
      await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar cambio" }));

      expect(await within(dialogo).findByText(/Hay una cuota ya paga desde ese mes/)).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Editar cambio programado" })).toBeInTheDocument();
      expect(within(dialogo).getByLabelText("Nuevo alquiler mensual")).toHaveValue("600.000");
      expect(screen.queryByText("Cambio programado actualizado.")).not.toBeInTheDocument();
      expect(within(aviso()).getByText(/Alquiler de \$ 700\.000/)).toBeInTheDocument();
    });

    it("si el cambio se canceló en otra pestaña, cierra, recarga el detalle real y lo explica", async () => {
      mockReschedule.mockRejectedValue(
        new ApiError(404, "gone", ERROR.SCHEDULED_SCHEMA_CHANGE_NOT_FOUND)
      );
      const dialogo = await abrirLaEdicion();
      recarga(contrato());
      await userEvent.click(within(dialogo).getByRole("button", { name: "Revisar cambio" }));
      await userEvent.click(within(dialogo).getByRole("button", { name: "Guardar cambio" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByText("Este cambio ya entró en vigencia o fue cancelado.")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText(/Cambio programado desde/)).not.toBeInTheDocument());
      expect(await screen.findByRole("button", { name: "Cambiar condiciones" })).toBeInTheDocument();
    });
  });

  describe("cancelar el cambio", () => {
    async function pedirLaCancelacion() {
      hoy("2026-11-15");
      await abrir(vigente(), sucesor());
      await userEvent.click(await screen.findByRole("button", { name: "Cancelar cambio" }));
      return screen.findByRole("dialog", { name: "Cancelar el cambio programado" });
    }

    it("pide confirmación y aclara que el contrato sigue con sus condiciones", async () => {
      const dialogo = await pedirLaCancelacion();
      expect(within(dialogo).getByText(/El contrato sigue con sus condiciones actuales\. Si más adelante quiere cambiarlas, puede programar un cambio nuevo\./)).toBeInTheDocument();
      expect(within(dialogo).getByRole("button", { name: "Volver" })).toHaveClass("owner-button--quiet");
      expect(within(dialogo).getByRole("button", { name: "Cancelar cambio" })).toHaveClass("owner-button--danger");
      expect(within(dialogo).queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
      expect(mockDiscard).not.toHaveBeenCalled();
    });

    it("al confirmar, descarta ese cambio, el aviso desaparece, vuelve Cambiar condiciones y se avisa", async () => {
      mockDiscard.mockResolvedValue(undefined);
      const dialogo = await pedirLaCancelacion();
      recarga(contrato());
      await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar cambio" }));

      await waitFor(() => expect(mockDiscard).toHaveBeenCalledWith(100, 200));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByText("Cambio cancelado.")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText(/Cambio programado desde/)).not.toBeInTheDocument());
      expect(await screen.findByRole("button", { name: "Cambiar condiciones" })).toBeInTheDocument();
    });

    it("con Volver no manda nada y el cambio sigue programado", async () => {
      const dialogo = await pedirLaCancelacion();
      await userEvent.click(within(dialogo).getByRole("button", { name: "Volver" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(mockDiscard).not.toHaveBeenCalled();
      expect(screen.getByText(/Cambio programado desde diciembre 2026/)).toBeInTheDocument();
    });

    it("si falla por otro motivo, el diálogo sigue abierto con la razón y el cambio sigue programado", async () => {
      mockDiscard.mockRejectedValue(new ApiError(500, "boom", null));
      const dialogo = await pedirLaCancelacion();
      await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar cambio" }));

      expect(await within(dialogo).findByText(/No pudimos cancelar el cambio/)).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Cancelar el cambio programado" })).toBeInTheDocument();
      expect(screen.getByText(/Cambio programado desde diciembre 2026/)).toBeInTheDocument();
      expect(screen.queryByText("Cambio cancelado.")).not.toBeInTheDocument();
    });

    it("si el cambio ya no está programado, cierra, recarga el detalle real y lo explica", async () => {
      mockDiscard.mockRejectedValue(new ApiError(404, "gone", ERROR.SCHEDULED_SCHEMA_CHANGE_NOT_FOUND));
      const dialogo = await pedirLaCancelacion();
      recarga(contrato());
      await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar cambio" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByText("Este cambio ya entró en vigencia o fue cancelado.")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText(/Cambio programado desde/)).not.toBeInTheDocument());
      expect(screen.queryByText("Cambio cancelado.")).not.toBeInTheDocument();
    });
  });

  describe("finalizar el contrato", () => {
    it("avisa que el cambio programado también se descarta y, al finalizar, el aviso desaparece", async () => {
      hoy("2026-11-15");
      mockTerminate.mockResolvedValue(contrato({ status: "TERMINATED" }));
      await abrir(vigente(), sucesor());
      await userEvent.click(await screen.findByRole("button", { name: "Finalizar contrato" }));

      const dialogo = await screen.findByRole("dialog", { name: "Finalizar este contrato" });
      expect(within(dialogo).getByText("El cambio de condiciones programado desde diciembre también se descarta.")).toBeInTheDocument();

      recarga(contrato({ status: "TERMINATED" }));
      await userEvent.click(within(dialogo).getByRole("button", { name: "Finalizar contrato" }));
      await waitFor(() => expect(mockTerminate).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.queryByText(/Cambio programado desde/)).not.toBeInTheDocument());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("sin cambio programado no lo menciona", async () => {
      await abrir(contrato());
      await userEvent.click(screen.getByRole("button", { name: "Finalizar contrato" }));
      const dialogo = await screen.findByRole("dialog", { name: "Finalizar este contrato" });
      expect(within(dialogo).queryByText(/cambio de condiciones programado/)).not.toBeInTheDocument();
    });
  });
});

describe("lista de contratos", () => {
  it("un contrato programado aparece en su propia pestaña y no en vigentes", async () => {
    mockList.mockResolvedValue([
      contrato(),
      contrato({ id: 200, status: "SCHEDULED", startDate: "2099-10-01" }),
    ]);
    render(<OwnerWorkspace initialView="contratos" />);

    await userEvent.click(await screen.findByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("button", { name: /Vigentes 1/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Programados 1/ }));
    expect(screen.getByText("Programado")).toBeInTheDocument();
  });
});

describe("ayudas de ICL e IPC al cambiar condiciones (ALQ-273)", () => {
  it("elegir ICL o IPC muestra su ayuda; porcentaje y sin ajuste, ninguna", async () => {
    await abrir(contrato());
    await userEvent.click(screen.getByRole("button", { name: "Cambiar condiciones" }));
    const icl = "Índice del BCRA que ajusta los alquileres según inflación y salarios";
    const ipc = "Índice de precios al consumidor (inflación) que publica el INDEC";
    expect(screen.queryByText(icl)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Según el ICL" }));
    expect(screen.getByText(icl)).toBeVisible();
    expect(screen.queryByText(ipc)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Según el IPC" }));
    expect(screen.getByText(ipc)).toBeVisible();
    expect(screen.queryByText(icl)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Sin ajuste" }));
    expect(screen.queryByText(ipc)).not.toBeInTheDocument();
  });

  it("al cambiar el índice scrollea la ayuda, pero no al abrir si ya era ICL", async () => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    try {
      await abrir(contrato({ incrementMethod: "INDEX", incrementIndexName: "ICL", incrementFrequencyMonths: 6, incrementValue: undefined }));
      await userEvent.click(screen.getByRole("button", { name: "Cambiar condiciones" }));
      const dialogo = screen.getByRole("dialog");
      expect(within(dialogo).getByText("Índice del BCRA que ajusta los alquileres según inflación y salarios")).toBeVisible();
      expect(scrollIntoView).not.toHaveBeenCalled();
      await userEvent.click(within(dialogo).getByRole("button", { name: "Según el IPC" }));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    } finally {
      scrollIntoView.mockRestore();
    }
  });
});
