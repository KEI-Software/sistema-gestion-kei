import { sql } from "drizzle-orm";
import type { ClientKind } from "@/db/schema";

/**
 * Tipo efectivo de un registro de `clients`: el guardado o, si es null (registros anteriores a los
 * leads), "cliente" cuando tiene un proyecto en curso/pausado/terminado o algún pago cobrado; si no, "lead".
 *
 * Va con nombres calificados a mano: en subconsultas drizzle puede omitir el prefijo de tabla y
 * "status" quedaría ambiguo entre payments y projects.
 */
export const clientKindSql = sql<ClientKind>`coalesce("clients"."kind", case when exists(select 1 from "projects" "kp" where "kp"."client_id" = "clients"."id" and "kp"."status" in ('en_curso', 'pausado', 'terminado')) or exists(select 1 from "payments" "kpay" inner join "projects" "kpp" on "kpp"."id" = "kpay"."project_id" where "kpp"."client_id" = "clients"."id" and "kpay"."status" = 'cobrado') then 'cliente' else 'lead' end)`;
