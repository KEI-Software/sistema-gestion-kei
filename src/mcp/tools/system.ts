import { z } from "zod";
import { is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "@/db/schema";
import { CLIENT_KINDS, CURRENCIES, LEAD_STAGES, MAINTENANCE_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, PROJECT_FILE_KINDS, PROJECT_STATUSES, TEAM_SIZE } from "@/db/schema";
import { getDashboard } from "@/lib/queries";
import { fetchOfficialSellRate } from "@/lib/dollar";
import { fail, ok } from "@/server/result";
import { defineTool } from "../define";
import { money, moneyByCurrency, paymentOut, todayAR } from "../present";

const SKIP_TABLES = new Set(["api_tokens", "audit_log"]);

export const systemTools = [
  defineTool({
    name: "describe_system",
    title: "Describir el sistema",
    description:
      "Empezá por acá: explica qué es KEI Management Studio, el modelo de datos (generado desde el schema real), los valores válidos de cada campo, las convenciones y las tools disponibles.",
    kind: "read",
    input: {},
    run: async (_a, ctx) => {
      const tables = (Object.values(schema) as unknown[])
        .filter((v): v is SQLiteTable => is(v, SQLiteTable))
        .map((t) => getTableConfig(t))
        .filter((t) => !SKIP_TABLES.has(t.name) && t.name !== "users")
        .map((t) => ({ table: t.name, columns: t.columns.map((c) => `${c.name}: ${c.getSQLType()}${c.notNull ? "" : " (opcional)"}`) }));
      return ok({
        about: "Sistema interno de KEI Software: clientes y leads, proyectos, pagos (cobrados y pendientes/cuotas), mantenimiento mensual, gastos de la empresa, equipo y chat del equipo.",
        you: ctx.actor.name,
        conventions: [
          "Los montos se mandan en unidades (1500.50 o '1.500,50') y se guardan en centavos. La moneda la define el proyecto (USD o ARS).",
          "Fechas siempre YYYY-MM-DD.",
          "Al crear/editar, los campos ausentes no se tocan; null o '' vacían el campo.",
          "La tabla clients guarda clientes y leads (kind). Un lead tiene etapa (leadStage) y origen (leadSource); pasa a cliente con clients_save kind: 'cliente', o solo cuando un proyecto suyo queda en curso.",
          "Un proyecto puede tener un mantenimiento mensual (maintenance_*): genera solo un pago pendiente por mes (maintenanceMonth = YYYY-MM). Esos cobros suman en cobrado/pendiente pero no descuentan del saldo del presupuesto.",
          "Un pago 'cobrado' guarda el dólar oficial venta de Ámbito del momento (cotización fija en el pago).",
          "Las tools que borran piden confirm: true y borran en cascada (cliente → proyectos → pagos y adjuntos).",
          `El equipo es fijo (${TEAM_SIZE} personas) y sus perfiles no se editan por MCP: solo se consultan con team_list.`,
          "Toda escritura queda registrada con tu nombre en el log de auditoría.",
        ],
        enums: {
          projectStatus: PROJECT_STATUSES,
          currency: CURRENCIES,
          paymentMethod: PAYMENT_METHODS,
          paymentStatus: PAYMENT_STATUSES,
          maintenanceStatus: MAINTENANCE_STATUSES,
          clientKind: CLIENT_KINDS,
          leadStage: LEAD_STAGES,
          projectFileKind: PROJECT_FILE_KINDS,
        },
        tables,
        tools: ctx.toolNames(),
      });
    },
  }),
  defineTool({
    name: "get_dashboard",
    title: "Resumen general",
    description: "Lo mismo que el Resumen de la web: cantidad de clientes y proyectos, cobrado del mes y saldo por cobrar por moneda, próximos vencimientos y últimos cobros.",
    kind: "read",
    input: { month: z.string().regex(/^\d{4}-\d{2}$/, "Usá YYYY-MM").optional().describe("Mes a consultar (YYYY-MM). Por defecto el actual.") },
    run: async ({ month }) => {
      const prefix = month ?? todayAR().slice(0, 7);
      const d = await getDashboard(prefix);
      return ok({
        month: prefix,
        counts: d.counts,
        collectedThisMonth: moneyByCurrency(d.collectedThisMonth),
        outstanding: moneyByCurrency(d.outstanding),
        upcomingPayments: d.upcoming.map(paymentOut),
        recentCollected: d.recent.map(paymentOut),
        activeProjects: d.active.map((p) => ({ ...p, budget: money(p.budgetCents, p.currency), paid: money(p.paidCents, p.currency), pending: money(p.pendingCents, p.currency) })),
      });
    },
  }),
  defineTool({
    name: "get_dollar_rate",
    title: "Dólar oficial",
    description: "Consulta ahora el dólar oficial (venta, Ámbito con respaldo dolarapi), el mismo que se guarda al cobrar un pago.",
    kind: "read",
    input: {},
    run: async () => {
      const cents = await fetchOfficialSellRate();
      return cents ? ok({ rate: money(cents, "ARS") }) : fail("No se pudo consultar el dólar en este momento");
    },
  }),
];
