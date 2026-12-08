import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { NavLinks } from "@/components/nav-links";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-zinc-800/80 bg-zinc-950 p-4 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
        <Link href="/" className="flex items-center gap-2.5 px-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-sm font-bold text-white">K</span>
          <span className="text-sm font-semibold leading-tight text-zinc-100">
            KEI Software
            <span className="block text-xs font-normal text-zinc-500">Management Studio</span>
          </span>
        </Link>
        <NavLinks />
        <div className="mt-auto hidden flex-col gap-1 border-t border-zinc-800/80 pt-4 md:flex">
          <Link href="/cuenta" className="rounded-lg px-3 py-2 text-sm hover:bg-zinc-900">
            <span className="block font-medium text-zinc-200">{user.name}</span>
            <span className="text-xs text-zinc-500">@{user.username} · Mi cuenta</span>
          </Link>
          <form action={logout}>
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
        <div className="mt-10 flex gap-4 border-t border-zinc-800/80 pt-4 text-sm md:hidden">
          <Link href="/cuenta" className="text-zinc-400">{user.name} · Mi cuenta</Link>
          <form action={logout}><button className="text-zinc-500">Cerrar sesión</button></form>
        </div>
      </main>
    </div>
  );
}
