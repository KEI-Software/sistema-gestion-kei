"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { FormState } from "@/lib/actions";
import { dominantColor } from "@/lib/dominant-color";
import { ActionForm } from "./action-form";
import { ConfirmAction } from "./confirm-action";

const VIEW = 224; // lado del visor, en px de pantalla
const OUT = 512; // lado de la imagen que se guarda
const MAX_ZOOM = 5;

type Background = "blanco" | "transparente" | "color";

/**
 * Logo / foto de perfil del cliente con editor: se ve en el círculo real del avatar, se arrastra
 * para moverlo, se le hace zoom y se elige el fondo. Al guardar se sube el recorte (cuadrado de
 * 512 px que llena el círculo) y el color del banner, detectado del logo y ajustable.
 */
export function ClientLogoForm({
  upload,
  remove,
  hasLogo,
  logoUrl,
  currentColor,
}: {
  upload: (state: FormState, formData: FormData) => Promise<FormState>;
  remove: () => Promise<void>;
  hasLogo: boolean;
  /** Logo actual, para editarlo sin volver a elegir el archivo. */
  logoUrl: string | null;
  currentColor: string;
}) {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [background, setBackground] = useState<Background>("blanco");
  const [color, setColor] = useState(currentColor);
  const [error, setError] = useState<string | null>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  /** Carga una imagen (archivo elegido o logo actual) en el editor y detecta su color. */
  const load = useCallback(async (src: string) => {
    setError(null);
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
    } catch {
      setError("No se pudo leer la imagen");
      return;
    }
    setImage(img);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, 64, 64);
      const detected = dominantColor(ctx.getImageData(0, 0, 64, 64).data);
      if (detected) setColor(detected);
    }
  }, []);

  /** Dibuja el recorte en un canvas de lado `side` (el visor o la imagen final). */
  const draw = useCallback(
    (canvas: HTMLCanvasElement, side: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx || !image) return;
      canvas.width = canvas.height = side;
      ctx.clearRect(0, 0, side, side);
      if (background !== "transparente") {
        ctx.fillStyle = background === "blanco" ? "#ffffff" : color;
        ctx.fillRect(0, 0, side, side);
      }
      const k = side / VIEW;
      const base = VIEW / Math.max(image.naturalWidth, image.naturalHeight); // zoom 1 = entra entero
      const w = image.naturalWidth * base * zoom * k;
      const h = image.naturalHeight * base * zoom * k;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, side / 2 - w / 2 + offset.x * k, side / 2 - h / 2 + offset.y * k, w, h);
    },
    [image, zoom, offset, background, color],
  );

  useEffect(() => {
    if (viewRef.current) draw(viewRef.current, VIEW);
  }, [draw]);

  async function onPick(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return setError("Subí una imagen PNG, JPEG o WebP");
    await load(URL.createObjectURL(file));
  }

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drag.current) return;
    setOffset({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y });
  }

  // Zoom con la ruedita (listener nativo: React registra wheel como pasivo y no deja frenar el scroll).
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.min(MAX_ZOOM, Math.max(0.3, z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [image]);

  /** Antes de enviar: genera el PNG final y lo pone en el input del formulario. */
  async function prepareSubmit() {
    if (!image || !fileRef.current) return;
    const out = document.createElement("canvas");
    draw(out, OUT);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
    if (!blob) return;
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "logo.png", { type: "image/png" }));
    fileRef.current.files = dt.files;
  }

  if (!open) {
    return (
      <div className="mt-4 flex flex-wrap gap-3 text-xs">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            if (logoUrl) void load(logoUrl);
          }}
          className="font-medium text-brand-strong hover:text-ink"
        >
          {hasLogo ? "Editar logo" : "Agregar logo / foto"}
        </button>
        {hasLogo && (
          <ConfirmAction action={remove} message="¿Quitar el logo? El color del banner se mantiene." variant="ghost" className="!p-0 text-xs hover:!text-danger">
            Quitar
          </ConfirmAction>
        )}
      </div>
    );
  }

  const bgButton = (value: Background, label: string) => (
    <button
      type="button"
      onClick={() => setBackground(value)}
      className={`rounded-full border px-2.5 py-1 text-xs transition ${background === value ? "border-brand/50 bg-ice text-ink" : "border-line text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-4 rounded-xl border border-line p-4">
      <ActionForm action={upload} submitLabel="Guardar logo">
        {/* El archivo final lo genera el editor; este input solo lo lleva al servidor. */}
        <input ref={fileRef} type="file" name="file" className="hidden" tabIndex={-1} aria-hidden />
        <input type="hidden" name="fill" value="1" />
        <input type="hidden" name="color" value={color} />

        <label className="w-fit cursor-pointer rounded-full border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-ice">
          {image ? "Elegir otra imagen" : "Elegir imagen"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
        </label>
        {error && <p className="text-xs text-danger">{error}</p>}

        {image && (
          <div className="flex flex-col items-center gap-3">
            <div className="relative" style={{ width: VIEW, height: VIEW }}>
              {/* Damero: muestra qué partes quedan transparentes. */}
              <div
                className="absolute inset-0 rounded-lg"
                style={{ backgroundImage: "repeating-conic-gradient(#e3e8f4 0% 25%, #ffffff 0% 50%)", backgroundSize: "16px 16px" }}
              />
              <canvas
                ref={viewRef}
                width={VIEW}
                height={VIEW}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                className="relative cursor-grab touch-none rounded-lg active:cursor-grabbing"
              />
              {/* Lo que queda fuera del círculo se oscurece: es lo que no se ve en el avatar. */}
              <div
                className="pointer-events-none absolute inset-0 rounded-lg"
                style={{
                  backgroundColor: "rgb(22 32 94 / 0.45)",
                  WebkitMaskImage: `radial-gradient(circle at center, transparent ${VIEW / 2 - 1}px, black ${VIEW / 2}px)`,
                  maskImage: `radial-gradient(circle at center, transparent ${VIEW / 2 - 1}px, black ${VIEW / 2}px)`,
                }}
              />
              <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90" />
            </div>
            <p className="text-[11px] text-muted">Arrastrá para mover · ruedita o la barra para el zoom</p>
            <label className="flex w-full max-w-[16rem] items-center gap-2 text-xs text-muted">
              −
              <input type="range" min={0.3} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-[var(--color-brand)]" aria-label="Zoom" />
              +
            </label>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-muted">Fondo:</span>
              {bgButton("blanco", "Blanco")}
              {bgButton("color", "Color de la marca")}
              {bgButton("transparente", "Transparente")}
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="text-xs text-muted hover:text-ink"
              >
                Centrar
              </button>
            </div>
            <label className="flex items-center gap-2 text-sm text-body">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
              Color del banner
            </label>
            <div className="h-8 w-full rounded-lg" style={{ backgroundImage: `radial-gradient(120% 160% at 0% 0%, ${color}f2 0%, ${color}b3 40%, ${color}4d 75%, ${color}1a 100%)` }} />
          </div>
        )}

        <PrepareOnSubmit prepare={prepareSubmit} disabled={!image} />
        <button type="button" onClick={() => setOpen(false)} className="w-fit text-xs text-muted hover:text-ink">
          Cancelar
        </button>
      </ActionForm>
    </div>
  );
}

/**
 * Engancha el envío del formulario (fase de captura) para generar el PNG del recorte antes de que
 * ActionForm arme el FormData. Si no hay imagen, frena el envío.
 */
function PrepareOnSubmit({ prepare, disabled }: { prepare: () => Promise<void>; disabled: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let ready = false;
    const onSubmit = (e: SubmitEvent) => {
      if (ready) {
        ready = false; // segunda pasada: ya está el archivo, que siga ActionForm
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (disabled) return;
      void prepare().then(() => {
        ready = true;
        form.requestSubmit();
      });
    };
    form.addEventListener("submit", onSubmit, { capture: true });
    return () => form.removeEventListener("submit", onSubmit, { capture: true });
  }, [prepare, disabled]);
  return <span ref={ref} hidden />;
}
