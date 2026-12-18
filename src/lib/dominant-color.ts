/**
 * Color principal de un logo, calculado en el navegador.
 *
 * Agrupa los píxeles en "baldes" de color (4 bits por canal) ignorando transparencias, blancos,
 * negros y grises casi puros, y se queda con el balde que más pesa, priorizando los colores
 * saturados. Devuelve el promedio de ese balde como #rrggbb, o null si el logo es todo blanco/negro/gris.
 */
export function dominantColor(pixels: Uint8ClampedArray): string | null {
  const buckets = new Map<number, { score: number; r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], a = pixels[i + 3];
    if (a < 128) continue; // transparente
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (min > 235 || max < 25) continue; // blanco o negro
    const sat = max === 0 ? 0 : (max - min) / max;
    if (sat < 0.15) continue; // gris
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { score: 0, r: 0, g: 0, b: 0, n: 0 };
    bucket.score += 0.4 + sat; // los colores vivos pesan más que los apagados
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.n++;
    buckets.set(key, bucket);
  }
  let best: { score: number; r: number; g: number; b: number; n: number } | undefined;
  for (const bucket of buckets.values()) if (!best || bucket.score > best.score) best = bucket;
  if (!best) return null;
  const hex = (v: number) => Math.round(v / best!.n).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}

/** Lee un archivo de imagen y devuelve su color principal (o null). Solo en el navegador. */
export async function dominantColorOfFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const size = 64; // alcanza para el color y es instantáneo
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return dominantColor(ctx.getImageData(0, 0, w, h).data);
}
