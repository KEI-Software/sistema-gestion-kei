import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-faint outline-none transition hover:border-line-strong focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/20";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition disabled:opacity-50 disabled:pointer-events-none";
export const buttonVariants = {
  primary: `${buttonBase} bg-brand text-white shadow-sm hover:bg-brand-hover`,
  secondary: `${buttonBase} border border-line bg-surface text-ink hover:bg-ice`,
  danger: `${buttonBase} border border-danger/25 bg-danger/10 text-danger hover:bg-danger/15`,
  ghost: `${buttonBase} text-muted hover:bg-ice hover:text-ink`,
};

export function LinkButton({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonVariants }) {
  return <Link className={`${buttonVariants[variant]} ${className}`} {...props} />;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea rows={3} {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Select({ options, ...props }: ComponentProps<"select"> & { options: { value: string | number; label: string }[] }) {
  return (
    <select {...props} className={`${inputClass} ${props.className ?? ""}`}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card border border-line bg-surface shadow-card ${className}`}>{children}</div>;
}

/** Tarjeta para formularios: barra de color arriba y cuerpo con aire. */
export function FormCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      <div className="h-1" style={{ backgroundImage: "linear-gradient(90deg, #3f7dff, #2a52d6)" }} />
      <div className="p-6 sm:p-7">{children}</div>
    </Card>
  );
}

/** Bloque de un formulario: título, bajada y campos en grilla de dos columnas. */
export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-6 first:border-0 first:pt-0">
      <h3 className="font-display text-base font-bold text-ink">{title}</h3>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
      <h2 className="font-display text-[15px] font-bold text-ink">{title}</h2>
      {action}
    </div>
  );
}

const statTones = {
  brand: "bg-brand/10 text-brand",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  muted: "bg-ice text-muted",
} as const;

/** Tarjeta de cifra: icono con color, etiqueta y valor. `featured` la pinta con el azul de marca. */
export function StatCard({
  label,
  icon,
  tone = "brand",
  featured = false,
  children,
  className = "",
}: {
  label: string;
  icon?: ReactNode;
  tone?: keyof typeof statTones;
  featured?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-card border p-5 shadow-card transition ${
        featured ? "border-transparent text-white" : "border-line bg-surface"
      } ${className}`}
      style={featured ? { backgroundImage: "linear-gradient(135deg, #3f7dff, #2a52d6)" } : undefined}
    >
      <div className="flex items-center gap-2.5">
        {icon && (
          <span className={`flex h-8 w-8 items-center justify-center rounded-xl text-sm ${featured ? "bg-white/20 text-white" : statTones[tone]}`}>{icon}</span>
        )}
        <p className={`text-xs font-medium uppercase tracking-wide ${featured ? "text-white/80" : "text-muted"}`}>{label}</p>
      </div>
      <div className="mt-3 font-display text-2xl font-bold tabular-nums">{children}</div>
    </div>
  );
}

/** Píldora para datos de contacto (email, teléfono, web). */
export function Chip({ href, children, external = false }: { href: string; children: ReactNode; external?: boolean }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="max-w-full truncate rounded-full border border-line px-3 py-1 text-xs font-medium text-body transition hover:bg-ice"
    >
      {children}
    </a>
  );
}

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>{children}</span>;
}

export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && (
          <Link href={back.href} className="mb-2 inline-block text-xs text-muted hover:text-ink">
            ← {back.label}
          </Link>
        )}
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="text-sm font-medium text-body">{title}</p>
      {children}
    </div>
  );
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-left text-[11px] uppercase tracking-wider text-muted">
            {head.map((h, i) => (
              <th key={i} className="px-5 py-3 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-5 py-3 align-middle ${className}`}>{children}</td>;
}

export function FilterTabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1 w-fit">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
            it.key === active ? "bg-ice text-ink" : "text-muted hover:text-ink"
          }`}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}
