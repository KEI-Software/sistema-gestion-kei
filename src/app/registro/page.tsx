import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { TEAM_SIZE } from "@/db/schema";
import { countUsers, listPendingUsers } from "@/lib/queries";
import { ThemeToggle } from "@/components/theme-toggle";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function RegisterPage() {
  const [pending, total] = await Promise.all([listPendingUsers(), countUsers()]);
  const full = total >= TEAM_SIZE && pending.length === 0;
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(63,125,255,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(42,82,214,0.12),transparent_50%)] px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/brand/isotipo.png" alt="KEI Software" width={199} height={290} priority className="mx-auto mb-4 h-16 w-auto drop-shadow-[0_8px_24px_rgba(63,125,255,0.45)]" />
          <h1 className="font-display text-2xl font-bold text-ink">Crear cuenta</h1>
          <p className="mt-1 text-sm text-muted">{full ? "El equipo ya está completo" : "Necesitás el código de acceso del equipo"}</p>
        </div>
        <div className="rounded-card border border-line bg-surface p-6 shadow-card">
          {full ? (
            <p className="text-sm text-body">
              KEI ya tiene sus {TEAM_SIZE} integrantes, así que no se crean más cuentas. Si sos uno de ellos, ingresá con tu usuario.
            </p>
          ) : (
            <RegisterForm pending={pending} />
          )}
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          ¿Ya tenés cuenta?{" "}
          <Link href="/login" className="font-medium text-brand-strong hover:underline">
            Ingresar
          </Link>
        </p>
      </div>
    </main>
  );
}
