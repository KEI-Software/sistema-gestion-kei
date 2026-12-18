export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Avatar con iniciales o, si hay `src`, la foto/logo (sobre fondo blanco, para logos con transparencia). */
export function Avatar({
  name,
  color,
  size = 40,
  ring = false,
  src,
  fill = false,
}: {
  name: string;
  color?: string | null;
  size?: number;
  ring?: boolean;
  src?: string | null;
  /** El logo tiene fondo propio: llena el círculo sin margen (si no, va sobre blanco con margen). */
  fill?: boolean;
}) {
  if (src && fill) {
    return (
      <span
        aria-hidden
        className={`inline-block shrink-0 select-none overflow-hidden rounded-full ${ring ? "ring-4 ring-surface" : "ring-1 ring-line"}`}
        style={{ width: size, height: size, backgroundColor: color || "#ffffff" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por una ruta propia */}
        <img src={src} alt="" className="block h-full w-full object-cover" />
      </span>
    );
  }
  if (src) {
    // Círculo blanco sólido con el logo casi a tope (el margen va en px: un % se calcularía
    // sobre el ancho del contenedor y achicaría el logo).
    const pad = Math.max(2, Math.round(size * 0.08));
    return (
      <span
        aria-hidden
        className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full ${ring ? "ring-4 ring-surface" : "ring-1 ring-line"}`}
        style={{ width: size, height: size, padding: pad, backgroundColor: "#ffffff" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por una ruta propia */}
        <img src={src} alt="" className="block h-full w-full object-contain" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold text-white ${ring ? "ring-4 ring-surface" : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        backgroundColor: color || "#3f7dff",
        backgroundImage: "linear-gradient(135deg, rgb(255 255 255 / 0.22), transparent 60%)",
      }}
    >
      {initials(name)}
    </span>
  );
}

const PALETTE = ["#3f7dff", "#0b7a55", "#a8590a", "#c4243f", "#7c3aed", "#0e7490"];

/** Color estable derivado del nombre, para entidades que no guardan un color (clientes, etc.). */
export function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Color y logo de un cliente: el color guardado (el del logo) o, si no hay, el derivado del nombre. */
export function clientLook(c: { id: number; name: string; brandColor?: string | null; logoPathname?: string | null; logoFill?: boolean | null }) {
  return {
    color: c.brandColor || colorFor(c.name),
    logoFill: !!c.logoFill,
    // La versión sale del nombre del blob (tiene un sufijo al azar): cambia cada vez que se sube un logo nuevo.
    logoUrl: c.logoPathname ? `/clientes/${c.id}/logo?v=${encodeURIComponent(c.logoPathname.slice(-24))}` : null,
  };
}

/**
 * Banner de la tarjeta del cliente: el color del logo difuminado (degradé) y, si hay logo,
 * el mismo logo ampliado y desenfocado detrás.
 */
export function ClientBanner({ color, logoUrl, className = "h-12" }: { color: string; logoUrl?: string | null; className?: string }) {
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ backgroundColor: `${color}26` }}>
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por una ruta propia
        <img src={logoUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-150 object-cover opacity-100 blur-xl saturate-150" />
      )}
      <div
        className="absolute inset-0"
        style={{ backgroundImage: logoUrl
            ? `linear-gradient(120deg, ${color}b3 0%, ${color}66 50%, ${color}26 100%)`
            : `radial-gradient(120% 160% at 0% 0%, ${color}f2 0%, ${color}b3 40%, ${color}4d 75%, ${color}1a 100%)` }}
      />
    </div>
  );
}
