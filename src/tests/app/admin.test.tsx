import { render, screen, waitFor, within } from "@/tests/render";
import type { MockInstance } from "vitest";
import userEvent from "@testing-library/user-event";
import AdminPage from "@/app/admin/page";
import { ApiError, AuthExpiredError } from "@/lib/api";
import { AlquiaBackendClient } from "@/lib/backend-client";
import type { AdminMetricsResponse } from "@/lib/backend-types";
import { METRICAS } from "@/tests/admin/metricas-admin";

const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/admin",
  useSearchParams: () => new URLSearchParams(),
}));

// El setup restaura los espías tras cada test: se crea de nuevo en cada uno.
let getMetrics: MockInstance<typeof AlquiaBackendClient.admin.getMetrics>;

const ACCESO_DENEGADO = new ApiError(403, "Forbidden", "urn:alquia:error:access-denied");

beforeEach(() => {
  mockReplace.mockClear();
  getMetrics = vi.spyOn(AlquiaBackendClient.admin, "getMetrics");
  getMetrics.mockResolvedValue(METRICAS);
});

function seccion(nombre: string) {
  return within(screen.getByRole("region", { name: nombre }));
}

describe("métricas cargadas", () => {
  it("pide 30d por defecto y muestra las cinco secciones", async () => {
    render(<AdminPage />);
    await screen.findByRole("region", { name: "Resumen ejecutivo" });
    expect(getMetrics).toHaveBeenCalledWith("30d");
    for (const nombre of ["Resumen ejecutivo", "Usuarios y activación", "Producto y adopción", "Suscripciones y revenue", "Uso de IA"]) {
      expect(screen.getByRole("region", { name: nombre })).toBeInTheDocument();
    }
  });

  it("el resumen cuenta las suscripciones como Pro + Ultra y muestra MRR y cobros en pesos", async () => {
    render(<AdminPage />);
    await screen.findByText("Incluye en prueba, en mora y pago pendiente");
    const resumen = seccion("Resumen ejecutivo");
    expect(resumen.getByText("Suscripciones Pro + Ultra").parentElement).toHaveTextContent("20");
    expect(resumen.getByText("MRR estimado").parentElement).toHaveTextContent("$ 412.500");
    expect(resumen.getByText("Cobros reales").parentElement).toHaveTextContent("$ 215.000");
    expect(resumen.getByText("12 cobros en el período")).toBeInTheDocument();
  });

  it("muestra usuarios, producto, suscripciones e IA con sus formatos", async () => {
    render(<AdminPage />);
    await screen.findByRole("region", { name: "Uso de IA" });
    expect(seccion("Usuarios y activación").getByText("Propiedades por usuario activo").parentElement).toHaveTextContent("2,31");
    expect(seccion("Producto y adopción").getByText("Contratos activos").parentElement).toHaveTextContent("97");
    const subs = seccion("Suscripciones y revenue");
    expect(subs.getByText("Tasa de conversión").parentElement).toHaveTextContent("40%");
    expect(subs.getAllByText("En mora")).toHaveLength(2);
    expect(subs.getByText("Pago pendiente")).toBeInTheDocument();
    const ia = seccion("Uso de IA");
    expect(ia.getByText("Costo").parentElement).toHaveTextContent("US$ 1,2345");
    expect(ia.getByText("Mes").parentElement).toHaveTextContent("diciembre 2026");
    expect(ia.getByText("Remanente").parentElement).toHaveTextContent("US$ 7,50");
  });

  it("muestra el período y la hora de generación en hora de Buenos Aires", async () => {
    render(<AdminPage />);
    expect(await screen.findByText(/02\/11\/2026 12:00 – 02\/12\/2026 12:00/)).toBeInTheDocument();
    expect(screen.getByText(/Actualizado:/).parentElement).toHaveTextContent("02/12/2026 12:00 (hora de Buenos Aires)");
  });

  it("con budget y otras hojas en null muestra «—» sin romper", async () => {
    const incompleta: AdminMetricsResponse = {
      ...METRICAS,
      ai: { usageInPeriod: null, budget: null },
      subscriptions: { byPlan: null, estimatedMrr: null, trialConversion: { rate: null } },
      activation: null,
    };
    getMetrics.mockResolvedValue(incompleta);
    render(<AdminPage />);
    const ia = await screen.findByRole("region", { name: "Uso de IA" });
    expect(within(ia).getByText("Tope").parentElement).toHaveTextContent("—");
    expect(within(ia).getByText("Mes").parentElement).toHaveTextContent("—");
    expect(seccion("Resumen ejecutivo").getByText("Suscripciones Pro + Ultra").parentElement).toHaveTextContent("—");
    expect(seccion("Suscripciones y revenue").getByText("Tasa de conversión").parentElement).toHaveTextContent("—");
  });
});

