export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, color, size = 40, ring = false }: { name: string; color?: string | null; size?: number; ring?: boolean }) {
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
