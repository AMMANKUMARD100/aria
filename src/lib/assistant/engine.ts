export type Kind = "meeting" | "reminder";

export type CalendarEvent = {
  id: string;
  kind: Kind;
  title: string;
  startsAt: number;
  endsAt: number;
  dayAnnounced: boolean;
  timeAnnounced: boolean;
  status: "scheduled" | "cancelled";
  createdAt: number;
};

export type Pending = null | { intent: "schedule"; kind: Kind; title?: string };

export type OpenLink = { url: string; label: string };

export type EngineResult = {
  text: string;
  source: string;
  open?: OpenLink;
  events: CalendarEvent[];
  pending: Pending;
  askModel?: boolean;
};

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

type Site = { name: string; home: string; search?: string };

const SITES: Record<string, Site> = {
  youtube: { name: "YouTube", home: "https://www.youtube.com", search: "https://www.youtube.com/results?search_query=" },
  yt: { name: "YouTube", home: "https://www.youtube.com", search: "https://www.youtube.com/results?search_query=" },
  google: { name: "Google", home: "https://www.google.com", search: "https://www.google.com/search?q=" },
  wikipedia: { name: "Wikipedia", home: "https://en.wikipedia.org", search: "https://en.wikipedia.org/w/index.php?search=" },
  wiki: { name: "Wikipedia", home: "https://en.wikipedia.org", search: "https://en.wikipedia.org/w/index.php?search=" },
  github: { name: "GitHub", home: "https://github.com", search: "https://github.com/search?q=" },
  amazon: { name: "Amazon", home: "https://www.amazon.in", search: "https://www.amazon.in/s?k=" },
  gmail: { name: "Gmail", home: "https://mail.google.com" },
  netflix: { name: "Netflix", home: "https://www.netflix.com" },
  whatsapp: { name: "WhatsApp", home: "https://web.whatsapp.com" },
  spotify: { name: "Spotify", home: "https://open.spotify.com", search: "https://open.spotify.com/search/" },
  twitter: { name: "X", home: "https://x.com" },
  x: { name: "X", home: "https://x.com" },
  instagram: { name: "Instagram", home: "https://www.instagram.com" },
  facebook: { name: "Facebook", home: "https://www.facebook.com" },
  linkedin: { name: "LinkedIn", home: "https://www.linkedin.com" },
  reddit: { name: "Reddit", home: "https://www.reddit.com", search: "https://www.reddit.com/search/?q=" },
  maps: { name: "Google Maps", home: "https://maps.google.com", search: "https://www.google.com/maps/search/?api=1&query=" },
  "google maps": { name: "Google Maps", home: "https://maps.google.com", search: "https://www.google.com/maps/search/?api=1&query=" },
  "google meet": { name: "Google Meet", home: "https://meet.google.com" },
  meet: { name: "Google Meet", home: "https://meet.google.com" },
  zoom: { name: "Zoom", home: "https://zoom.us" },
  slack: { name: "Slack", home: "https://slack.com" },
  discord: { name: "Discord", home: "https://discord.com/app" },
  notion: { name: "Notion", home: "https://www.notion.so" },
  chatgpt: { name: "ChatGPT", home: "https://chatgpt.com" },
  "chat gpt": { name: "ChatGPT", home: "https://chatgpt.com" },
  gemini: { name: "Gemini", home: "https://gemini.google.com" },
  claude: { name: "Claude", home: "https://claude.ai" },
  docs: { name: "Google Docs", home: "https://docs.google.com" },
  "google docs": { name: "Google Docs", home: "https://docs.google.com" },
  drive: { name: "Google Drive", home: "https://drive.google.com" },
  "google drive": { name: "Google Drive", home: "https://drive.google.com" },
};

const SITE_KEYS = Object.keys(SITES).sort((a, b) => b.length - a.length);

