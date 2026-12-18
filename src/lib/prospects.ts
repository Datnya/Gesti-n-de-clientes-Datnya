export const stages = [
  "Por contactar", "Primera interacción", "Reunión y propuesta", "Seguimiento",
  "Servicio cerrado", "Descartado",
] as const;

export const qualification = [
  ["target_fit", "Coincide con el cliente ideal"],
  ["need_confirmed", "La empresa confirmó la necesidad"],
  ["decision_access", "Tengo acceso a quien decide"],
  ["recurring_potential", "Hay interés en soporte mensual"],
] as const;

export const prospectFields = [
  "name", "service", "contact", "stage", "meeting_on", "follow_on", "follow_type", "notes",
  "company", "role", "market", "segment", "source", "linkedin_url", "signal",
  "last_contact_on", "message_draft",
] as const;

type ProspectField = (typeof prospectFields)[number];
type QualificationField = (typeof qualification)[number][0];
export type Prospect = Record<ProspectField, string | null> &
  Record<QualificationField, boolean> & { id: string };

export function qualificationScore(prospect: Partial<Prospect>) {
  return qualification.filter(([field]) => prospect[field]).length;
}

export function isFollowUpDue(prospect: Partial<Prospect>, date: string) {
  return Boolean(prospect.follow_on && prospect.follow_on <= date &&
    prospect.stage !== "Servicio cerrado" && prospect.stage !== "Descartado");
}

export function normalizeLinkedIn(value: string): string | null {
  if (!value) return null;
  const url = new URL(value.includes("://") ? value : "https://" + value);
  const match = url.pathname.match(/^\/(in|company)\/([^/]+)\/?$/i);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port ||
    !/^(?:[a-z]{2,3}\.)?linkedin\.com$/i.test(url.hostname) || !match) {
    throw new Error("Usa un enlace de LinkedIn a un perfil o una página de empresa.");
  }
  const slug = decodeURIComponent(match[2]).normalize().toLowerCase();
  if (!/^[\p{L}\p{N}_-]+$/u.test(slug)) {
    throw new Error("El enlace contiene un nombre de perfil inválido.");
  }
  return "https://www.linkedin.com/" + match[1].toLowerCase() + "/" + encodeURIComponent(slug);
}

export function draftTemplate(
  kind: "intro" | "follow",
  prospect: Pick<Partial<Prospect>, "company" | "service" | "segment">,
  publicContext = "",
) {
  const company = prospect.company?.trim();
  const reference = publicContext.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  const context = reference ? " Quería conversar contigo sobre esto: " + reference + "." : "";
  if (kind === "follow") {
    return "Hola. Retomo mi mensaje anterior." + context +
      " Si te interesa explorar la idea, ¿te vendría bien una llamada breve para revisar por dónde empezar?";
  }

  const introduction = "Hola, soy Datnya, desarrolladora independiente." +
    (company ? " Te escribo por el trabajo de " + company + "." : "") + context;
  if (/^Agencia/i.test(prospect.segment ?? "")) {
    return introduction + " Colaboro con agencias en desarrollo web, software e integraciones." +
      " ¿Suelen pedir apoyo externo cuando tienen varios proyectos a la vez?";
  }

  const service = prospect.service?.toLocaleLowerCase("es") ?? "";
  if (/software|sistema|plataforma|gestión|crm/.test(service)) {
    return introduction + " Desarrollo software a medida para gestionar información y tareas entre áreas." +
      " ¿Qué proceso les cuesta más coordinar hoy?";
  }
  if (/automatiz|integraci/.test(service)) {
    return introduction + " Ayudo a equipos a automatizar tareas repetitivas." +
      " ¿Qué tarea manual les quita más tiempo cada semana?";
  }
  if (/web|landing|catálogo|tienda/.test(service)) {
    return introduction + " Desarrollo páginas web para presentar servicios y facilitar el contacto comercial." +
      " ¿Hay algún cambio que les gustaría hacer en su web?";
  }
  if (/soporte|mantenimiento/.test(service)) {
    return introduction + " Doy soporte y mantenimiento a sistemas y sitios web." +
      " ¿Qué necesitan resolver con más frecuencia después de una actualización?";
  }
  return introduction + " Ayudo a empresas a digitalizar procesos con software a medida." +
    " ¿Qué tarea les gustaría simplificar primero?";
}
