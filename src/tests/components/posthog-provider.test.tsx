import { render } from "@testing-library/react";
import { PostHogProvider } from "@/components/PostHogProvider";

const nav = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const analytics = vi.hoisted(() => ({ initAnalytics: vi.fn(), trackPageview: vi.fn() }));
vi.mock("@/lib/analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analytics")>()),
  ...analytics,
}));

beforeEach(() => {
  vi.clearAllMocks();
  nav.pathname = "/";
  nav.search = "";
});

function urls() {
  return analytics.trackPageview.mock.calls.map(([url]) => url);
}

describe("PostHogProvider", () => {
  it("inicia analítica y manda un solo $pageview en la carga inicial", () => {
    render(<PostHogProvider />);
    expect(analytics.initAnalytics).toHaveBeenCalled();
    expect(urls()).toEqual(["http://localhost:3000/"]);
  });

  it("manda uno por cambio de ruta y no repite al re-renderizar en la misma", () => {
    const { rerender } = render(<PostHogProvider />);
    rerender(<PostHogProvider />);
    nav.pathname = "/precios";
    rerender(<PostHogProvider />);
    rerender(<PostHogProvider />);
    expect(urls()).toEqual(["http://localhost:3000/", "http://localhost:3000/precios"]);
  });

  it.each(["/confirmar-correo", "/restablecer-contrasena", "/tenant-portal"])("en %s nunca manda el token", (ruta) => {
    nav.pathname = ruta;
    nav.search = "token=SECRETO&email=a@b.com";
    render(<PostHogProvider />);
    expect(urls()).toEqual([`http://localhost:3000${ruta}`]);
    expect(JSON.stringify(urls())).not.toMatch(/SECRETO|a@b/);
  });

  it("conserva utm_* y cambiar sólo parámetros ajenos no dispara otro pageview", () => {
    nav.pathname = "/precios";
    nav.search = "utm_source=ig&plan=PRO";
    const { rerender } = render(<PostHogProvider />);
    nav.search = "utm_source=ig&plan=ULTRA";
    rerender(<PostHogProvider />);
    expect(urls()).toEqual(["http://localhost:3000/precios?utm_source=ig"]);
  });
});
