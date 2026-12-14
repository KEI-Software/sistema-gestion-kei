"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Resumen", icon: "◧" },
  { href: "/clientes", label: "Clientes", icon: "◉" },
  { href: "/proyectos", label: "Proyectos", icon: "▤" },
  { href: "/pagos", label: "Pagos", icon: "$" },
  { href: "/gastos", label: "Gastos", icon: "−" },
  { href: "/equipo", label: "Equipo", icon: "☺" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 md:flex-col">
      {links.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active ? "bg-ice text-ink" : "text-muted hover:bg-ice hover:text-ink"
            }`}
          >
            {active && <span className="absolute left-0 top-1/2 hidden h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand md:block" />}
            <span className={`w-4 text-center ${active ? "text-brand" : "text-faint"}`}>{l.icon}</span>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
