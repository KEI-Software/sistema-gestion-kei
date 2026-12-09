"use client";

import { useState } from "react";
import { PaymentSplitFields } from "./payment-split-fields";
import { Field, inputClass } from "./ui";

type ProjectOption = { id: number; name: string; clientName: string; currency: string; memberIds: number[] };

/** Selector de proyecto + monto y reparto. Al cambiar de proyecto se tildan sus participantes. */
export function ProjectPaymentFields({
  projects,
  people,
  initialProjectId,
}: {
  projects: ProjectOption[];
  people: { id: number; name: string }[];
  initialProjectId?: number;
}) {
  const [projectId, setProjectId] = useState<number | "">(projects.some((p) => p.id === initialProjectId) ? initialProjectId! : "");
  const project = projects.find((p) => p.id === projectId);

  return (
    <>
      <Field label="Proyecto *">
        <select
          name="projectId"
          required
          value={projectId}
          onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : "")}
          className={inputClass}
        >
          <option value="">Elegí un proyecto…</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {p.clientName} ({p.currency})
            </option>
          ))}
        </select>
      </Field>
      {project ? (
        <PaymentSplitFields key={project.id} people={people} defaultIds={project.memberIds} currency={project.currency} />
      ) : (
        <p className="text-sm text-muted">Elegí el proyecto para cargar el monto y el reparto.</p>
      )}
    </>
  );
}
