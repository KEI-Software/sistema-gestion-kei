"use client";

import { useState } from "react";
import { Avatar } from "./avatar";
import { Field, Input, Textarea } from "./ui";

type Profile = {
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  bio: string | null;
  color: string | null;
};

export function ProfileFields({ profile, colors }: { profile: Profile; colors: readonly string[] }) {
  const [name, setName] = useState(profile.name);
  const [role, setRole] = useState(profile.role ?? "");
  const [color, setColor] = useState(profile.color ?? colors[0]);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* Vista previa en vivo */}
      <div className="flex items-center gap-4 rounded-xl border border-line bg-canvas p-4 sm:col-span-2">
        <Avatar name={name || "?"} color={color} size={64} />
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold text-ink">{name || "Sin nombre"}</p>
          <p className="truncate text-sm text-muted">{role || "Sin cargo"}</p>
        </div>
        <fieldset className="ml-auto">
          <legend className="sr-only">Color del avatar</legend>
          <div className="flex flex-wrap justify-end gap-2">
            {colors.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name="color" value={c} checked={c === color} onChange={() => setColor(c)} className="peer sr-only" />
                <span
                  className="block h-6 w-6 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-canvas transition peer-checked:ring-ink peer-focus-visible:ring-brand"
                  style={{ backgroundColor: c }}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <Field label="Nombre y apellido *">
        <Input name="name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Usuario *" hint="Es con lo que ingresa a la app. Letras, números, punto o guion.">
        <Input name="username" required minLength={3} maxLength={30} autoCapitalize="none" defaultValue={profile.username} />
      </Field>
      <Field label="Cargo / especialidad">
        <Input name="role" maxLength={60} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Ej: Desarrollo, Diseño, Comercial" />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" defaultValue={profile.email ?? ""} placeholder="nombre@keisoftware.com" />
      </Field>
      <Field label="Teléfono / WhatsApp" className="sm:col-span-2">
        <Input name="phone" defaultValue={profile.phone ?? ""} placeholder="+54 9 11 1234-5678" />
      </Field>
      <Field label="Sobre mí" hint="Máximo 500 caracteres" className="sm:col-span-2">
        <Textarea name="bio" maxLength={500} defaultValue={profile.bio ?? ""} placeholder="Qué hacés en KEI, en qué sos bueno, cómo te gusta trabajar…" />
      </Field>
    </div>
  );
}
