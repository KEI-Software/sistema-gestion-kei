import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, index, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
};

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  // Perfil del integrante (todo opcional, se edita desde Equipo).
  email: text("email"),
  phone: text("phone"),
  role: text("role"), // cargo o especialidad
  bio: text("bio"),
  color: text("color"), // color del avatar (hex)
  ...timestamps,
});

/** El equipo son siempre estas personas: no se crean ni se borran perfiles desde la app. */
export const TEAM_SIZE = 3;

/** Colores disponibles para el avatar de cada perfil. */
export const PROFILE_COLORS = ["#3f7dff", "#0b7a55", "#a8590a", "#c4243f", "#7c3aed", "#0e7490"] as const;

/** Mensajes del canal interno del equipo. */
export const teamMessages = sqliteTable(
  "team_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    authorId: integer("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("team_messages_created_idx").on(t.createdAt)],
);

export const CLIENT_KINDS = ["cliente", "lead"] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number];

export const LEAD_STAGES = ["nuevo", "contactado", "demo_enviada", "propuesta_enviada", "perdido"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const clients = sqliteTable("clients", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(), // empresa o nombre del cliente
  contactName: text("contact_name"),
  email: text("email"),
  phone: text("phone"),
  website: text("website"),
  location: text("location"),
  notes: text("notes"),
  // Cliente o lead. null = registro anterior a los leads: el tipo se deduce de sus proyectos y pagos
  // (ver clientKindSql en queries.ts). Al cambiarlo a mano o convertirlo queda guardado.
  kind: text("kind", { enum: CLIENT_KINDS }),
  leadStage: text("lead_stage", { enum: LEAD_STAGES }).notNull().default("nuevo"),
  leadSource: text("lead_source"), // de dónde vino el lead (texto libre)
  // Logo / foto de perfil en Blob privado (se sirve por /clientes/[id]/logo) y color del banner (#rrggbb).
  logoPathname: text("logo_pathname"),
  logoContentType: text("logo_content_type"),
  brandColor: text("brand_color"),
  // true = el logo tiene fondo propio y llena el círculo del avatar; false = va sobre blanco con margen.
  // Opcional a propósito: una columna NOT NULL nueva hace que drizzle-kit push frene en el build.
  // null cuenta como false.
  logoFill: integer("logo_fill", { mode: "boolean" }),
  ...timestamps,
});

