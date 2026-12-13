import { listTeam } from "@/lib/queries";
import { ok } from "@/server/result";
import { defineTool } from "../define";

export const teamTools = [
  defineTool({
    name: "team_list",
    title: "Ver el equipo",
    description: "Integrantes del equipo (id, nombre, usuario, cargo, contacto). Solo lectura: los perfiles se editan desde la web. Los ids sirven para responsables, participantes y repartos.",
    kind: "read",
    input: {},
    run: async () => ok(await listTeam()),
  }),
];
