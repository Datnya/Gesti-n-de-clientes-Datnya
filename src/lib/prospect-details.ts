import type { Prospect } from "./prospects.ts";
import { prettyDate } from "./dates.ts";

export const industries = [
  "Consultoría empresarial",
  "Agencia de marketing o publicidad",
  "Tecnología y software",
  "Comercio minorista",
  "Comercio mayorista",
  "Comercio electrónico",
  "Gastronomía y restaurantes",
  "Salud",
  "Clínicas y consultorios",
  "Educación",
  "Construcción",
  "Inmobiliaria",
  "Turismo y hotelería",
  "Servicios profesionales",
  "Contabilidad y auditoría",
  "Legal",
  "Finanzas y seguros",
  "Transporte y logística",
  "Manufactura",
  "Agricultura",
  "Minería y energía",
  "Belleza y bienestar",
  "Diseño y creatividad",
  "Entretenimiento",
  "Recursos humanos",
  "ONG y organizaciones sin fines de lucro",
  "Servicios de limpieza y mantenimiento",
  "Administración pública",
  // Keep the former segments selectable for existing records.
  "Consultora",
  "Pyme con varias áreas",
  "Agencia",
];
export const channels = [
  "LinkedIn",
  "Facebook",
  "Instagram",
  "TikTok",
  "Correo",
  "WhatsApp",
  "Recomendación",
  "Presencial",
  "Teléfono",
];
export const services = [
  "Desarrollo de software a medida",
  "Plataforma de gestión",
  "Página web",
  "Automatización de procesos",
  "Soporte y mantenimiento",
  "Aplicativo",
  "Por definir",
];

export type ContactInfo = { phone: string; email: string; extra?: string };
const contactPrefix = "DM:contact:1:";
export function contactInfo(value?: string | null): ContactInfo {
  if (value?.startsWith(contactPrefix)) {
    try {
      const parsed = JSON.parse(value.slice(contactPrefix.length));
      if (typeof parsed.phone === "string" && typeof parsed.email === "string")
        return parsed;
    } catch {}
  }
  const raw = value ?? "";
  const email =
    raw.match(/[\w.!#$%&'*+/=?^_`{|}~-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0] ?? "";
  const rest = raw
    .replace(email, "")
    .trim()
    .replace(/^[,;|\s]+|[,;|\s]+$/g, "");
  const phone = rest && /^[+\d().\s-]+$/.test(rest) ? rest : "";
  return { phone, email, extra: rest && !phone ? rest : undefined };
}
export function encodeContact(info: ContactInfo) {
  const value = {
    phone: info.phone.trim(),
    email: info.email.trim(),
    extra: info.extra?.trim(),
  };
  return value.phone || value.email || value.extra
    ? contactPrefix + JSON.stringify(value)
    : null;
}

const metaPrefix = "DM:prospect:1:";
type Appointment = { date: string; time: string; title: string };
type Meta = {
  notes: string | null;
  deleted?: boolean;
  followUps?: { date: string; action: string; appointment?: Appointment }[];
  appointment?: Appointment;
};
export function prospectMeta(value?: string | null): Meta {
  if (value?.startsWith(metaPrefix)) {
    try {
      const data = JSON.parse(value.slice(metaPrefix.length));
      if (data && typeof data === "object" && "notes" in data) return data;
    } catch {}
  }
  return { notes: value ?? null };
}
export function encodeProspectMeta(meta: Meta) {
  return metaPrefix + JSON.stringify(meta);
}
export function prospectAppointment(
  prospect: Pick<Prospect, "notes" | "follow_on"> | Partial<Prospect>,
) {
  const appointment = prospectMeta(prospect.notes).appointment;
  return appointment?.date === prospect.follow_on ? appointment : undefined;
}
export function prospectFollowDate(prospect: Partial<Prospect>) {
  if (!prospect.follow_on) return null;
  return [prettyDate(prospect.follow_on), prospectAppointment(prospect)?.time]
    .filter(Boolean)
    .join(" · ");
}
export const prospectVisible = (p: Prospect) => !prospectMeta(p.notes).deleted;
export function prospectActive(p: Prospect) {
  return (
    prospectVisible(p) &&
    p.stage !== "Servicio cerrado" &&
    p.stage !== "Descartado"
  );
}
export type FollowUp = {
  id: string;
  prospect: Prospect;
  date: string;
  scheduledDate: string;
  completed: boolean;
  action: string;
  appointment?: Appointment;
};
export const followUpTitle = (item: FollowUp) =>
  item.appointment?.title ?? "Realizar seguimiento a " + item.prospect.name;
export function followUps(rows: Prospect[], day: string): FollowUp[] {
  return rows.filter(prospectVisible).flatMap((p) => {
    const history = (prospectMeta(p.notes).followUps ?? []).map(
      (item, index) => ({
        id: p.id + "-done-" + index,
        prospect: p,
        date: item.date,
        scheduledDate: item.date,
        completed: true,
        action: item.action,
        appointment: item.appointment,
      }),
    );
    if (prospectActive(p) && p.follow_on)
      history.push({
        id: p.id,
        prospect: p,
        date: p.follow_on < day ? day : p.follow_on,
        scheduledDate: p.follow_on,
        completed: false,
        action: p.follow_type ?? "",
        appointment: prospectAppointment(p),
      });
    return history;
  });
}
export function completedFollowUp(p: Prospect, day: string) {
  const meta = prospectMeta(p.notes);
  return {
    last_contact_on: day,
    follow_on: null,
    notes: encodeProspectMeta({
      ...meta,
      appointment: undefined,
      followUps: [
        ...(meta.followUps ?? []),
        {
          date: day,
          action: p.follow_type ?? "",
          appointment: prospectAppointment(p),
        },
      ],
    }),
  };
}
export function exportRows(rows: Prospect[]) {
  return [
    [
      "Empresa",
      "Nombre del contacto",
      "Teléfono",
      "Correo",
      "Cargo",
      "Rubro de la empresa",
      "Red de contacto",
      "Última interacción",
      "Servicio de interés",
      "Fase",
      "Próximo seguimiento",
      "Hora de la reunión",
      "Próxima acción",
      "País o mercado",
      "Otros datos de contacto",
    ],
    ...rows.filter(prospectVisible).map((p) => {
      const c = contactInfo(p.contact);
      return [
        p.company,
        p.name,
        c.phone,
        c.email,
        p.role,
        p.segment,
        p.source,
        p.last_contact_on,
        p.service,
        p.stage,
        p.follow_on,
        prospectAppointment(p)?.time,
        p.follow_type,
        p.market,
        c.extra,
      ].map((v) => v ?? "");
    }),
  ];
}