export const PROJECT_STATUSES = [
  "propuesta",
  "en_curso",
  "pausado",
  "terminado",
  "cancelado",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const CURRENCIES = ["USD", "ARS"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const projects = sqliteTable(
  "projects",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    status: text("status", { enum: PROJECT_STATUSES }).notNull().default("propuesta"),
    currency: text("currency", { enum: CURRENCIES }).notNull().default("USD"),
    // montos en centavos para evitar errores de redondeo
    budgetCents: integer("budget_cents").notNull().default(0),
    startDate: text("start_date"), // YYYY-MM-DD
    dueDate: text("due_date"), // YYYY-MM-DD
    ownerId: integer("owner_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("projects_client_idx").on(t.clientId)],
);

export const PAYMENT_METHODS = [
  "transferencia",
  "efectivo",
  "mercado_pago",
  "cripto",
  "paypal",
  "otro",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["cobrado", "pendiente"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const payments = sqliteTable(
  "payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD (fecha de cobro o vencimiento)
    method: text("method", { enum: PAYMENT_METHODS }).notNull().default("transferencia"),
    status: text("status", { enum: PAYMENT_STATUSES }).notNull().default("cobrado"),
    concept: text("concept"),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    // Dólar oficial (venta, Ámbito) al momento de cobrar: pesos por 1 USD, en centavos (1654,49 → 165449).
    // Queda fijo en el pago; null mientras esté pendiente o si no se pudo obtener.
    usdRateCents: integer("usd_rate_cents"),
    usdRateAt: integer("usd_rate_at", { mode: "timestamp" }),
    // Mes (YYYY-MM) si es un cobro generado por el mantenimiento mensual; null = pago común.
    maintenanceMonth: text("maintenance_month"),
    ...timestamps,
  },
  (t) => [
    index("payments_project_idx").on(t.projectId),
    // Un solo cobro de mantenimiento por mes y proyecto (los NULL no chocan entre sí).
    uniqueIndex("payments_project_maintenance_idx").on(t.projectId, t.maintenanceMonth),
  ],
);

export const MAINTENANCE_STATUSES = ["activo", "pausado"] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

/** Mantenimiento mensual de un proyecto: genera un pago pendiente por mes. Uno por proyecto. */
export const maintenancePlans = sqliteTable("maintenance_plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  amountCents: integer("amount_cents").notNull(), // por mes, en la moneda del proyecto
  dayOfMonth: integer("day_of_month").notNull(), // 1..28
  startMonth: text("start_month").notNull(), // YYYY-MM
  status: text("status", { enum: MAINTENANCE_STATUSES }).notNull().default("activo"),
  // Último mes (YYYY-MM) ya generado: así un mes borrado a mano no se vuelve a crear.
  generatedThrough: text("generated_through"),
  splitUserIds: text("split_user_ids").notNull().default("[]"), // JSON number[]
  createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});

export const EXPENSE_CATEGORIES = ["software", "marketing", "servicios", "impuestos", "otros"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** Gastos de la empresa (no pertenecen a un proyecto). */
export const expenses = sqliteTable(
  "expenses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(), // YYYY-MM-DD
    concept: text("concept").notNull(),
    category: text("category", { enum: EXPENSE_CATEGORIES }).notNull().default("otros"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency", { enum: CURRENCIES }).notNull().default("ARS"),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("expenses_date_idx").on(t.date)],
);

/** Quiénes participan en cada proyecto. */
export const projectMembers = sqliteTable(
  "project_members",
  {
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] })],
);

/** Parte de cada pago que le corresponde a cada participante. */
export const paymentShares = sqliteTable(
  "payment_shares",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    paymentId: integer("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    // Sin cascade: no se puede borrar un usuario que ya tiene cobros registrados.
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    amountCents: integer("amount_cents").notNull(),
    // Cómo se le pagó a esta persona. null = igual que el pago (moneda del proyecto, fecha y medio del pago).
    currency: text("currency", { enum: CURRENCIES }),
    date: text("date"),
    method: text("method", { enum: PAYMENT_METHODS }),
  },
  (t) => [uniqueIndex("payment_shares_payment_user_idx").on(t.paymentId, t.userId), index("payment_shares_user_idx").on(t.userId)],
);

/** Archivos adjuntos de un proyecto (presupuesto, contrato, etc.), guardados en Vercel Blob privado. */
export const PROJECT_FILE_KINDS = ["presupuesto", "contrato", "otro"] as const;
export type ProjectFileKind = (typeof PROJECT_FILE_KINDS)[number];

export const projectFiles = sqliteTable(
  "project_files",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: PROJECT_FILE_KINDS }).notNull().default("presupuesto"),
    // Ruta dentro del store de Blob (privado): no es una URL pública.
    pathname: text("pathname").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    uploadedById: integer("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("project_files_project_idx").on(t.projectId)],
);

export type User = typeof users.$inferSelect;
export type TeamMessage = typeof teamMessages.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type MaintenancePlan = typeof maintenancePlans.$inferSelect;

/**
 * Tokens personales para conectar Claude (MCP). Solo se guarda el hash (sha256): el token
 * completo se muestra una única vez al crearlo. Cada token actúa como la persona que lo creó.
 */
export const apiTokens = sqliteTable(
  "api_tokens",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    prefix: text("prefix").notNull(), // primeros caracteres, para reconocerlo en la lista
    lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
    revokedAt: integer("revoked_at", { mode: "timestamp" }),
    ...timestamps,
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)],
);

/** Registro de lo que se hizo por MCP (escrituras y borrados), para saber quién cambió qué. */
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    tokenId: integer("token_id"),
    tool: text("tool").notNull(),
    args: text("args").notNull(), // JSON sin campos sensibles
    ok: integer("ok", { mode: "boolean" }).notNull(),
    error: text("error"),
    ...timestamps,
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
);
