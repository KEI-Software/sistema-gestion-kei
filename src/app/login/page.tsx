import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(63,125,255,0.14),transparent_60%)] px-4">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/brand/isotipo.png" alt="KEI Software" width={199} height={290} priority className="mx-auto mb-4 h-16 w-auto" />
          <h1 className="font-display text-2xl font-bold text-ink">KEI Management Studio</h1>
          <p className="mt-1 text-sm text-muted">Acceso exclusivo del equipo</p>
        </div>
        <div className="rounded-card border border-line bg-surface p-6 shadow-card">
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          ¿No tenés cuenta?{" "}
          <Link href="/registro" className="font-medium text-brand-strong hover:underline">
            Crear cuenta
          </Link>
        </p>
      </div>
    </main>
  );
}
