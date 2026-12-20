import { addMonths, daysUntil, parseDay } from "./dates.ts";
import type { CalendarEvent } from "./types";
import {
  encodeNotes,
  monthEvents,
  readNotes,
  toggleValues,
} from "./workspace.ts";

export type Frequency = "once" | "daily" | "weekly" | "monthly";
export type GoalRule = {
  frequency: Frequency;
  weekday: number;
  completedOn?: string;
  completions: Record<string, { date: string; title: string }>;
};

export type AgendaEvent = CalendarEvent & {
  occurrence?: string;
  scheduledOn?: string;
};
export const weekdays = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];
export const frequencyLabels = {
  once: "Una sola vez",
  daily: "Diario",
  weekly: "Semanal",
  monthly: "Mensual",
};

function dateString(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
function shiftDay(date: string, days: number) {
  const next = parseDay(date);
  next.setDate(next.getDate() + days);
  return dateString(next);
}

function occursOn(start: string, date: string, rule: GoalRule) {
  if (date < start) return false;
  if (rule.frequency === "daily") return true;
  if (rule.frequency === "weekly")
    return parseDay(date).getDay() === rule.weekday;
  if (rule.frequency === "monthly") {
    const initial = parseDay(start);
    const target = parseDay(date);
    const months =
      (target.getFullYear() - initial.getFullYear()) * 12 +
      target.getMonth() -
      initial.getMonth();
    return addMonths(start, months) === date;
  }
  return start === date;
}

function latestOccurrence(start: string, day: string, rule: GoalRule) {
  if (day < start) return null;
  if (rule.frequency === "daily") return day;
  if (rule.frequency === "weekly") {
    const difference = (parseDay(day).getDay() - rule.weekday + 7) % 7;
    const latest = shiftDay(day, -difference);
    return latest >= start ? latest : null;
  }
  const initial = parseDay(start);
  const current = parseDay(day);
  const months =
    (current.getFullYear() - initial.getFullYear()) * 12 +
    current.getMonth() -
    initial.getMonth();
  const occurrence = addMonths(start, months);
  if (occurrence <= day) return occurrence;
  return months > 0 ? addMonths(start, months - 1) : null;
}

export function agendaEvents(
  events: CalendarEvent[],
  year: number,
  month: number,
  day: string,
): AgendaEvent[] {
  const start = dateString(new Date(year, month, 1));
  const length = new Date(year, month + 1, 0).getDate();
  const inMonth = (date: string) => date.slice(0, 7) === start.slice(0, 7);
  return events.flatMap((event) => {
    const meta = readNotes(event.notes);
    if (meta.months) return monthEvents([event], year, month);
    const rule = meta.goal;
    const entries: AgendaEvent[] = [];
    if (rule) {
      for (const [occurrence, completion] of Object.entries(rule.completions)) {
        if (inMonth(completion.date))
          entries.push({
            ...event,
            occurrence,
            event_date: completion.date,
            title: completion.title,
            completed: true,
          });
      }
    }
    if (!rule || rule.frequency === "once") {
      const date = event.completed
        ? (rule?.completedOn ?? event.event_date)
        : event.event_date < day
          ? day
          : event.event_date;
      if (inMonth(date))
        entries.push({
          ...event,
          event_date: date,
          scheduledOn: event.event_date,
        });
      return entries;
    }
    const latest = latestOccurrence(event.event_date, day, rule);
    if (latest && !rule.completions[latest] && inMonth(day)) {
      entries.push({
        ...event,
        event_date: day,
        occurrence: latest,
        scheduledOn: latest,
        completed: false,
      });
    }
    for (let i = 0; i < length; i++) {
      const date = shiftDay(start, i);
      if (
        date <= day ||
        rule.completions[date] ||
        !occursOn(event.event_date, date, rule)
      )
        continue;
      entries.push({
        ...event,
        event_date: date,
        occurrence: date,
        scheduledOn: date,
        completed: false,
      });
    }
    return entries;
  });
}

export function goalUpdate(
  event: CalendarEvent,
  visible: AgendaEvent,
  day: string,
) {
  const meta = readNotes(event.notes);
  if (meta.months) return toggleValues(visible);
  const goal: GoalRule = meta.goal ?? {
    frequency: "once",
    weekday: parseDay(event.event_date).getDay(),
    completions: {},
  };
  if (visible.occurrence) {
    const completions = { ...goal.completions };
    if (visible.completed) delete completions[visible.occurrence];
    else completions[visible.occurrence] = { date: day, title: event.title };
    return {
      notes: encodeNotes(meta.notes, {
        goal: { ...goal, completions },
        eventTime: meta.eventTime,
      }),
    };
  }
  return {
    completed: !visible.completed,
    notes: encodeNotes(meta.notes, {
      goal: { ...goal, completedOn: visible.completed ? undefined : day },
      eventTime: meta.eventTime,
    }),
  };
}

export function recurrenceLabel(event: CalendarEvent) {
  const goal = readNotes(event.notes).goal;
  if (!goal || goal.frequency === "once") return "";
  return goal.frequency === "weekly"
    ? "Cada " + weekdays[goal.weekday]
    : frequencyLabels[goal.frequency];
}

export function lastPlannedDate(event: AgendaEvent, day: string) {
  return event.scheduledOn &&
    !event.completed &&
    daysUntil(event.scheduledOn, day) < 0
    ? event.scheduledOn
    : null;
}

export function agendaKey(event: AgendaEvent) {
  return event.id + (event.occurrence ? "-" + event.occurrence : "");
}
