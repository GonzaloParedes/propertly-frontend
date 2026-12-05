import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@/tests/render";
import userEvent from "@testing-library/user-event";
import DashboardNav, { NAV_RESET_EVENT } from "@/components/dashboard/DashboardNav";
import Dialog from "@/components/ui/Dialog";
import Modal from "@/components/ui/Modal";
import Counter from "@/components/ui/Counter";
import CalculadoraDeAumentos from "@/components/dashboard/CalculadoraDeAumentos";
import { MenuDeAcciones } from "@/components/dashboard/MenuDeAcciones";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ logout: vi.fn(), user: null }),
}));

function barra() {
  return screen.getByRole("navigation", { name: "Navegación inferior" });
}

describe("barra inferior", () => {
  it("muestra Inicio, Cobros y Contratos con su ruta, y Más abre el menú", async () => {
    render(<DashboardNav activeView="inicio" />);
    const nav = barra();

    expect(within(nav).getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/dashboard");
    expect(within(nav).getByRole("link", { name: "Cobros" })).toHaveAttribute("href", "/dashboard/cobranzas");
    expect(within(nav).getByRole("link", { name: "Contratos" })).toHaveAttribute("href", "/dashboard/contratos");

    const mas = within(nav).getByRole("button", { name: "Más" });
    expect(mas).toHaveAttribute("aria-haspopup", "dialog");
    expect(mas).toHaveAttribute("aria-controls", "owner-mobile-drawer");
    expect(mas).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(mas);
    expect(screen.getByRole("dialog", { name: "Menú" })).toBeInTheDocument();
    expect(mas).toHaveAttribute("aria-expanded", "true");
  });

  it("marca la sección actual y deja Más sin marcar", () => {
    render(<DashboardNav activeView="cobranzas" />);
    const nav = barra();

    expect(within(nav).getByRole("link", { name: "Cobros" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
    expect(within(nav).getByRole("link", { name: "Contratos" })).not.toHaveAttribute("aria-current");
    expect(within(nav).getByRole("button", { name: "Más" })).not.toHaveAttribute("aria-current");
  });

  it("marca Más cuando la pantalla no es Inicio, Cobros ni Contratos", () => {
    render(<DashboardNav activeView="propiedades" />);
    expect(within(barra()).getByRole("button", { name: "Más" })).toHaveAttribute("aria-current", "page");
    expect(within(barra()).getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
  });

  it("tocar la pantalla actual avisa al workspace, igual que el menú", async () => {
    const onNavigate = vi.fn();
    const alResetear = vi.fn();
    window.addEventListener(NAV_RESET_EVENT, alResetear);
    render(<DashboardNav activeView="inicio" onNavigate={onNavigate} />);

    await userEvent.click(within(barra()).getByRole("button", { name: "Inicio" }));

    expect(onNavigate).toHaveBeenCalledWith("inicio", undefined);
    expect(alResetear).toHaveBeenCalledTimes(1);
    window.removeEventListener(NAV_RESET_EVENT, alResetear);
  });
});

describe("objetivos de 44 px en mobile", () => {
  const css = readFileSync(join(process.cwd(), "src/components/dashboard/OwnerWorkspace.css"), "utf8");
  const bloque = css.slice(css.indexOf("/* ALQ-271"));

  it("la barra nace oculta y el corte de 900 px declara el alto y los mínimos", () => {
    expect(css).toMatch(/\.owner-bottom-nav\{display:none\}/);
    expect(bloque).toContain("@media (max-width:900px)");
    expect(bloque).toContain("--owner-bottom-nav-h");
    for (const selector of [
      ".owner-wizard-chips button",
      ".owner-button--small",
      ".owner-dialog__head .owner-icon-button",
      ".owner-panel__close",
      ".owner-more",
      ".owner-wizard-counter button",
      ".owner-calc__mes button",
      ".owner-modal-close",
    ]) {
      expect(bloque).toContain(selector);
    }
    expect(bloque).toMatch(/min-width:\s*44px/);
    expect(bloque).toMatch(/min-height:\s*44px/);
  });
});

describe("nombres accesibles", () => {
  it("la X del diálogo se llama Cerrar", () => {
    render(<Dialog title="Aviso" onClose={() => {}}>Texto</Dialog>);
    const cerrar = screen.getAllByRole("button", { name: "Cerrar" });
    expect(cerrar.some((boton) => boton.classList.contains("owner-icon-button"))).toBe(true);
  });

  it("la X del panel lateral se llama Cerrar", async () => {
    render(<Modal open title="Detalle" onClose={() => {}}>Texto</Modal>);
    expect(await screen.findByRole("button", { name: "Cerrar" })).toHaveClass("owner-modal-close");
  });

  it("el contador ofrece Sumar y Restar", () => {
    render(<Counter label="Meses" value={3} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Sumar meses" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restar meses" })).toBeInTheDocument();
  });

  it("la calculadora nombra las flechas de mes", () => {
    render(<CalculadoraDeAumentos />);
    expect(screen.getByRole("button", { name: "Mes anterior" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mes siguiente" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ICL" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "IPC" })).toBeInTheDocument();
  });

  it("el ⋯ se llama Más acciones", async () => {
    render(<MenuDeAcciones etiqueta="Más acciones de Rivadavia" acciones={[{ clave: "ajustar", texto: "Ajustar importe", alElegir: () => {} }]} />);
    await userEvent.click(screen.getByRole("button", { name: "Más acciones de Rivadavia" }));
    expect(screen.getByRole("menu", { name: "Más acciones" })).toBeInTheDocument();
  });

  it("Filtros cierra con Cerrar y el menú móvil conserva Cerrar menú", () => {
    const workspace = readFileSync(join(process.cwd(), "src/components/dashboard/OwnerWorkspace.tsx"), "utf8");
    const nav = readFileSync(join(process.cwd(), "src/components/dashboard/DashboardNav.tsx"), "utf8");
    const cierre = workspace.split("\n").find((linea) => linea.includes("owner-panel__close"));
    expect(cierre).toContain('aria-label="Cerrar"');
    expect(nav).toContain('aria-label="Abrir menú"');
    expect(nav).toContain('aria-label="Cerrar menú"');
  });
});
