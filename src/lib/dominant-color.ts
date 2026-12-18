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

/**
 * Recorta el borde transparente o blanco de un logo (para que llene el círculo del avatar) y
 * devuelve la imagen recortada como PNG, más su color principal. Solo en el navegador.
 * Si no hay nada que recortar, devuelve el archivo original.
 */
export async function prepareLogo(file: File): Promise<{ file: File; color: string | null; fill: boolean }> {
  const bitmap = await createImageBitmap(file);
  const max = 512; // suficiente para el avatar y el banner
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { file, color: null, fill: false };
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const data = ctx.getImageData(0, 0, w, h).data;
  const color = dominantColor(data);
  const fill = hasSolidBackground(data, w, h);
  // Con fondo propio no se recorta nada: el fondo es parte del logo y llena el círculo.
  if (fill) return { file, color, fill };

  // Caja que contiene todo lo que no es transparente ni casi blanco.
  let top = h, left = w, right = -1, bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 16 || (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245)) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return { file, color, fill };
  const bw = right - left + 1, bh = bottom - top + 1;
  if (bw > w * 0.92 && bh > h * 0.92 && file.size <= 2 * 1024 * 1024) return { file, color, fill }; // casi sin borde
  // Cuadrado con un margen chico alrededor del contenido.
  const side = Math.round(Math.max(bw, bh) * 1.06);
  const out = document.createElement("canvas");
  out.width = side;
  out.height = side;
  out.getContext("2d")!.drawImage(canvas, left, top, bw, bh, Math.round((side - bw) / 2), Math.round((side - bh) / 2), bw, bh);
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
  if (!blob) return { file, color, fill };
  return { file: new File([blob], file.name.replace(/\.\w+$/, "") + ".png", { type: "image/png" }), color, fill };
}

/**
 * ¿El logo tiene fondo propio? Sí cuando las cuatro esquinas son opacas y no blancas
 * (por ejemplo un cuadrado negro con el dibujo adentro): ese logo llena el círculo del avatar.
 */
export function hasSolidBackground(data: Uint8ClampedArray, w: number, h: number) {
  const inset = Math.max(1, Math.round(Math.min(w, h) * 0.04));
  const corners = [
    [inset, inset],
    [w - 1 - inset, inset],
    [inset, h - 1 - inset],
    [w - 1 - inset, h - 1 - inset],
  ];
  return corners.every(([x, y]) => {
    const i = (y * w + x) * 4;
    const white = data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240;
    return data[i + 3] > 240 && !white;
  });
}
