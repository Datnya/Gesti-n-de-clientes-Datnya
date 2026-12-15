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

export function draftTemplate(kind: "intro" | "follow", agency: boolean) {
  if (kind === "follow") {
    return "Hola. Retomo mi mensaje anterior. Si te interesa explorar esta idea, puedo compartirte un caso parecido o revisar contigo el proceso en una llamada breve. ¿Qué te resultaría más útil?";
  }
  if (agency) {
    return "Hola. Soy Datnya, desarrolladora independiente. Colaboro con agencias que necesitan apoyo externo en desarrollo web, software a medida o integraciones. ¿Suelen trabajar con alguien externo cuando tienen proyectos de ese tipo?";
  }
  return "Hola. Soy Datnya, desarrolladora independiente. Ayudo a empresas a digitalizar procesos y centralizar la información con software a medida. ¿Hay algún proceso entre áreas que hoy les tome más tiempo del que debería?";
}