describe("ABL y usuarios activos por día (ALQ-259)", () => {
  it("no muestra ABL aunque el backend siga mandando adoption.abl", async () => {
    expect(METRICAS.adoption?.abl).toBeDefined();
    render(<AdminPage />);
    const producto = await screen.findByRole("region", { name: "Producto y adopción" });
    const p = within(producto);
    expect(p.queryByRole("heading", { name: "ABL" })).not.toBeInTheDocument();
    for (const t of ["Propiedades con períodos", "Usuarios con períodos", "Períodos actualizados"]) {
      expect(screen.queryByText(t)).not.toBeInTheDocument();
    }
    expect(p.getByText("Lectura de contratos con IA")).toBeInTheDocument();
    expect(p.getByText("Contratos activos")).toBeInTheDocument();
  });

  it("dibuja una barra por día recibido, incluidos los días en 0", async () => {
    render(<AdminPage />);
    const usuarios = await screen.findByRole("region", { name: "Usuarios y activación" });
    const u = within(usuarios);
    expect(u.getByRole("heading", { name: "Usuarios activos por día" })).toBeInTheDocument();
    expect(u.getAllByRole("listitem")).toHaveLength(7);
    for (const t of ["26/11: 4 usuarios", "27/11: 0 usuarios", "28/11: 7 usuarios", "29/11: 3 usuarios", "30/11: 0 usuarios", "01/12: 8 usuarios", "02/12: 5 usuarios"]) {
      expect(u.getByText(t)).toBeInTheDocument();
      expect(u.getByTitle(t)).toBeInTheDocument();
    }
    expect(u.queryByText("No hay usuarios activos en este período.")).not.toBeInTheDocument();
  });

  it("al pasar el cursor por una barra muestra el día y la cantidad", async () => {
    render(<AdminPage />);
    const usuarios = await screen.findByRole("region", { name: "Usuarios y activación" });
    await userEvent.hover(within(usuarios).getByTitle("28/11: 7 usuarios"));
    expect(within(usuarios).getAllByText("28/11: 7 usuarios").length).toBeGreaterThan(1);
  });

  it("con 90 días muestra todas las barras pero pocas etiquetas en el eje", async () => {
    const dias = Array.from({ length: 90 }, (_, i) => ({ date: new Date(Date.UTC(2026, 8, 4 + i)).toISOString().slice(0, 10), count: i % 3 }));
    getMetrics.mockResolvedValue({ ...METRICAS, range: "90d", users: { ...METRICAS.users, dailyActiveUsers: dias } });
    render(<AdminPage />);
    const usuarios = await screen.findByRole("region", { name: "Usuarios y activación" });
    expect(within(usuarios).getAllByRole("listitem")).toHaveLength(90);
    expect(usuarios.querySelectorAll('[aria-hidden="true"] > span.absolute')).toHaveLength(5);
  });

  it.each([
    ["lista vacía", { dailyActiveUsers: [] }],
    ["todos en 0", { dailyActiveUsers: [{ date: "2026-12-01", count: 0 }, { date: "2026-12-02", count: 0 }] }],
    ["campo ausente", {}],
    ["null", { dailyActiveUsers: null }],
  ])("sin actividad (%s) muestra el estado vacío", async (_n, users) => {
    getMetrics.mockResolvedValue({ ...METRICAS, users });
    render(<AdminPage />);
    const usuarios = await screen.findByRole("region", { name: "Usuarios y activación" });
    expect(within(usuarios).getByText("No hay usuarios activos en este período.")).toBeInTheDocument();
    expect(within(usuarios).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("con users en null no rompe y muestra el estado vacío", async () => {
    getMetrics.mockResolvedValue({ ...METRICAS, users: null });
    render(<AdminPage />);
    const usuarios = await screen.findByRole("region", { name: "Usuarios y activación" });
    expect(within(usuarios).getByText("No hay usuarios activos en este período.")).toBeInTheDocument();
  });
});

describe("selector de período", () => {
  it("es un grupo de radios con 30 días elegido", async () => {
    render(<AdminPage />);
    const grupo = screen.getByRole("radiogroup", { name: "Período" });
    expect(within(grupo).getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual(["7 días", "30 días", "90 días", "Todo"]);
    expect(screen.getByRole("radio", { name: "30 días" })).toBeChecked();
    await screen.findByRole("region", { name: "Uso de IA" });
  });

  it("cada rango cambia el request", async () => {
    render(<AdminPage />);
    await screen.findByRole("region", { name: "Uso de IA" });
    for (const [etiqueta, rango] of [["7 días", "7d"], ["90 días", "90d"], ["Todo", "all"], ["30 días", "30d"]] as const) {
      await userEvent.click(screen.getByRole("radio", { name: etiqueta }));
      expect(screen.getByRole("radio", { name: etiqueta })).toBeChecked();
      await waitFor(() => expect(getMetrics).toHaveBeenLastCalledWith(rango));
      await screen.findByRole("region", { name: "Uso de IA" });
    }
  });

  it("con «Todo» dice «Todo el historial»", async () => {
    getMetrics.mockResolvedValue({ ...METRICAS, range: "all", from: null });
    render(<AdminPage />);
    await userEvent.click(screen.getByRole("radio", { name: "Todo" }));
    expect(await screen.findByText(/Todo el historial/)).toBeInTheDocument();
  });
});

describe("estados", () => {
  it("mientras carga no hay métricas y avisa a lector de pantalla", () => {
    getMetrics.mockReturnValue(new Promise(() => {}));
    render(<AdminPage />);
    expect(screen.getByText("Cargando las métricas…")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("un error genérico ofrece Reintentar y, al reintentar, muestra las métricas", async () => {
    getMetrics.mockRejectedValueOnce(new ApiError(500, "boom"));
    render(<AdminPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar las métricas");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("region", { name: "Resumen ejecutivo" })).toBeInTheDocument();
    expect(getMetrics).toHaveBeenCalledTimes(2);
  });

  it("un error de red también es genérico", async () => {
    getMetrics.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<AdminPage />);
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("401 redirige al login y nunca muestra métricas", async () => {
    getMetrics.mockRejectedValue(new AuthExpiredError());
    render(<AdminPage />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.queryByText("Usuarios totales")).not.toBeInTheDocument();
  });

  it("un ApiError 401 se trata igual que la sesión vencida", async () => {
    getMetrics.mockRejectedValue(new ApiError(401, "Unauthorized"));
    render(<AdminPage />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
  });

  it("403 dice que no hay acceso, sin datos ni reintento", async () => {
    getMetrics.mockRejectedValue(ACCESO_DENEGADO);
    render(<AdminPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No tenés acceso a esta sección");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Período" })).not.toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("si al cambiar de rango llega un 403 no quedan las métricas anteriores", async () => {
    render(<AdminPage />);
    await screen.findByRole("region", { name: "Resumen ejecutivo" });
    getMetrics.mockRejectedValue(ACCESO_DENEGADO);
    await userEvent.click(screen.getByRole("radio", { name: "7 días" }));
    expect(await screen.findByText("No tenés acceso a esta sección.")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("si al cambiar de rango llega un 401 no quedan las métricas anteriores", async () => {
    render(<AdminPage />);
    await screen.findByRole("region", { name: "Resumen ejecutivo" });
    getMetrics.mockRejectedValue(new AuthExpiredError());
    await userEvent.click(screen.getByRole("radio", { name: "90 días" }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("al cambiar de rango no se ven las métricas del anterior mientras carga", async () => {
    render(<AdminPage />);
    await screen.findByRole("region", { name: "Resumen ejecutivo" });
    getMetrics.mockReturnValue(new Promise(() => {}));
    await userEvent.click(screen.getByRole("radio", { name: "7 días" }));
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});
