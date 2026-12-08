import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.15),transparent_60%)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-violet-600 text-lg font-bold text-white">K</div>
          <h1 className="text-xl font-semibold text-zinc-50">Crear cuenta</h1>
          <p className="mt-1 text-sm text-zinc-400">Necesitás el código de acceso del equipo</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6">
          <RegisterForm />
        </div>
        <p className="mt-6 text-center text-sm text-zinc-500">
          ¿Ya tenés cuenta?{" "}
          <Link href="/login" className="font-medium text-violet-400 hover:text-violet-300">
            Ingresar
          </Link>
        </p>
      </div>
    </main>
  );
}
