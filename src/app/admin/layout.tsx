import type { Metadata } from "next";

// Tablero interno: ni se indexa ni se sigue. Se vive en el layout (servidor) porque la página es de cliente.
export const metadata: Metadata = {
  title: "Métricas | Alquia",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
