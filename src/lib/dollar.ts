import "server-only";

// Fuente principal: el mismo servicio que usa el widget "Dólar Oficial" de https://www.ambito.com/contenidos/dolar.html
const AMBITO_URL = "https://mercados.ambito.com/dolar/oficial/variacion";
// Respaldo si Ámbito no responde (valor en pesos enteros): https://dolarapi.com/docs/argentina/
const DOLARAPI_URL = "https://dolarapi.com/v1/dolares/oficial";

/** Número (o texto "1.654,49" / "1654,49") → centavos de peso por dólar. null si no es un valor razonable. */
function toRateCents(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim().replace(/\./g, "").replace(",", ".")) : NaN;
  if (!Number.isFinite(n) || n < 10 || n > 1_000_000) return null;
  return Math.round(n * 100);
}

async function fetchVenta(url: string): Promise<unknown> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; KEI-Management-Studio)" },
  });
  if (!res.ok) return null;
  return ((await res.json()) as { venta?: unknown }).venta;
}

/**
 * Dólar oficial, precio de venta. Devuelve pesos por dólar en centavos: el de Ámbito y, si no
 * responde o devuelve algo raro, el de dolarapi. null si fallan las dos (el cobro se registra igual, sin cotización).
 */
export async function fetchOfficialSellRate(): Promise<number | null> {
  for (const url of [AMBITO_URL, DOLARAPI_URL]) {
    try {
      const cents = toRateCents(await fetchVenta(url));
      if (cents) return cents;
    } catch {
      // se prueba la siguiente fuente
    }
  }
  return null;
}
