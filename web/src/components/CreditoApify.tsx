import type { SaldoApify } from "@/lib/apifyCuentas";

const usd = (n: number) => `US$ ${n.toFixed(2).replace(".", ",")}`;

// Cuánto crédito de Apify queda este mes en cada cuenta conectada.
export default function CreditoApify({ saldos }: { saldos: SaldoApify[] }) {
  if (!saldos.length) return null;
  const nombre = (c: number) => (saldos.length === 1 ? "Apify" : c === 1 ? "Cuenta 1 (tuya)" : `Cuenta ${c} (socio)`);
  const fin = saldos.map((s) => s.renueva).filter(Boolean).sort()[0];
  return (
    <section aria-label="Crédito de Apify" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-borde bg-panel px-5 py-3 text-sm">
      <span className="font-medium">Crédito de Apify este mes</span>
      {saldos.map((s) => {
        const libre = s.usado !== null && s.limite !== null ? Math.max(s.limite - s.usado, 0) : null;
        const agotada = libre !== null && libre <= 0.02;
        return (
          <span key={s.cuenta} className="text-suave">
            {nombre(s.cuenta)}:{" "}
            {s.error ? (
              <span className="text-peligro">{s.error}</span>
            ) : libre === null ? (
              "sin datos"
            ) : (
              <span className={agotada ? "text-peligro" : "text-texto"}>
                {agotada ? "agotada" : `quedan ${usd(libre)}`}
                <span className="text-tenue">
                  {" "}
                  (usó {usd(s.usado!)} de {usd(s.limite!)})
                </span>
              </span>
            )}
          </span>
        );
      })}
      {fin && (
        <span className="text-xs text-tenue">
          Se renueva el {new Date(new Date(fin).getTime() + 1000).toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "UTC" })}
        </span>
      )}
    </section>
  );
}
