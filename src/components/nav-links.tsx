"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Resumen", icon: "◧" },
  { href: "/clientes", label: "Clientes", icon: "◉" },
  { href: "/proyectos", label: "Proyectos", icon: "▤" },
  { href: "/pagos", label: "Pagos", icon: "$" },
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
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active ? "bg-ice text-ink" : "text-muted hover:bg-ice hover:text-ink"
            }`}
          >
            <span className={`w-4 text-center ${active ? "text-brand" : "text-faint"}`}>{l.icon}</span>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
