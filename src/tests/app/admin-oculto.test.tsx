import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@/tests/render";
import Nav from "@/components/landing-v2/Nav";
import DashboardNav from "@/components/dashboard/DashboardNav";
import { metadata } from "@/app/admin/layout";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: null, isLoading: false, logout: vi.fn() }),
}));

function hrefsAAdmin() {
  return screen.queryAllByRole("link", { hidden: true }).filter((a) => /^\/?admin(\/|$|\?|#)/.test((a.getAttribute("href") ?? "").replace(/^\//, "")));
}

describe("/admin es sólo por URL directa", () => {
  it("la barra del panel (escritorio y menú móvil) no enlaza a /admin", () => {
    render(<DashboardNav activeView="inicio" />);
    expect(screen.queryAllByRole("link", { hidden: true }).length).toBeGreaterThan(0);
    expect(hrefsAAdmin()).toHaveLength(0);
  });

  it("la navegación de la landing no enlaza a /admin", () => {
    render(<Nav />);
    expect(hrefsAAdmin()).toHaveLength(0);
  });

  it("ningún archivo fuera de /admin referencia la ruta (salvo el endpoint de la API)", () => {
    const raiz = join(process.cwd(), "src");
    const hallazgos: string[] = [];
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        const ruta = join(dir, nombre);
        if (statSync(ruta).isDirectory()) {
          if (["tests", "admin"].includes(nombre)) continue;
          recorrer(ruta);
        } else if (nombre !== "backend-client.ts" && /\.(tsx?|css)$/.test(nombre) && /["'`]\/admin(["'`/?#])/.test(readFileSync(ruta, "utf8"))) {
          hallazgos.push(ruta);
        }
      }
    };
    recorrer(raiz);
    expect(hallazgos).toEqual([]);
  });

  it("no está en el sitemap y la página pide no indexarse", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://alquia.example");
    expect(sitemap().some((p) => p.url.includes("/admin"))).toBe(false);
    expect(robots()).toBeDefined();
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });
});
