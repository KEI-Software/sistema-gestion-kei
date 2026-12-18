import "server-only";
import { and, asc, desc, getTableColumns, gt, eq, inArray, sql, type SQL } from "drizzle-orm";
import { clientKindSql } from "@/server/client-kind";
import { db, clients, expenses, payments, projects, users, projectMembers, paymentShares, projectFiles, teamMessages, type Currency, type ExpenseCategory, type PaymentMethod, type PaymentStatus, type ProjectStatus, type ClientKind, type LeadStage } from "@/db";

// En subconsultas correlacionadas, drizzle omite el prefijo de tabla en selects de una sola tabla y la
// columna se resolvería contra la tabla interna. Por eso las referencias externas van calificadas a mano.
const outerProjectId = sql.raw('"projects"."id"');
const outerClientId = sql.raw('"clients"."id"');
const paidSum = sql<number>`coalesce((select sum(${payments.amountCents}) from ${payments} where ${payments.projectId} = ${outerProjectId} and ${payments.status} = 'cobrado'), 0)`;
const pendingSum = sql<number>`coalesce((select sum(${payments.amountCents}) from ${payments} where ${payments.projectId} = ${outerProjectId} and ${payments.status} = 'pendiente'), 0)`;
// Solo el desarrollo (sin los cobros de mantenimiento mensual): es lo que se descuenta del presupuesto.
const devPaidSum = sql<number>`coalesce((select sum(${payments.amountCents}) from ${payments} where ${payments.projectId} = ${outerProjectId} and ${payments.status} = 'cobrado' and ${payments.maintenanceMonth} is null), 0)`;
const devPendingSum = sql<number>`coalesce((select sum(${payments.amountCents}) from ${payments} where ${payments.projectId} = ${outerProjectId} and ${payments.status} = 'pendiente' and ${payments.maintenanceMonth} is null), 0)`;

/** Clientes y leads. `kind` es el tipo efectivo (ver clientKindSql). Los leads perdidos van al final. */
export async function listClients(filters: { kind?: ClientKind; leadStage?: LeadStage } = {}) {
  const where: SQL[] = [];
  if (filters.kind) where.push(sql`${clientKindSql} = ${filters.kind}`);
  if (filters.leadStage) where.push(eq(clients.leadStage, filters.leadStage));
  return db
    .select({
      id: clients.id,
      name: clients.name,
      contactName: clients.contactName,
      email: clients.email,
      phone: clients.phone,
      kind: clientKindSql,
      leadStage: clients.leadStage,
      leadSource: clients.leadSource,
      brandColor: clients.brandColor,
      logoPathname: clients.logoPathname,
      logoFill: clients.logoFill,
      projectCount: sql<number>`(select count(*) from ${projects} where ${projects.clientId} = ${outerClientId})`,
      activeCount: sql<number>`(select count(*) from ${projects} where ${projects.clientId} = ${outerClientId} and ${projects.status} = 'en_curso')`,
    })
    .from(clients)
    .where(where.length ? and(...where) : undefined)
    .orderBy(sql`case when ${clientKindSql} = 'lead' and ${clients.leadStage} = 'perdido' then 1 else 0 end`, asc(clients.name));
}

/** Cuántos clientes y cuántos leads hay (para las pestañas). */
export async function countClientsByKind() {
  const rows = await db.select({ kind: clientKindSql, n: sql<number>`count(*)` }).from(clients).groupBy(clientKindSql);
  const out: Record<ClientKind, number> = { cliente: 0, lead: 0 };
  for (const r of rows) out[r.kind] = Number(r.n);
  return out;
}

export async function listClientOptions() {
  return db.select({ id: clients.id, name: clients.name, kind: clientKindSql }).from(clients).orderBy(asc(clients.name));
}

/** Un registro con su tipo efectivo. */
export async function getClient(id: number) {
  return db
    .select({ ...getTableColumns(clients), kind: clientKindSql })
    .from(clients)
    .where(eq(clients.id, id))
    .get();
}

export async function listUsers() {
  // pending: participante cargado de antemano que todavía no se registró (sin contraseña).
  return db
    .select({ id: users.id, name: users.name, color: users.color, pending: sql<boolean>`${users.passwordHash} = ''` })
    .from(users)
    .orderBy(asc(users.id));
}

/** Los perfiles del equipo, con los datos editables. */
export async function listTeam() {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      phone: users.phone,
      role: users.role,
      bio: users.bio,
      color: users.color,
      pending: sql<boolean>`${users.passwordHash} = ''`,
    })
    .from(users)
    .orderBy(asc(users.id));
  // SQLite devuelve 0/1: lo pasamos a boolean real para poder usarlo en el JSX.
  return rows.map((r) => ({ ...r, pending: Boolean(r.pending) }));
}

