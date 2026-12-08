import "server-only";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { db, clients, payments, projects, users, type Currency, type PaymentStatus, type ProjectStatus } from "@/db";

const paidSum = sql<number>`coalesce((select sum(${payments.amountCents}) from ${payments} where ${payments.projectId} = ${projects.id} and ${payments.status} = 'cobrado'), 0)`;
const pendingSum = sql<number>`coalesce((select sum(${payments.amountCents}) from ${payments} where ${payments.projectId} = ${projects.id} and ${payments.status} = 'pendiente'), 0)`;

export async function listClients() {
  return db
    .select({
      id: clients.id,
      name: clients.name,
      contactName: clients.contactName,
      email: clients.email,
      phone: clients.phone,
      projectCount: sql<number>`(select count(*) from ${projects} where ${projects.clientId} = ${clients.id})`,
      activeCount: sql<number>`(select count(*) from ${projects} where ${projects.clientId} = ${clients.id} and ${projects.status} = 'en_curso')`,
    })
    .from(clients)
    .orderBy(asc(clients.name));
}

export async function listClientOptions() {
  return db.select({ id: clients.id, name: clients.name }).from(clients).orderBy(asc(clients.name));
}

export async function getClient(id: number) {
  return db.select().from(clients).where(eq(clients.id, id)).get();
}

export async function listUsers() {
  return db.select({ id: users.id, name: users.name }).from(users).orderBy(asc(users.id));
}

export async function listProjects(filters: { status?: ProjectStatus; clientId?: number } = {}) {
  const where: SQL[] = [];
  if (filters.status) where.push(eq(projects.status, filters.status));
  if (filters.clientId) where.push(eq(projects.clientId, filters.clientId));
  return db
    .select({
      id: projects.id,
      name: projects.name,
      status: projects.status,
      currency: projects.currency,
      budgetCents: projects.budgetCents,
      dueDate: projects.dueDate,
      clientId: projects.clientId,
      clientName: clients.name,
      ownerName: users.name,
      paidCents: paidSum,
      pendingCents: pendingSum,
    })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(users, eq(users.id, projects.ownerId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(
      sql`case ${projects.status} when 'en_curso' then 0 when 'propuesta' then 1 when 'pausado' then 2 when 'terminado' then 3 else 4 end`,
      desc(projects.createdAt),
    );
}

export async function getProject(id: number) {
  return db
    .select({
      project: projects,
      clientName: clients.name,
      ownerName: users.name,
      paidCents: paidSum,
      pendingCents: pendingSum,
    })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(users, eq(users.id, projects.ownerId))
    .where(eq(projects.id, id))
    .get();
}

export async function listPayments(filters: { projectId?: number; status?: PaymentStatus; currency?: Currency } = {}) {
  const where: SQL[] = [];
  if (filters.projectId) where.push(eq(payments.projectId, filters.projectId));
  if (filters.status) where.push(eq(payments.status, filters.status));
  if (filters.currency) where.push(eq(projects.currency, filters.currency));
  return db
    .select({
      id: payments.id,
      amountCents: payments.amountCents,
      date: payments.date,
      method: payments.method,
      status: payments.status,
      concept: payments.concept,
      projectId: projects.id,
      projectName: projects.name,
      currency: projects.currency,
      clientId: clients.id,
      clientName: clients.name,
      createdByName: users.name,
    })
    .from(payments)
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(users, eq(users.id, payments.createdById))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(payments.date), desc(payments.id));
}

export type MoneyByCurrency = Partial<Record<Currency, number>>;

export async function getDashboard(monthPrefix: string) {
  const [counts] = await db
    .select({
      clients: sql<number>`(select count(*) from ${clients})`,
      active: sql<number>`(select count(*) from ${projects} where ${projects.status} = 'en_curso')`,
      proposals: sql<number>`(select count(*) from ${projects} where ${projects.status} = 'propuesta')`,
    })
    .from(sql`(select 1)`);

  const monthRows = await db
    .select({ currency: projects.currency, total: sql<number>`sum(${payments.amountCents})` })
    .from(payments)
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .where(and(eq(payments.status, "cobrado"), sql`${payments.date} like ${monthPrefix + "%"}`))
    .groupBy(projects.currency);

  // Saldo por cobrar de proyectos activos/terminados: presupuesto - cobrado
  const balanceRows = await db
    .select({ currency: projects.currency, total: sql<number>`sum(max(${projects.budgetCents} - ${paidSum}, 0))` })
    .from(projects)
    .where(sql`${projects.status} in ('en_curso', 'pausado', 'terminado')`)
    .groupBy(projects.currency);

  const toMap = (rows: { currency: Currency; total: number }[]) =>
    Object.fromEntries(rows.map((r) => [r.currency, Number(r.total)])) as MoneyByCurrency;

  const upcoming = await listPayments({ status: "pendiente" });
  const recent = (await listPayments({ status: "cobrado" })).slice(0, 6);
  const active = await listProjects({ status: "en_curso" });

  return {
    counts,
    collectedThisMonth: toMap(monthRows),
    outstanding: toMap(balanceRows),
    upcoming: upcoming.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6),
    recent,
    active,
  };
}
