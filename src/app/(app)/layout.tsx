import Image from "next/image";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { NavLinks } from "@/components/nav-links";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-line bg-surface p-4 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
        <Link href="/" className="flex flex-col gap-1.5 px-2">
          <Image src="/brand/horizontal-claro.png" alt="KEI Software" width={1551} height={307} priority className="h-8 w-auto self-start" />
          <span className="text-xs font-medium text-muted">Management Studio</span>
        </Link>
        <NavLinks />
        <div className="mt-auto hidden flex-col gap-1 border-t border-line pt-4 md:flex">
          <Link href="/cuenta" className="rounded-lg px-3 py-2 text-sm hover:bg-surface">
            <span className="block font-medium text-ink">{user.name}</span>
            <span className="text-xs text-muted">@{user.username} · Mi cuenta</span>
          </Link>
          <form action={logout}>
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-surface hover:text-ink">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
        <div className="mt-10 flex gap-4 border-t border-line pt-4 text-sm md:hidden">
          <Link href="/cuenta" className="text-muted">{user.name} · Mi cuenta</Link>
          <form action={logout}><button className="text-muted">Cerrar sesión</button></form>
        </div>
      </main>
    </div>
  );
}
