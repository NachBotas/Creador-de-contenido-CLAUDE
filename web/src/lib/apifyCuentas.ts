import "server-only";
// Varias cuentas de Apify (la propia y la del socio): cada corrida nueva usa la que tenga más crédito
// libre este mes, y si una se queda sin crédito pasa sola a la otra.
// Variables: APIFY_TOKEN (cuenta 1) y APIFY_TOKEN_2 (cuenta 2, opcional).

const BASE = "https://api.apify.com/v2";

export function tokensApify(): string[] {
  const t = [process.env.APIFY_TOKEN, process.env.APIFY_TOKEN_2].map((x) => x?.trim()).filter((x): x is string => Boolean(x));
  if (!t.length) throw new Error("Falta APIFY_TOKEN en la configuración");
  return t;
}

export type SaldoApify = {
  cuenta: number; // 1, 2…
  usado: number | null; // US$ gastados en el ciclo actual
  limite: number | null; // US$ del plan por ciclo
  renueva: string | null; // fin del ciclo (ISO)
  error: string | null;
};

let cache: { hasta: number; saldos: SaldoApify[] } | null = null;

export async function saldosApify(fresco = false): Promise<SaldoApify[]> {
  if (!fresco && cache && cache.hasta > Date.now()) return cache.saldos;
  const saldos = await Promise.all(
    tokensApify().map(async (token, i): Promise<SaldoApify> => {
      try {
        const res = await fetch(`${BASE}/users/me/limits`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        if (!res.ok) return { cuenta: i + 1, usado: null, limite: null, renueva: null, error: `Apify respondió ${res.status}` };
        const d = ((await res.json()) as { data: { limits?: { maxMonthlyUsageUsd?: number }; current?: { monthlyUsageUsd?: number }; monthlyUsageCycle?: { endAt?: string } } }).data;
        return {
          cuenta: i + 1,
          usado: d.current?.monthlyUsageUsd ?? null,
          limite: d.limits?.maxMonthlyUsageUsd ?? null,
          renueva: d.monthlyUsageCycle?.endAt ?? null,
          error: null,
        };
      } catch {
        return { cuenta: i + 1, usado: null, limite: null, renueva: null, error: "No se pudo consultar" };
      }
    }),
  );
  cache = { hasta: Date.now() + 60_000, saldos };
  return saldos;
}

// Sin datos (la consulta falló): va después de las que tienen crédito confirmado, pero se prueba igual.
const libre = (s: SaldoApify) => (s.usado === null || s.limite === null ? 0.03 : s.limite - s.usado);

// Tokens ordenados de más a menos crédito libre. Para arrancar corridas se saltean las cuentas agotadas.
async function tokensOrdenados(iniciar: boolean): Promise<string[]> {
  const tokens = tokensApify();
  if (tokens.length === 1 && !iniciar) return tokens;
  const saldos = await saldosApify();
  const orden = saldos.map((s, i) => ({ token: tokens[i], libre: libre(s) })).sort((a, b) => b.libre - a.libre);
  if (!iniciar) return orden.map((o) => o.token);
  const conCredito = orden.filter((o) => o.libre > 0.02).map((o) => o.token);
  if (!conCredito.length) throw new Error(sinCredito(saldos));
  return conCredito;
}

function sinCredito(saldos: SaldoApify[]): string {
  const fin = saldos.map((s) => s.renueva).filter(Boolean).sort()[0];
  const cuando = fin ? ` Se renueva el ${new Date(new Date(fin).getTime() + 1000).toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "UTC" })}.` : "";
  return `Se terminó el crédito de Apify de este mes en ${saldos.length === 1 ? "la cuenta conectada" : "todas las cuentas conectadas"}.${cuando}`;
}

// Hace el pedido con la mejor cuenta; si esa cuenta no puede (sin crédito, o la corrida es de la otra cuenta), prueba con la siguiente.
// iniciar = true cuando el pedido arranca una corrida que gasta crédito.
export async function pedirApify(path: string, init: RequestInit = {}, iniciar = false): Promise<Response> {
  const tokens = await tokensOrdenados(iniciar);
  let ultimo: Response | null = null;
  for (const token of tokens) {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
      cache: "no-store",
    });
    if (res.ok || ![401, 402, 403, 404].includes(res.status)) return res;
    ultimo = res;
    if (iniciar) cache = null; // el saldo cambió: que la próxima vez se vuelva a consultar
  }
  if (iniciar && ultimo && [402, 403].includes(ultimo.status)) throw new Error(sinCredito(await saldosApify(true)));
  return ultimo!;
}
