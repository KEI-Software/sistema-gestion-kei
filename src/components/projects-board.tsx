import Link from "next/link";
import { PROJECT_STATUSES, type ProjectStatus } from "@/db/schema";
import { setProjectStatus } from "@/lib/actions";
import { formatDate, formatMoney, projectStatusLabel, projectStatusTone, todayISO } from "@/lib/format";
import type { listProjects } from "@/lib/queries";
import { Avatar, clientLook, colorFor } from "./avatar";
import { KanbanBoard, Pill } from "./kanban-board";
import { StatusMenu } from "./status-menu";

type ProjectRow = Awaited<ReturnType<typeof listProjects>>[number];

const DOT: Record<ProjectStatus, string> = {
  propuesta: "var(--color-info)",
  en_curso: "var(--color-success)",
  pausado: "var(--color-warning)",
  terminado: "var(--color-faint)",
  cancelado: "var(--color-danger)",
};

const OPEN: ProjectStatus[] = ["propuesta", "en_curso", "pausado"];

export function ProjectsBoard({ rows }: { rows: ProjectRow[] }) {
  const today = todayISO();
  return (
    <KanbanBoard
      itemLabel="proyecto"
      addHref="/proyectos/nuevo"
      emptyHint="Sin proyectos"
      columns={PROJECT_STATUSES.map((s) => ({ status: s, label: projectStatusLabel[s], dot: DOT[s] }))}
      onMove={setProjectStatus}
      cards={rows.map((p) => {
        const pct = p.budgetCents > 0 ? Math.min(100, Math.round((p.devPaidCents / p.budgetCents) * 100)) : 0;
        const overdue = !!p.dueDate && p.dueDate < today && OPEN.includes(p.status);
        return {
          id: p.id,
          status: p.status,
          content: (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium tabular-nums text-faint">PRY-{p.id}</span>
                {p.ownerName && (
                  <span title={`Responsable: ${p.ownerName}`}>
                    <Avatar name={p.ownerName} color={colorFor(p.ownerName)} size={22} />
                  </span>
                )}
              </div>
              <Link href={`/proyectos/${p.id}`} draggable={false} className="text-sm font-semibold leading-snug text-ink hover:underline">
                {p.name}
              </Link>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusMenu value={p.status} options={PROJECT_STATUSES} labels={projectStatusLabel} tones={projectStatusTone} onChange={setProjectStatus.bind(null, p.id)} label="Estado del proyecto" />
                <Pill tone={overdue ? "border-danger/40 text-danger" : undefined} title="Fecha de entrega">
                  <CalendarIcon />
                  {p.dueDate ? formatDate(p.dueDate) : "Sin entrega"}
                </Pill>
              </div>
              <Link href={`/clientes/${p.clientId}`} draggable={false} className="flex items-center gap-1.5 text-xs text-muted hover:text-ink hover:underline">
                <Avatar name={p.clientName} color={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).color} src={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).logoUrl} fill={clientLook({ id: p.clientId, name: p.clientName, brandColor: p.clientBrandColor, logoPathname: p.clientLogoPathname, logoFill: p.clientLogoFill }).logoFill} size={16} />
                <span className="truncate">{p.clientName}</span>
              </Link>
              <div>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
                  <span className="whitespace-nowrap text-ink">{formatMoney(p.devPaidCents, p.currency)}</span>
                  <span className="whitespace-nowrap text-muted">/ {formatMoney(p.budgetCents, p.currency)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-ice" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Cobrado">
                  <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
          ),
        };
      })}
    />
  );
}

export function CalendarIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3 w-3 shrink-0">
      <rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
