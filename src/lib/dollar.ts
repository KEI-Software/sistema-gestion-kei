import "server-only";

// Es el mismo servicio que usa el widget "Dólar Oficial" de https://www.ambito.com/contenidos/dolar.html
const AMBITO_URL = "https://mercados.ambito.com/dolar/oficial/variacion";

/** "1.654,49" | "1654,49" → 165449 (pesos por dólar, en centavos). null si no es un número razonable. */
function parseAmbitoRate(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const n = Number(raw.trim().replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 10 || n > 1_000_000) return null;
  return Math.round(n * 100);
}

/**
 * Dólar oficial, precio de venta, según Ámbito. Devuelve pesos por dólar en centavos, o null si
 * el servicio no responde o devuelve algo raro (en ese caso el cobro se registra igual, sin cotización).
 */
export async function fetchOfficialSellRate(): Promise<number | null> {
  try {
    const res = await fetch(AMBITO_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; KEI-Management-Studio)" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { venta?: unknown };
    return parseAmbitoRate(data.venta);
  } catch {
    return null;
  }
}
