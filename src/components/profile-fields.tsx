import { PROFILE_COLORS } from "@/db/schema";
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

export function ProfileFields({ profile }: { profile: Profile }) {
  const current = profile.color ?? PROFILE_COLORS[0];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nombre y apellido *">
        <Input name="name" required minLength={2} maxLength={60} defaultValue={profile.name} />
      </Field>
      <Field label="Usuario *" hint="Es con lo que ingresa a la app. Letras, números, punto o guion.">
        <Input name="username" required minLength={3} maxLength={30} autoCapitalize="none" defaultValue={profile.username} />
      </Field>
      <Field label="Cargo / especialidad">
        <Input name="role" maxLength={60} defaultValue={profile.role ?? ""} placeholder="Ej: Desarrollo, Diseño, Comercial" />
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
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Color del avatar</legend>
        <div className="flex flex-wrap gap-2">
          {PROFILE_COLORS.map((c) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="color" value={c} defaultChecked={c === current} className="peer sr-only" />
              <span
                className="block h-8 w-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-surface transition peer-checked:ring-ink peer-focus-visible:ring-brand"
                style={{ backgroundColor: c }}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
