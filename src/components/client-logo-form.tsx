"use client";

import { useEffect, useState } from "react";
import type { FormState } from "@/lib/actions";
import { prepareLogo } from "@/lib/dominant-color";
import { ActionForm } from "./action-form";
import { ConfirmAction } from "./confirm-action";
import { inputClass } from "./ui";

/**
 * Subir o cambiar el logo / foto de perfil del cliente. Al elegir la imagen se detecta su color
 * principal (para el banner), que se puede ajustar antes de guardar.
 */
export function ClientLogoForm({
  upload,
  remove,
  hasLogo,
  currentColor,
}: {
  upload: (state: FormState, formData: FormData) => Promise<FormState>;
  remove: () => Promise<void>;
  hasLogo: boolean;
  currentColor: string;
}) {
  const [open, setOpen] = useState(false);
  const [color, setColor] = useState(currentColor);
  const [preview, setPreview] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    setPreview(file ? URL.createObjectURL(file) : null);
    if (!file) return;
    setDetecting(true);
    try {
      // Recorta el borde vacío del logo y detecta su color; el archivo recortado reemplaza al elegido.
      const prepared = await prepareLogo(file);
      if (prepared.color) setColor(prepared.color);
      if (prepared.file !== file) {
        const dt = new DataTransfer();
        dt.items.add(prepared.file);
        input.files = dt.files;
        setPreview(URL.createObjectURL(prepared.file));
      }
    } catch {
      // Si el navegador no puede leer la imagen, queda el color actual y el servidor valida el archivo.
    } finally {
      setDetecting(false);
    }
  }

  if (!open) {
    return (
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <button type="button" onClick={() => setOpen(true)} className="font-medium text-brand-strong hover:text-ink">
          {hasLogo ? "Cambiar logo" : "Agregar logo / foto"}
        </button>
        {hasLogo && (
          <ConfirmAction action={remove} message="¿Quitar el logo? El color del banner se mantiene." variant="ghost" className="!p-0 text-xs hover:!text-danger">
            Quitar
          </ConfirmAction>
        )}
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-line p-4">
      <ActionForm action={upload} submitLabel="Guardar logo">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Imagen (PNG, JPEG o WebP, hasta 2 MB)</span>
          <input name="file" type="file" required accept="image/png,image/jpeg,image/webp" onChange={(e) => onFile(e.currentTarget)} className={`${inputClass} text-sm`} />
        </label>
        <div className="flex items-center gap-3">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local
            <img src={preview} alt="Vista previa" className="h-14 w-14 rounded-full object-contain p-1 ring-1 ring-line" style={{ backgroundColor: "#ffffff" }} />
          )}
          <label className="flex items-center gap-2 text-sm text-body">
            <input name="color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
            {detecting ? "Detectando color…" : "Color del banner"}
          </label>
        </div>
        <div className="h-8 rounded-lg" style={{ backgroundImage: `radial-gradient(120% 160% at 0% 0%, ${color}f2 0%, ${color}b3 40%, ${color}4d 75%, ${color}1a 100%)` }} />
        <button type="button" onClick={() => setOpen(false)} className="w-fit text-xs text-muted hover:text-ink">
          Cancelar
        </button>
      </ActionForm>
    </div>
  );
}