/** Cuentas cargadas de antemano que todavía no se registraron (sin contraseña). */
export async function listPendingUsers() {
  return db
    .select({ id: users.id, username: users.username, name: users.name })
    .from(users)
    .where(sql`${users.passwordHash} = ''`)
    .orderBy(asc(users.id));
}

export async function countUsers() {
  const row = await db.select({ n: sql<number>`count(*)` }).from(users).get();
  return Number(row?.n ?? 0);
}

export async function getTeamMember(id: number) {
  return (await listTeam()).find((u) => u.id === id);
}

/** Mensajes del canal: los últimos `limit`, o los posteriores a `afterId` (para el refresco). */
export async function listMessages(opts: { afterId?: number; limit?: number } = {}) {
  const rows = await db
    .select()
    .from(teamMessages)
    .where(opts.afterId ? gt(teamMessages.id, opts.afterId) : undefined)
    .orderBy(desc(teamMessages.id))
    .limit(opts.limit ?? 100);
  return rows
    .reverse()
    .map((m) => ({ id: m.id, authorId: m.authorId, body: m.body, createdAt: m.createdAt.getTime() }));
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
      clientBrandColor: clients.brandColor,
      clientLogoPathname: clients.logoPathname,
      clientLogoFill: clients.logoFill,
      ownerName: users.name,
      paidCents: paidSum,
      pendingCents: pendingSum,
      devPaidCents: devPaidSum,
      devPendingCents: devPendingSum,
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
      devPaidCents: devPaidSum,
      devPendingCents: devPendingSum,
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
      usdRateCents: payments.usdRateCents,
      usdRateAt: payments.usdRateAt,
      maintenanceMonth: payments.maintenanceMonth,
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
      // Solo clientes (sin leads), con el tipo efectivo.
      clients: sql<number>`(select count(*) from ${clients} where ${clientKindSql} = 'cliente')`,
      leads: sql<number>`(select count(*) from ${clients} where ${clientKindSql} = 'lead' and ${clients.leadStage} != 'perdido')`,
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
    .select({ currency: projects.currency, total: sql<number>`sum(max(${projects.budgetCents} - ${devPaidSum}, 0))` })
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

// ---------- Gastos ----------

/** Gastos de un mes (YYYY-MM) con lo gastado, lo cobrado y el resultado por moneda. */
export async function getExpensesMonth(monthPrefix: string, category?: ExpenseCategory) {
  const monthLike = sql`${expenses.date} like ${monthPrefix + "%"}`;
  const rows = await db
    .select({
      id: expenses.id,
      date: expenses.date,
      concept: expenses.concept,
      category: expenses.category,
      amountCents: expenses.amountCents,
      currency: expenses.currency,
      createdByName: users.name,
    })
    .from(expenses)
    .leftJoin(users, eq(users.id, expenses.createdById))
    .where(category ? and(monthLike, eq(expenses.category, category)) : monthLike)
    .orderBy(desc(expenses.date), desc(expenses.id));

  const collectedRows = await db
    .select({ currency: projects.currency, total: sql<number>`sum(${payments.amountCents})` })
    .from(payments)
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .where(and(eq(payments.status, "cobrado"), sql`${payments.date} like ${monthPrefix + "%"}`))
    .groupBy(projects.currency);

  const spent: MoneyByCurrency = {};
  for (const r of rows) spent[r.currency] = (spent[r.currency] ?? 0) + r.amountCents;
  const collected: MoneyByCurrency = Object.fromEntries(collectedRows.map((r) => [r.currency, Number(r.total)]));
  const result: MoneyByCurrency = {};
  for (const c of new Set([...Object.keys(spent), ...Object.keys(collected)]) as Set<Currency>) result[c] = (collected[c] ?? 0) - (spent[c] ?? 0);
  return { rows, spent, collected, result };
}

// ---------- Participantes y reparto ----------

export async function getProjectMemberIds(projectId: number) {
  const rows = await db.select({ userId: projectMembers.userId }).from(projectMembers).where(eq(projectMembers.projectId, projectId));
  return rows.map((r) => r.userId);
}

export async function listProjectMembers(projectId: number) {
  return db
    .select({ id: users.id, name: users.name })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(asc(users.id));
}

/** currency/date/method en null = igual que el pago. */
export type ShareRow = {
  paymentId: number;
  userId: number;
  userName: string;
  amountCents: number;
  currency: Currency | null;
  date: string | null;
  method: PaymentMethod | null;
};

// Moneda y fecha efectivas de cada parte (la del pago si no se cargó otra).
const shareCurrency = sql<Currency>`coalesce(${paymentShares.currency}, ${projects.currency})`;
const shareDate = sql<string>`coalesce(${paymentShares.date}, ${payments.date})`;

/** Reparto de varios pagos, agrupado por id de pago. */
export async function getSharesByPayment(paymentIds: number[]) {
  const map = new Map<number, ShareRow[]>();
  if (!paymentIds.length) return map;
  const rows = await db
    .select({
      paymentId: paymentShares.paymentId,
      userId: paymentShares.userId,
      userName: users.name,
      amountCents: paymentShares.amountCents,
      currency: paymentShares.currency,
      date: paymentShares.date,
      method: paymentShares.method,
    })
    .from(paymentShares)
    .innerJoin(users, eq(users.id, paymentShares.userId))
    .where(inArray(paymentShares.paymentId, paymentIds))
    .orderBy(asc(users.id));
  for (const r of rows) map.set(r.paymentId, [...(map.get(r.paymentId) ?? []), r]);
  return map;
}

export type ParticipantTotals = { userId: number; userName: string; currency: Currency; cobrado: number; pendiente: number };

/** Cuánto le tocó a cada participante (cobrado y pendiente), por moneda. */
export async function getParticipantTotals(filters: { projectId?: number; currency?: Currency; status?: PaymentStatus } = {}) {
  const where: SQL[] = [];
  if (filters.projectId) where.push(eq(payments.projectId, filters.projectId));
  if (filters.currency) where.push(sql`${shareCurrency} = ${filters.currency}`);
  if (filters.status) where.push(eq(payments.status, filters.status));
  const rows = await db
    .select({
      userId: users.id,
      userName: users.name,
      currency: shareCurrency,
      cobrado: sql<number>`coalesce(sum(case when ${payments.status} = 'cobrado' then ${paymentShares.amountCents} end), 0)`,
      pendiente: sql<number>`coalesce(sum(case when ${payments.status} = 'pendiente' then ${paymentShares.amountCents} end), 0)`,
    })
    .from(paymentShares)
    .innerJoin(payments, eq(payments.id, paymentShares.paymentId))
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .innerJoin(users, eq(users.id, paymentShares.userId))
    .where(where.length ? and(...where) : undefined)
    .groupBy(users.id, shareCurrency)
    .orderBy(asc(users.id), shareCurrency);
  return rows.map((r) => ({ ...r, cobrado: Number(r.cobrado), pendiente: Number(r.pendiente) })) as ParticipantTotals[];
}

/** Lo que cobró un usuario en un mes (YYYY-MM), por moneda. */
export async function getMyCollectedInMonth(userId: number, monthPrefix: string) {
  const rows = await db
    .select({ currency: shareCurrency, total: sql<number>`sum(${paymentShares.amountCents})` })
    .from(paymentShares)
    .innerJoin(payments, eq(payments.id, paymentShares.paymentId))
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .where(and(eq(paymentShares.userId, userId), eq(payments.status, "cobrado"), sql`${shareDate} like ${monthPrefix + "%"}`))
    .groupBy(shareCurrency);
  return Object.fromEntries(rows.map((r) => [r.currency, Number(r.total)])) as MoneyByCurrency;
}

/** Un pago con su proyecto y su reparto, para editarlo. */
export async function getPaymentForEdit(id: number) {
  const row = await db
    .select({
      payment: payments,
      projectName: projects.name,
      currency: projects.currency,
      clientName: clients.name,
    })
    .from(payments)
    .innerJoin(projects, eq(projects.id, payments.projectId))
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(eq(payments.id, id))
    .get();
  if (!row) return undefined;
  const shares = await db
    .select({
      userId: paymentShares.userId,
      amountCents: paymentShares.amountCents,
      currency: paymentShares.currency,
      date: paymentShares.date,
      method: paymentShares.method,
    })
    .from(paymentShares)
    .where(eq(paymentShares.paymentId, id));
  return { ...row, shares };
}

/** Proyectos para elegir al registrar un pago desde Pagos (con moneda y participantes). */
export async function listProjectOptionsForPayment() {
  const rows = await db
    .select({ id: projects.id, name: projects.name, currency: projects.currency, clientName: clients.name, status: projects.status })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .orderBy(
      sql`case ${projects.status} when 'en_curso' then 0 when 'propuesta' then 1 when 'pausado' then 2 when 'terminado' then 3 else 4 end`,
      asc(projects.name),
    );
  const members = await db.select({ projectId: projectMembers.projectId, userId: projectMembers.userId }).from(projectMembers);
  return rows.map((r) => ({ ...r, memberIds: members.filter((m) => m.projectId === r.id).map((m) => m.userId) }));
}

/** Adjuntos de un proyecto, del más nuevo al más viejo. */
export async function listProjectFiles(projectId: number) {
  return db
    .select({
      id: projectFiles.id,
      kind: projectFiles.kind,
      fileName: projectFiles.fileName,
      contentType: projectFiles.contentType,
      size: projectFiles.size,
      createdAt: projectFiles.createdAt,
      uploadedByName: users.name,
    })
    .from(projectFiles)
    .leftJoin(users, eq(users.id, projectFiles.uploadedById))
    .where(eq(projectFiles.projectId, projectId))
    .orderBy(desc(projectFiles.id));
}
