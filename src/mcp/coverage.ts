/**
 * Mapa de cobertura MCP. `npm run mcp:check` (y el test de cobertura) fallan si:
 *  - una función exportada de actions.ts / file-actions.ts no está acá,
 *  - una tabla del schema no está acá,
 *  - una tool mencionada acá no existe en el registro.
 * Al sumar funcionalidad nueva: creá sus tools y agregá la entrada correspondiente.
 */
export type Excluded = { excluded: string };

/** Acción de la web → tool equivalente (o motivo por el que no se expone). */
export const ACTION_COVERAGE: Record<string, string | Excluded> = {
  // Cuenta y credenciales: solo desde la web.
  login: { excluded: "Autenticación: el MCP usa tokens" },
  register: { excluded: "Alta de cuentas: solo desde la web con el código del equipo" },
  logout: { excluded: "Sesión web" },
  changePassword: { excluded: "Las contraseñas no se tocan por MCP" },
  createApiToken: { excluded: "Un token no puede crear otros tokens: se gestionan desde la web" },
  revokeApiToken: { excluded: "Un token no puede revocar tokens: se gestionan desde la web" },
  saveProfile: { excluded: "Decisión del equipo: los perfiles de las personas solo se editan desde la web" },
  // Chat
  postMessage: "chat_post",
  deleteMessage: "chat_delete_own",
  // Clientes
  saveClient: "clients_save",
  deleteClient: "clients_delete",
  setLeadStage: "clients_save",
  convertToClient: "clients_save",
  uploadClientLogo: "clients_logo_upload",
  deleteClientLogo: "clients_logo_delete",
  // Proyectos
  saveProject: "projects_save",
  deleteProject: "projects_delete",
  setProjectStatus: "projects_set_status",
  // Pagos
  addPayment: "payments_add",
  addPaymentWithProject: "payments_add",
  updatePayment: "payments_update",
  createInstallments: "payments_create_installments",
  setPaymentStatus: "payments_set_status",
  markPaymentCollected: "payments_set_status",
  deletePayment: "payments_delete",
  // Mantenimiento mensual
  saveMaintenance: "maintenance_save",
  setMaintenanceStatus: "maintenance_set_status",
  deleteMaintenance: "maintenance_delete",
  // Gastos
  saveExpense: "expenses_save",
  deleteExpense: "expenses_delete",
  // Adjuntos
  uploadProjectFile: "project_files_upload",
  deleteProjectFile: "project_files_delete",
};

/** Tabla del schema → tools que la cubren (o motivo de exclusión). */
export const TABLE_COVERAGE: Record<string, string[] | Excluded> = {
  users: ["team_list"], // solo lectura, a propósito
  team_messages: ["chat_list", "chat_post", "chat_delete_own"],
  clients: ["clients_list", "clients_get", "clients_save", "clients_delete", "clients_logo_upload", "clients_logo_delete"],
  projects: ["projects_list", "projects_get", "projects_save", "projects_set_status", "projects_delete"],
  project_members: ["projects_save"],
  payments: ["payments_list", "payments_get", "payments_add", "payments_update", "payments_set_status", "payments_create_installments", "payments_delete"],
  payment_shares: ["payments_add", "payments_update", "payments_totals_by_participant"],
  maintenance_plans: ["maintenance_get", "maintenance_save", "maintenance_set_status", "maintenance_delete"],
  expenses: ["expenses_list", "expenses_save", "expenses_delete"],
  project_files: ["project_files_list", "project_files_get", "project_files_upload", "project_files_delete"],
  api_tokens: { excluded: "Credenciales: se gestionan solo desde la web" },
  audit_log: { excluded: "Registro interno del propio MCP" },
};

/** Ninguna tool puede tocar credenciales ni perfiles de las personas. */
export const FORBIDDEN_TOOL_NAME = /profile|perfil|password|contrasena|token|user_(create|update|delete)|users_(create|update|delete)|team_(update|save|edit|delete|create)/;
