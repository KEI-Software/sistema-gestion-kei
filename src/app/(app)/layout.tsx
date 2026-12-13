import Image from "next/image";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar } from "@/components/avatar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-line bg-surface p-4 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
        {/* Provisorio: falta /brand/horizontal-claro.png en el repo; mientras tanto isotipo + texto. */}
        <Link href="/" className="flex items-center gap-2.5 px-2">
          <Image src="/brand/isotipo.png" alt="" width={36} height={36} priority className="h-9 w-9 object-contain" />
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold text-ink">KEI Software</span>
            <span className="text-xs font-medium text-muted">Management Studio</span>
          </span>
        </Link>
        <NavLinks />
        <div className="mt-auto hidden flex-col gap-1 border-t border-line pt-4 md:flex">
          <ThemeToggle />
          <Link href="/cuenta" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition hover:bg-ice">
            <Avatar name={user.name} color={user.color} size={34} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-medium text-ink">{user.name}</span>
              <span className="text-xs text-muted">@{user.username} · Mi cuenta</span>
            </span>
          </Link>
          <form action={logout}>
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-ice hover:text-ink">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
        <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-line pt-4 text-sm md:hidden">
          <ThemeToggle className="-ml-3" />
          <Link href="/cuenta" className="flex items-center gap-2 text-muted"><Avatar name={user.name} color={user.color} size={24} />{user.name} · Mi cuenta</Link>
          <form action={logout}><button className="text-muted">Cerrar sesión</button></form>
        </div>
      </main>
    </div>
  );
}
