import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./crm-api.ps1", import.meta.url));
const pwsh = process.env.DATNYA_PWSH || "pwsh";
const text = (description) => ({ type: "string", description });
const prospect = {
  prospect_id: text("UUID del prospecto existente. Omite para crear."),
  name: text(
    "Nombre del contacto o empresa si es la única información conocida.",
  ),
  company: text("Nombre real de la empresa, si se conoce."),
  sector: text("Rubro de la empresa."),
  role: text("Cargo del contacto."),
  phone: text("Número de teléfono, conserva el prefijo."),
  email: text("Correo electrónico."),
  channel: text("Red de contacto, por ejemplo LinkedIn."),
  market: text("País o mercado."),
  service: text("Servicio de interés; omite si se desconoce."),
  stage: {
    type: "string",
    enum: [
      "Por contactar",
      "Primera interacción",
      "Reunión y propuesta",
      "Seguimiento",
      "Servicio cerrado",
      "Descartado",
    ],
  },
  last_contact_on: text("Fecha real de la última conversación, AAAA-MM-DD."),
  follow_on: text("Próximo seguimiento, AAAA-MM-DD."),
  follow_type: text("Próxima acción acordada."),
};
const schema = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const tools = [
  {
    name: "crm_estado_conexion",
    description:
      "Comprueba la conexión privada y la fecha local actual en Lima.",
    inputSchema: schema({}),
    action: "ping",
    readOnly: true,
  },
  {
    name: "crm_buscar_prospectos",
    description:
      "Busca por nombre del contacto o empresa. Úsalo para identificar un prospecto antes de actualizarlo.",
    inputSchema: schema({ query: text("Nombre o empresa a buscar.") }, [
      "query",
    ]),
    action: "find_prospects",
    readOnly: true,
  },
  {
    name: "crm_guardar_prospecto",
    description:
      "Crea un prospecto o actualiza solo los datos suministrados de un prospecto identificado por UUID.",
    inputSchema: schema(prospect),
    action: "save_prospect",
  },
  {
    name: "crm_consultar_borrador",
    description:
      "Lee el mensaje de presentación o seguimiento guardado en la ficha del prospecto, por UUID.",
    inputSchema: schema(
      { prospect_id: text("UUID del prospecto existente.") },
      ["prospect_id"],
    ),
    action: "get_draft",
    readOnly: true,
  },
  {
    name: "crm_guardar_borrador",
    description:
      "Guarda o actualiza únicamente el borrador editable de un prospecto existente. No envía mensajes ni registra una interacción.",
    inputSchema: schema(
      {
        prospect_id: text("UUID del prospecto existente."),
        message: text("Texto completo del borrador."),
      },
      ["prospect_id", "message"],
    ),
    action: "save_draft",
  },
  {
    name: "crm_agendar_reunion",
    description:
      "Programa una reunión a una hora de Lima. Si aportas nombre o UUID, integra la cita como seguimiento del prospecto y crea su ficha si es nueva. Para una reunión personal, usa solo título. La fecha y hora son obligatorias.",
    inputSchema: schema(
      {
        ...prospect,
        date: text("Fecha AAAA-MM-DD."),
        time: text("Hora local de Lima en formato HH:MM, 24 horas."),
        title: text("Título de la reunión, opcional si se da nombre o UUID."),
        description: text("Detalle para reunión independiente."),
      },
      ["date", "time"],
    ),
    action: "schedule",
  },
  {
    name: "crm_consultar_reuniones",
    description:
      "Consulta reuniones y próximos seguimientos registrados en un periodo de hasta 92 días.",
    inputSchema: schema({
      from: text("Fecha inicial AAAA-MM-DD."),
      to: text("Fecha final AAAA-MM-DD."),
    }),
    action: "list_appointments",
    readOnly: true,
  },
];
function callApi(action, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      pwsh,
      ["-NoProfile", "-NonInteractive", "-File", script, "-Action", action],
      { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
    );
    let stdout = "";
    child.stdout.on("data", (chunk) => (stdout += chunk.toString()));
    child.stderr.on("data", () => {}); // Do not forward credentials or terminal diagnostics.
    child.on("error", () =>
      reject(new Error("No se pudo iniciar el conector local.")),
    );
    child.on("close", () => {
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        reject(new Error("La plataforma no devolvió una respuesta válida."));
      }
    });
    child.stdin.end(JSON.stringify(args ?? {}));
  });
}
function validate(tool, args) {
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw new Error("Argumentos inválidos.");
  for (const field of Object.keys(args)) {
    if (
      !(field in tool.inputSchema.properties) ||
      typeof args[field] !== "string"
    )
      throw new Error("Campo no permitido: " + field);
  }
  for (const field of tool.inputSchema.required)
    if (!args[field]?.trim()) throw new Error("Falta el campo " + field);
}
const io = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
  terminal: false,
});
const reply = (id, result) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
for await (const line of io) {
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    continue;
  }
  if (request.id === undefined) continue;
  const { id, method, params = {} } = request;
  try {
    if (method === "initialize")
      reply(id, {
        protocolVersion: params.protocolVersion ?? "2025-11-25",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "Gestion de Clientes Datnya", version: "1.1.0" },
        instructions:
          "Conexión al CRM y las reuniones. Usa la fecha y hora de Lima. Mantén desconocido lo no indicado. Busca antes de actualizar y usa UUID para prospectos existentes. Declara el resultado después de recibir confirmación de la API.",
      });
    else if (method === "ping") reply(id, {});
    else if (method === "tools/list")
      reply(id, {
        tools: tools.map(({ name, description, inputSchema, readOnly }) => ({
          name,
          description,
          inputSchema,
          annotations: {
            readOnlyHint: !!readOnly,
            destructiveHint: false,
            openWorldHint: false,
          },
        })),
      });
    else if (method === "tools/call") {
      const tool = tools.find((item) => item.name === params.name);
      if (!tool) throw new Error("Herramienta no permitida.");
      const args = params.arguments ?? {};
      validate(tool, args);
      const data = await callApi(tool.action, args);
      reply(id, {
        content: [{ type: "text", text: JSON.stringify(data) }],
        isError: !!data?.error,
      });
    } else
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: "Método no disponible" },
        }) + "\n",
      );
  } catch (error) {
    reply(id, {
      content: [{ type: "text", text: error.message }],
      isError: true,
    });
  }
}
