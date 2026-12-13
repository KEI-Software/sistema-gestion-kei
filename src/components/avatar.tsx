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
