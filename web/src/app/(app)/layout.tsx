import { Suspense } from "react";
import Navegacion from "@/components/Navegacion";
import BarraCarga from "@/components/BarraCarga";

export default function LayoutApp({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <Suspense>
        <BarraCarga />
      </Suspense>
      <Navegacion />
      <main className="min-w-0 flex-1">{children}</main>
      {modal}
    </div>
  );
}