export function clock(date: Date): string {
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function dayLabel(date: Date, now: Date): string {
  if (sameDay(date, now)) return "today";
  if (sameDay(date, addDays(now, 1))) return "tomorrow";
  return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

export function formatWhen(date: Date, now: Date): string {
  return `${dayLabel(date, now)} at ${clock(date)}`;
}

function uid(): string {
  return crypto.randomUUID();
}

export function normalize(raw: string): string {
  return raw
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tidyTitle(raw: string): string {
  let text = raw.replace(/\s+/g, " ").trim();
  text = text.replace(/^["']+|["']+$/g, "").trim();
  const lead =
    /^(?:called|named|titled|about|regarding|for|with|to|on|at|a|an|the|me|please|meeting|appointment|reminder)\b[\s,:]*/i;
  for (let i = 0; i < 8 && lead.test(text); i++) text = text.replace(lead, "").trim();
  text = text.replace(/\b(?:please|thanks|thank you)$/i, "").trim();
  text = text.replace(/^["']+|["']+$/g, "").trim();
  if (!text || /^(meeting|appointment|reminder|a meeting|an appointment)$/i.test(text)) return "";
  if (text === text.toLowerCase()) text = text.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return text.slice(0, 200);
}

type Span = [number, number];

function cutSpans(source: string, spans: Span[]): string {
  const sorted = [...spans].filter((s) => s[1] > s[0]).sort((a, b) => a[0] - b[0]);
  let cursor = 0;
  let out = "";
  for (const [start, end] of sorted) {
    const a = Math.max(start, cursor);
    const b = Math.max(end, cursor);
    if (a > cursor) out += source.slice(cursor, a);
    cursor = Math.max(cursor, b);
  }
  out += source.slice(cursor);
  return out;
}

function weekdayDate(now: Date, name: string, mode: "plain" | "this" | "next"): Date {
  const target = WEEKDAYS.indexOf(name.toLowerCase());
  let delta = (target - now.getDay() + 7) % 7;
  if (mode === "next" && delta === 0) delta = 7;
  return addDays(startOfDay(now), delta);
}

function yearOrRoll(month: number, day: number, year: number | null, now: Date): Date | null {
  const y = year ?? now.getFullYear();
  const date = new Date(y, month, day);
  if (date.getMonth() !== month || date.getDate() !== day) return null;
  if (year == null && date < startOfDay(now)) return new Date(y + 1, month, day);
  return date;
}

function matchDate(text: string, now: Date): { date: Date; start: number; end: number; tonight: boolean } | null {
  type Hit = { date: Date; start: number; end: number; tonight: boolean; rank: number };
  const hits: Hit[] = [];
  const consider = (re: RegExp, rank: number, parse: (m: RegExpExecArray) => { date: Date; tonight?: boolean } | null) => {
    const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
    const r = new RegExp(re.source, flags);
    let m: RegExpExecArray | null;
    while ((m = r.exec(text))) {
      const parsed = parse(m);
      if (!parsed) continue;
      hits.push({
        date: parsed.date,
        start: m.index,
        end: m.index + m[0].length,
        tonight: parsed.tonight === true,
        rank,
      });
      if (m.index === r.lastIndex) r.lastIndex++;
    }
  };

  consider(/\bday after tomorrow\b/i, 0, () => ({ date: addDays(startOfDay(now), 2) }));
  consider(/\btomorrow\b/i, 1, () => ({ date: addDays(startOfDay(now), 1) }));
  consider(/\btonight\b/i, 1, () => ({ date: startOfDay(now), tonight: true }));
  consider(/\btoday\b/i, 2, () => ({ date: startOfDay(now) }));
  consider(/\bthis week\b/i, 6, () => ({ date: startOfDay(now) }));
  consider(/\bnext week\b/i, 2, () => ({ date: addDays(startOfDay(now), 7) }));
  consider(
    /\b(?:on\s+)?(this|next)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
    3,
    (m) => ({ date: weekdayDate(now, m[2], m[1].toLowerCase() === "next" ? "next" : "this") }),
  );
  consider(/\b(?:on\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i, 4, (m) => ({
    date: weekdayDate(now, m[1], "plain"),
  }));
  consider(/\b(\d{4})-(\d{2})-(\d{2})\b/, 3, (m) => {
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (date.getMonth() !== Number(m[2]) - 1) return null;
    return { date: startOfDay(date) };
  });
  consider(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,)?\s*(\d{4})?\b/i,
    3,
    (m) => {
      const date = yearOrRoll(MONTHS[m[1].toLowerCase()], Number(m[2]), m[3] ? Number(m[3]) : null, now);
      return date ? { date: startOfDay(date) } : null;
    },
  );
  consider(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s*(\d{4})?\b/i,
    3,
    (m) => {
      const date = yearOrRoll(MONTHS[m[2].toLowerCase()], Number(m[1]), m[3] ? Number(m[3]) : null, now);
      return date ? { date: startOfDay(date) } : null;
    },
  );
  consider(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, 5, (m) => {
    let day = Number(m[1]);
    let month = Number(m[2]);
    if (month > 12 && day <= 12) {
      const swap = day;
      day = month;
      month = swap;
    }
    let year = m[3] ? Number(m[3]) : null;
    if (year != null && year < 100) year += 2000;
    const date = yearOrRoll(month - 1, day, year, now);
    return date ? { date: startOfDay(date) } : null;
  });

  if (!hits.length) return null;
  hits.sort((a, b) => a.start - b.start || a.rank - b.rank || b.end - b.start - (a.end - a.start));
  const best = hits[0];
  return { date: best.date, start: best.start, end: best.end, tonight: best.tonight };
}

function matchTime(text: string): { hours: number; minutes: number; start: number; end: number; assumedMeridian: boolean } | null {
  type Hit = { hours: number; minutes: number; start: number; end: number; assumedMeridian: boolean; rank: number };
  const hits: Hit[] = [];
  const push = (m: RegExpExecArray, hours: number, minutes: number, assumedMeridian: boolean, rank: number) => {
    if (hours > 23 || minutes > 59 || hours < 0) return;
    hits.push({ hours, minutes, start: m.index, end: m.index + m[0].length, assumedMeridian, rank });
  };

  const mer = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = mer.exec(text))) {
    const hour = Number(m[1]);
    const minute = m[2] ? Number(m[2]) : 0;
    if (hour < 1 || hour > 12) continue;
    const pm = m[3].toLowerCase().startsWith("p");
    const hours = hour === 12 ? (pm ? 12 : 0) : pm ? hour + 12 : hour;
    push(m, hours, minute, false, 0);
  }

  const h24 = /\bat\s+([01]?\d|2[0-3]):([0-5]\d)\b/gi;
  while ((m = h24.exec(text))) push(m, Number(m[1]), Number(m[2]), false, 1);

  const bare24 = /\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
  while ((m = bare24.exec(text))) {
    if (/\b(?:at\s+)?\d{1,2}:\d{2}\s*(a\.?m\.?|p\.?m\.?)\b/i.test(m[0])) continue;
    push(m, Number(m[1]), Number(m[2]), false, 2);
  }

  const oclock = /\b(?:at\s+)?(\d{1,2})\s*o'?clock\b/gi;
  while ((m = oclock.exec(text))) {
    const hour = Number(m[1]);
    if (hour < 1 || hour > 12) continue;
    const assumedEvening = hour >= 1 && hour <= 7;
    const hours = hour === 12 ? 12 : assumedEvening ? hour + 12 : hour;
    push(m, hours, 0, true, 3);
  }

  const named = /\b(noon|midnight|morning|afternoon|evening)\b/gi;
  while ((m = named.exec(text))) {
    const word = m[1].toLowerCase();
    const table: Record<string, [number, number]> = {
      noon: [12, 0],
      midnight: [0, 0],
      morning: [9, 0],
      afternoon: [14, 0],
      evening: [18, 0],
    };
    const [hours, minutes] = table[word];
    push(m, hours, minutes, false, 4);
  }

  const bareAt = /\bat\s+(\d{1,2})\b(?!\s*:)(?!\s*(?:a\.?m\.?|p\.?m\.?)\b)/gi;
  while ((m = bareAt.exec(text))) {
    const hour = Number(m[1]);
    if (hour < 1 || hour > 12) continue;
    const assumedEvening = hour >= 1 && hour <= 7;
    const hours = hour === 12 ? 12 : assumedEvening ? hour + 12 : hour;
    push(m, hours, 0, true, 5);
  }

  if (!hits.length) return null;
  hits.sort((a, b) => a.rank - b.rank || a.start - b.start);
  return hits[0];
}

function parseRelative(text: string, now: Date): { when: Date; start: number; end: number } | null {
  const m = text.match(/\b(?:in|after)\s+(\d{1,4})\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i);
  if (!m || m.index == null) return null;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const ms =
    n *
    (unit.startsWith("sec")
      ? 1000
      : unit.startsWith("min")
        ? 60000
        : unit.startsWith("hour") || unit.startsWith("hr")
          ? 3600000
          : unit.startsWith("day")
            ? 86400000
            : 604800000);
  if (ms < 1000 || ms > 366 * 86400000) return null;
  return { when: new Date(now.getTime() + ms), start: m.index, end: m.index + m[0].length };
}

type WhenOk = { when: Date; assumedTime: boolean; assumedMeridian: boolean; spans: Span[]; explicitDate: boolean };
type WhenFail = { error: string };

function resolveWhen(text: string, now: Date): WhenOk | WhenFail | null {
  const relative = parseRelative(text, now);
  if (relative) {
    return {
      when: relative.when,
      assumedTime: false,
      assumedMeridian: false,
      spans: [[relative.start, relative.end]],
      explicitDate: true,
    };
  }

  const dateHit = matchDate(text, now);
  const timeHit = matchTime(text);
  if (!dateHit && !timeHit) return null;

  const explicitDate = Boolean(dateHit) && !dateHit?.tonight;
  let day = dateHit ? startOfDay(dateHit.date) : startOfDay(now);
  let hours = timeHit?.hours ?? null;
  let minutes = timeHit?.minutes ?? 0;
  let assumedTime = false;
  if (hours == null && dateHit?.tonight) {
    hours = 20;
    minutes = 0;
  }
  if (hours == null) {
    hours = 10;
    minutes = 0;
    assumedTime = true;
  }
  let when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0);
  if (!dateHit && when.getTime() <= now.getTime()) when = addDays(when, 1);
  if (dateHit?.tonight && !timeHit && when.getTime() <= now.getTime()) {
    return { error: "Tonight at 8:00 PM has already passed. Tell me a later time." };
  }
  if (when.getTime() <= now.getTime()) {
    return { error: "That time is already past. Try a later time, like tomorrow at 3 PM." };
  }
  if (when.getTime() - now.getTime() > 366 * 86400000) {
    return { error: "I can only schedule within the next year." };
  }
  const spans: Span[] = [];
  if (dateHit) spans.push([dateHit.start, dateHit.end]);
  if (timeHit) spans.push([timeHit.start, timeHit.end]);
  return { when, assumedTime, assumedMeridian: timeHit?.assumedMeridian === true, spans, explicitDate };
}

function durationMinutes(text: string): { minutes: number; span: Span | null } {
  const m = text.match(/\bfor\s+(\d{1,3})\s*(minutes?|mins?|hours?|hrs?)\b/i);
  if (!m || m.index == null) return { minutes: 30, span: null };
  const n = Number(m[1]);
  const minutes = m[2].toLowerCase().startsWith("hour") || m[2].toLowerCase().startsWith("hr") ? n * 60 : n;
  const clamped = Math.min(480, Math.max(5, minutes));
  return { minutes: clamped, span: [m.index, m.index + m[0].length] };
}

function overlaps(events: CalendarEvent[], start: number, end: number): CalendarEvent[] {
  return events.filter(
    (event) => event.status === "scheduled" && event.kind === "meeting" && event.startsAt < end && event.endsAt > start,
  );
}

function confirmText(
  kind: Kind,
  title: string,
  when: Date,
  now: Date,
  assumedTime: boolean,
  assumedMeridian: boolean,
  clash: CalendarEvent[],
): string {
  const lead = kind === "meeting" ? "Meeting scheduled" : "Reminder set";
  let text = `${lead}: ${title}, ${formatWhen(when, now)}.`;
  if (assumedTime) text += " I used 10:00 AM because no time was given.";
  else if (assumedMeridian) text += ` I assumed ${clock(when)}.`;
  if (kind === "meeting") text += " I'll remind you on that day, and again when it starts.";
  else text += " I'll remind you when it's time.";
  if (clash.length) text += " Heads up: this overlaps another meeting.";
  return text;
}

function commitEvent(
  events: CalendarEvent[],
  draft: { kind: Kind; title: string; when: Date; minutes: number; assumedTime: boolean; assumedMeridian: boolean },
  now: Date,
): EngineResult {
  const startsAt = draft.when.getTime();
  const endsAt = startsAt + (draft.kind === "meeting" ? draft.minutes : 5) * 60000;
  const clash = draft.kind === "meeting" ? overlaps(events, startsAt, endsAt) : [];
  const event: CalendarEvent = {
    id: uid(),
    kind: draft.kind,
    title: draft.title,
    startsAt,
    endsAt,
    dayAnnounced: sameDay(draft.when, now),
    timeAnnounced: false,
    status: "scheduled",
    createdAt: now.getTime(),
  };
  return {
    text: confirmText(draft.kind, draft.title, draft.when, now, draft.assumedTime, draft.assumedMeridian, clash),
    source: "Schedule",
    events: [...events, event],
    pending: null,
  };
}

const REMIND_RE =
  /^(?:please\s+)?(?:remind me(?:\s+to)?|set(?:\s+up)?\s+(?:a\s+)?reminder(?:\s+to)?|(?:schedule|create|add)\s+(?:a\s+)?reminder(?:\s+to)?)\b[\s,:;-]*(.*)$/i;

const MEETING_RE =
  /^(?:please\s+)?(?:schedule|set up|setup|set|book|create|add|plan|arrange|organise|organize|fix|keep|put|make)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+|my\s+)?(?:new\s+)?(?:meeting|appointment|call)\b[\s,:;-]*(.*)$/i;

function trySchedule(text: string, events: CalendarEvent[], now: Date, pending: Pending): EngineResult | null {
  const remind = text.match(REMIND_RE);
  const meeting = text.match(MEETING_RE);
  if (!remind && !meeting) return null;
  const kind: Kind = remind ? "reminder" : "meeting";
  const rest = (remind ? remind[1] : meeting?.[1] || "").trim();
  const resolved = resolveWhen(rest, now);
  const dur = durationMinutes(rest);
  if (resolved && "error" in resolved) {
    return { text: resolved.error, source: "Schedule", events, pending };
  }
  if (!resolved) {
    const title = tidyTitle(rest);
    const kept = title || pending?.title;
    const hint = kept
      ? `When should I schedule ${kept}? Say tomorrow at 3 PM, or a date like 25 November at 4 PM.`
      : "Tell me the name and when. For example: Team sync tomorrow at 3 PM.";
    return {
      text: hint,
      source: "Schedule",
      events,
      pending: { intent: "schedule", kind, title: kept || undefined },
    };
  }
  const spans = [...resolved.spans];
  if (dur.span) spans.push(dur.span);
  const title = tidyTitle(cutSpans(rest, spans)) || pending?.title || (kind === "meeting" ? "Meeting" : "Reminder");
  return commitEvent(
    events,
    {
      kind,
      title,
      when: resolved.when,
      minutes: dur.minutes,
      assumedTime: resolved.assumedTime,
      assumedMeridian: resolved.assumedMeridian,
    },
    now,
  );
}

function isCheck(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(am i free|am i busy)\b/.test(t)) return true;
  if (/\bwhat(?:'s| is) on\b|\bwhats on\b/.test(t)) return true;
  if (/^(?:please\s+)?(?:open|show)\s+(?:my\s+)?(?:schedule|calendar|meetings|reminders)\b/.test(t)) return true;
  if (!/\b(meetings?|appointments?|schedule|calendar|reminders?)\b/.test(t)) return false;
  if (/^(?:open|launch|search|play|go to)\b/.test(t)) return false;
  if (MEETING_RE.test(text) || REMIND_RE.test(text)) return false;
  return /\b(check|any|do i have|have i|show|list|what|tell me|see if|whether|upcoming|coming up|is there|are there)\b/.test(
    t,
  );
}

function scopePhrase(scope: string): string {
  if (scope === "today" || scope === "tomorrow" || scope === "this week" || scope === "coming up") return scope;
  return `on ${scope}`;
}

function itemsOn(events: CalendarEvent[], from: number, to: number, kinds: Kind[]): CalendarEvent[] {
  return events
    .filter((event) => event.status === "scheduled" && kinds.includes(event.kind) && event.startsAt >= from && event.startsAt < to)
    .sort((a, b) => a.startsAt - b.startsAt);
}

function tryCheck(text: string, events: CalendarEvent[], now: Date): EngineResult | null {
  if (!isCheck(text)) return null;
  const t = text.toLowerCase();
  const meetings = !/\breminders?\b/.test(t) || /\b(meetings?|appointments?|schedule|calendar)\b/.test(t);
  const reminders = /\b(reminders?|schedule|calendar)\b/.test(t) || /\b(am i free|am i busy|what(?:'s| is) on)\b/.test(t);
  const kinds: Kind[] = [];
  if (meetings || (!meetings && !reminders)) kinds.push("meeting");
  if (reminders && !(/\bmeetings?\b/.test(t) && !/\breminders?\b/.test(t))) kinds.push("reminder");
  if (/\bmeetings?\b/.test(t) && !/\breminders?\b/.test(t) && !/\b(schedule|calendar)\b/.test(t)) {
    kinds.splice(0, kinds.length, "meeting");
  }
  if (/\breminders?\b/.test(t) && !/\b(meetings?|appointments?|schedule|calendar)\b/.test(t)) {
    kinds.splice(0, kinds.length, "reminder");
  }
  const unique = [...new Set(kinds)];

  let from = startOfDay(now).getTime();
  let to = addDays(startOfDay(now), 1).getTime();
  let scope = "today";
  const week = /\bthis week\b|\bnext 7 days\b|\bcoming week\b/.test(t);
  const dateHit = matchDate(text, now);
  const upcoming = /\b(upcoming|coming up|later|all my|everything)\b/.test(t) || (/^(?:list|show)\b/.test(t) && !dateHit && !week);

  if (week) {
    to = addDays(startOfDay(now), 7).getTime();
    scope = "this week";
  } else if (dateHit && !(/\btoday\b/.test(t) && /\b(upcoming|all)\b/.test(t))) {
    from = startOfDay(dateHit.date).getTime();
    to = addDays(startOfDay(dateHit.date), 1).getTime();
    scope = dayLabel(dateHit.date, now);
  } else if (upcoming && !/\btoday\b/.test(t)) {
    from = now.getTime();
    to = now.getTime() + 366 * 86400000;
    scope = "coming up";
  }

  const found = itemsOn(events, from, to, unique.length ? unique : ["meeting"]);
  const noun = unique.length === 1 && unique[0] === "reminder" ? "reminders" : unique.length === 1 ? "meetings" : "plans";
  const where = scopePhrase(scope);
  if (!found.length) {
    return {
      text: scope === "coming up" ? `You have no ${noun} coming up.` : `You have no ${noun} ${where}.`,
      source: "Schedule",
      events,
      pending: null,
    };
  }
  const rendered = found.map((event) => `${event.title} at ${clock(new Date(event.startsAt))}`).join("; ");
  const textOut =
    found.length === 1
      ? `Yes. ${found[0].kind === "reminder" ? "Reminder" : "Meeting"} ${where}: ${found[0].title} at ${clock(new Date(found[0].startsAt))}.`
      : `Yes. You have ${found.length} ${noun} ${where}: ${rendered}.`;
  return { text: textOut, source: "Schedule", events, pending: null };
}

function isCancel(text: string): boolean {
  return /^(?:please\s+)?(?:cancel|delete|remove|drop)\b/i.test(text);
}

function tryCancel(text: string, events: CalendarEvent[], now: Date): EngineResult | null {
  if (!isCancel(text)) return null;
  const rest = text
    .replace(/^(?:please\s+)?(?:cancel|delete|remove|drop)\s+/i, "")
    .replace(/\b(?:my|the|a|an|meeting|meetings|appointment|appointments|reminder|reminders|event|events)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const upcoming = events.filter((event) => event.status === "scheduled" && event.endsAt >= now.getTime());
  if (!upcoming.length) return { text: "You have nothing scheduled to cancel.", source: "Schedule", events, pending: null };
  const query = rest.toLowerCase();
  const matched = query
    ? upcoming.filter((event) => event.title.toLowerCase().includes(query) || query.includes(event.title.toLowerCase()))
    : [];
  if (!query) {
    const preview = upcoming
      .slice(0, 3)
      .map((event) => event.title)
      .join(", ");
    return {
      text: `Which one should I cancel? You have ${preview}. Say cancel and the name.`,
      source: "Schedule",
      events,
      pending: null,
    };
  }
  if (!matched.length) return { text: `I couldn't find “${rest}” on your schedule.`, source: "Schedule", events, pending: null };
  if (matched.length > 1) {
    return {
      text: `I found ${matched.length}: ${matched.map((event) => event.title).join(", ")}. Say the full name.`,
      source: "Schedule",
      events,
      pending: null,
    };
  }
  const target = matched[0];
  const next = events.map((event) => (event.id === target.id ? { ...event, status: "cancelled" as const } : event));
  return {
    text: `Cancelled ${target.title}, ${formatWhen(new Date(target.startsAt), now)}.`,
    source: "Schedule",
    events: next,
    pending: null,
  };
}

function canonSite(raw: string): string | null {
  let key = raw
    .toLowerCase()
    .replace(/^(?:the|a|an|app|website|site|application)\s+/g, "")
    .replace(/\s+(?:app|website|site|application|please)$/g, "")
    .replace(/^(?:called|named)\s+/, "")
    .trim();
  if (SITES[key]) return key;
  key = key.replace(/\s+/g, " ");
  if (SITES[key]) return key;
  const hit = SITE_KEYS.find((name) => key === name || key.startsWith(name + " "));
  return hit ?? null;
}

function siteLink(key: string, query?: string): OpenLink {
  const site = SITES[key];
  if (query && site.search) {
    return { url: site.search + encodeURIComponent(query.trim()), label: `Open ${site.name}` };
  }
  return { url: site.home, label: `Open ${site.name}` };
}

function openText(key: string, query?: string): string {
  const site = SITES[key];
  if (query && site.search) return `${site.name} results for “${query.trim()}” are ready. Use the button if a new tab is blocked.`;
  if (query && !site.search) return `${site.name} is ready to open. Search inside the site — I can't attach a query there.`;
  return `${site.name} is ready to open. Use the button if a new tab is blocked.`;
}

function tryOpen(text: string): EngineResult | null {
  const t = text.trim();
  let siteRaw = "";
  let query: string | undefined;

  const searchOn = t.match(/^(?:please\s+)?(?:search|look up)\s+(?:for\s+)?(.+?)\s+(?:on|in)\s+(.+)$/i);
  const play = t.match(/^(?:please\s+)?play\s+(.+?)\s+(?:on|in)\s+(.+)$/i);
  const searchSite = t.match(/^(?:please\s+)?(?:search|look up)\s+(.+?)\s+for\s+(.+)$/i);
  const open = t.match(/^(?:please\s+)?(?:open|launch|start|go to)\s+(.+)$/i);
  const bare = t.match(/^(?:please\s+)?(?:search|google)\s+(?:for\s+)?(.+)$/i);

  if (searchOn) {
    query = searchOn[1];
    siteRaw = searchOn[2];
  } else if (play) {
    query = play[1];
    siteRaw = play[2];
  } else if (searchSite) {
    siteRaw = searchSite[1];
    query = searchSite[2];
  } else if (open) {
    const body = open[1];
    const split = body.split(/\s+and\s+search\s+(?:for\s+)?/i);
    siteRaw = split[0];
    query = split[1];
  } else if (bare) {
    if (/\b(meeting|meetings|schedule|calendar|reminder)\b/i.test(bare[1])) return null;
    siteRaw = "google";
    query = bare[1];
  } else return null;

  if (/\b(my\s+)?(schedule|calendar|meetings|reminders)\b/i.test(siteRaw) && !canonSite(siteRaw)) return null;

  const key = canonSite(siteRaw);
  if (!key) {
    return {
      text: "I can open web apps from here — YouTube, Google, Gmail, WhatsApp, Spotify, Netflix, Maps, GitHub, and others. Desktop programs stay on your computer.",
      source: "Browser",
      events: [],
      pending: null,
    };
  }
  const link = siteLink(key, query);
  return { text: openText(key, query), source: "Browser", open: link, events: [], pending: null };
}

function tryCalc(text: string): string | null {
  let q = text.replace(/^(?:please\s+)?(?:calculate|compute|what(?:'s| is)|whats)\s+/i, "").replace(/[?]/g, "").trim();
  const percent = q.match(/^(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)$/i);
  if (percent) q = `(${percent[1]}/100)*${percent[2]}`;
  const root = q.match(/^(?:the\s+)?square root of\s+(\d+(?:\.\d+)?)$/i);
  if (root) {
    const value = Math.sqrt(Number(root[1]));
    return Number.isFinite(value) ? formatNumber(value) : null;
  }
  if (!/^[\d\s.+\-*/%^()]+$/.test(q) || !/\d/.test(q)) return null;
  try {
    return formatNumber(evalArithmetic(q.replace(/\^/g, "**")));
  } catch {
    return "I couldn't calculate that safely.";
  }
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value) || Math.abs(value) > 1e15) return "That result is outside what I will calculate.";
  if (Object.is(value, -0)) return "0";
  if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value));
  return String(Number(value.toPrecision(12)));
}

function evalArithmetic(expression: string): number {
  const tokens = expression.replace(/\*\*/g, "^").replace(/\s+/g, "");
  let i = 0;
  const peek = () => tokens[i];
  const parseExpr = (): number => {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = tokens[i++];
      const right = parseTerm();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  };
  const parseTerm = (): number => {
    let value = parsePow();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = tokens[i++];
      const right = parsePow();
      if ((op === "/" || op === "%") && right === 0) throw new Error("div0");
      value = op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  };
  const parsePow = (): number => {
    const base = parseUnary();
    if (peek() === "^") {
      i++;
      const exp = parsePow();
      if (Math.abs(exp) > 12 || Math.abs(base) > 1e6) throw new Error("pow");
      return base ** exp;
    }
    return base;
  };
  const parseUnary = (): number => {
    if (peek() === "-") {
      i++;
      return -parseUnary();
    }
    if (peek() === "+") {
      i++;
      return parseUnary();
    }
    return parsePrimary();
  };
  const parsePrimary = (): number => {
    if (peek() === "(") {
      i++;
      const value = parseExpr();
      if (peek() !== ")") throw new Error("paren");
      i++;
      return value;
    }
    const start = i;
    while (i < tokens.length && /[\d.]/.test(tokens[i])) i++;
    if (start === i) throw new Error("num");
    const value = Number(tokens.slice(start, i));
    if (!Number.isFinite(value)) throw new Error("num");
    return value;
  };
  const value = parseExpr();
  if (i !== tokens.length) throw new Error("trail");
  return value;
}

function polite(text: string): string {
  return text.replace(/^(?:hey\s+|hi\s+|hello\s+|ok\s+|okay\s+|please\s+|can you\s+|could you\s+|would you\s+|i want you to\s+|i need you to\s+|i want to\s+|i need to\s+|let's\s+|lets\s+)+/i, "").trim();
}

function looksLikeCommand(text: string): boolean {
  return (
    isCheck(text) ||
    isCancel(text) ||
    tryOpen(text) != null ||
    REMIND_RE.test(text) ||
    MEETING_RE.test(text) ||
    /^(?:what(?:'s| is) (?:the )?(?:current )?time|what time is it|time)$/i.test(text)
  );
}

export function scheduleExact(
  events: CalendarEvent[],
  input: { title: string; when: Date; kind: Kind; minutes?: number },
  now: Date,
): EngineResult {
  const title = tidyTitle(input.title) || (input.kind === "meeting" ? "Meeting" : "Reminder");
  if (input.when.getTime() <= now.getTime()) {
    return { text: "That time is already past. Pick a future time.", source: "Schedule", events, pending: null };
  }
  return commitEvent(
    events,
    {
      kind: input.kind,
      title,
      when: input.when,
      minutes: input.minutes && input.minutes >= 5 ? input.minutes : 30,
      assumedTime: false,
      assumedMeridian: false,
    },
    now,
  );
}

export function cancelById(events: CalendarEvent[], id: string, now: Date): EngineResult {
  const target = events.find((event) => event.id === id && event.status === "scheduled");
  if (!target) return { text: "That event is already gone.", source: "Schedule", events, pending: null };
  return {
    text: `Cancelled ${target.title}, ${formatWhen(new Date(target.startsAt), now)}.`,
    source: "Schedule",
    events: events.map((event) => (event.id === id ? { ...event, status: "cancelled" as const } : event)),
    pending: null,
  };
}

export function respond(raw: string, events: CalendarEvent[], pending: Pending, now = new Date()): EngineResult {
  const spoken = normalize(raw);
  const text = polite(spoken);
  if (!text) return { text: "I didn't catch that.", source: "Aria", events, pending };

  if (
    /^(?:good\s+(?:morning|afternoon|evening)|hi|hello|hey|hiya|howdy|help|what can you do|who are you)(?:\s+(?:there|buddy|friend|aria|pal|mate|boss))*[.!?]*$/i.test(
      spoken,
    )
  ) {
    return {
      text: "Hey. I'm Aria. Ask me anything — study topics, sports, news, or just a normal question. I can also open a website or put a meeting on your calendar.",
      source: "Aria",
      events,
      pending: null,
    };
  }

  if (/^(?:what(?:'s| is) (?:the )?(?:current )?time(?: now)?|what time is it|time|current time)$/i.test(text)) {
    return { text: `It's ${clock(now)}.`, source: "Clock", events, pending: null };
  }

  if (/^(?:what(?:'s| is) (?:the )?(?:date|day)(?: today)?|what day is it(?: today)?|today'?s date)$/i.test(text)) {
    return {
      text: `Today is ${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}.`,
      source: "Clock",
      events,
      pending: null,
    };
  }

  const math = /^(?:please\s+)?(?:calculate|compute)\b/i.test(text) || /^(?:what(?:'s| is)|whats)\s+[\d(]/.test(text);
  if (math) {
    const answer = tryCalc(text);
    if (answer) return { text: answer, source: "Calculator", events, pending: null };
  }

  const active = looksLikeCommand(text) ? null : pending;
  const scheduledDirect = trySchedule(text, events, now, active);
  if (scheduledDirect) return scheduledDirect;

  if (active?.intent === "schedule" && !looksLikeCommand(text)) {
    const prefix = active.kind === "reminder" ? "remind me to" : "schedule a meeting";
    const titled = active.title ? `${prefix} called ${active.title} ${text}` : `${prefix} ${text}`;
    const continued = trySchedule(titled, events, now, active);
    if (continued && continued.pending == null && continued.events !== events) return continued;
    if (continued && continued.events !== events) return continued;
    if (!/[?]/.test(raw) && text.length < 80) {
      return {
        text: active.title
          ? `I still need a future time for ${active.title}. Say tomorrow at 3 PM.`
          : "I still need a name and time. For example: Team sync tomorrow at 3 PM.",
        source: "Schedule",
        events,
        pending: active,
      };
    }
  }

  const checked = tryCheck(text, events, now);
  if (checked) return checked;

  const cancelled = tryCancel(text, events, now);
  if (cancelled) return cancelled;

  const opened = tryOpen(normalize(raw));
  if (opened) return { ...opened, events };

  if (/\b(meetings?|appointments?|schedule|calendar|reminders?|remind)\b/i.test(text)) {
    return {
      text: "I schedule that here, on this device. Say: schedule a meeting called Team sync tomorrow at 3 PM. To look one up: do I have any meetings today? Or name a date, like Friday or 25 November.",
      source: "Schedule",
      events,
      pending,
    };
  }

  return { text: "", source: "Aria", events, pending: null, askModel: true };
}

type DayItem = { title: string; time: string; kind: Kind; past: boolean };

export function collectReminders(events: CalendarEvent[], now: Date): { events: CalendarEvent[]; lines: string[] } {
  const next = events.map((event) => ({ ...event }));
  const dayItems: DayItem[] = [];
  const startItems: string[] = [];
  let changed = false;

  for (const event of next) {
    if (event.status !== "scheduled") continue;
    const start = new Date(event.startsAt);
    if (!sameDay(start, now)) continue;
    const time = clock(start);
    const starting = !event.timeAnnounced && now.getTime() >= event.startsAt - 60000 && now.getTime() <= event.startsAt + 10 * 60000;
    if (starting) {
      event.timeAnnounced = true;
      event.dayAnnounced = true;
      changed = true;
      const noun = event.kind === "meeting" ? "meeting" : "reminder";
      startItems.push(`Your ${noun} ${event.title} is happening now.`);
      continue;
    }
    if (!event.dayAnnounced) {
      event.dayAnnounced = true;
      changed = true;
      dayItems.push({ title: event.title, time, kind: event.kind, past: event.endsAt < now.getTime() });
    }
  }

  const lines: string[] = [];
  if (dayItems.length === 1) {
    const item = dayItems[0];
    const noun = item.kind === "meeting" ? "meeting" : "reminder";
    lines.push(
      item.past
        ? `Reminder: you had a ${noun} earlier today — ${item.title} at ${item.time}.`
        : `Reminder: you have a ${noun} today — ${item.title} at ${item.time}.`,
    );
  } else if (dayItems.length > 1) {
    const rendered = dayItems.map((item) => `${item.title} at ${item.time}${item.past ? " (earlier)" : ""}`).join("; ");
    lines.push(`Reminder: you have ${dayItems.length} things today — ${rendered}.`);
  }
  lines.push(...startItems);
  return { events: changed ? next : events, lines };
}

export function toIcs(event: CalendarEvent): string {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const summary = event.title.replace(/[,;\\]/g, " ");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aria Desk//EN",
    "BEGIN:VEVENT",
    `UID:${event.id}@aria`,
    `DTSTAMP:${stamp(event.createdAt)}`,
    `DTSTART:${stamp(event.startsAt)}`,
    `DTEND:${stamp(event.endsAt)}`,
    `SUMMARY:${summary}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function activeEvents(events: CalendarEvent[]): CalendarEvent[] {
  return events.filter((event) => event.status === "scheduled").sort((a, b) => a.startsAt - b.startsAt);
}
