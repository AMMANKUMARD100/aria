import type { CalendarEvent } from "./engine";

const KEY = "aria-events-v1";

function isEvent(value: unknown): value is CalendarEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as CalendarEvent;
  return (
    typeof event.id === "string" &&
    (event.kind === "meeting" || event.kind === "reminder") &&
    typeof event.title === "string" &&
    typeof event.startsAt === "number" &&
    typeof event.endsAt === "number" &&
    (event.status === "scheduled" || event.status === "cancelled")
  );
}

export function loadEvents(): CalendarEvent[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(isEvent).map((event) => ({
      ...event,
      dayAnnounced: Boolean(event.dayAnnounced),
      timeAnnounced: Boolean(event.timeAnnounced),
      createdAt: event.createdAt || event.startsAt,
    }));
  } catch {
    return [];
  }
}

export function saveEvents(events: CalendarEvent[]): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(events));
}
