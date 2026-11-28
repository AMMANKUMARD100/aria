import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, CalendarPlus, Mic, Volume2, VolumeX } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import { askAria } from "@/lib/assistant/ask";
import {
  activeEvents,
  cancelById,
  clock,
  collectReminders,
  dayLabel,
  respond,
  sameDay,
  scheduleExact,
  toIcs,
  type CalendarEvent,
  type Kind,
  type OpenLink,
  type Pending,
} from "@/lib/assistant/engine";
import { loadEvents, saveEvents } from "@/lib/assistant/storage";

type Line = { id: string; role: "you" | "aria"; text: string; open?: OpenLink };

type Recog = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onresult: ((ev: SpeechResult) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechResult = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

const EXAMPLES = [
  "Who won the Asia Cup match yesterday?",
  "Open YouTube and search for India",
  "Schedule a meeting called Team sync tomorrow at 3 PM",
  "Do I have any meetings today?",
];

function uid(): string {
  return crypto.randomUUID();
}

function recogCtor(): (new () => Recog) | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function writtenDate(date: Date, withDay: boolean): string {
  const head = `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]}`;
  return withDay ? `${head} ${date.getDate()}` : head;
}

function localInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function renderContent(text: string, isAria: boolean) {
  return (
    <div className={`markdown-body mt-2 text-pretty leading-relaxed ${isAria ? "text-fg" : "text-muted"}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeRaw, rehypeKatex]}
        components={{
          h1: ({ children }) => <h1 className="mb-2 mt-4 font-display text-2xl font-bold text-fg">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-2 mt-3 font-display text-xl font-semibold text-fg">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-1 mt-2.5 font-display text-lg font-medium text-fg">{children}</h3>,
          p: ({ children }) => <p className="mb-2.5 text-base leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 text-base">{children}</ul>,
          ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-base">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
          em: ({ children }) => <em className="italic text-fg">{children}</em>,
          blockquote: ({ children }) => (
            <blockquote className="my-2 border-l-2 border-brass pl-4 italic text-muted">{children}</blockquote>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="border-b border-line bg-surface-2">{children}</thead>,
          tbody: ({ children }) => <tbody className="divide-y divide-line">{children}</tbody>,
          tr: ({ children }) => <tr className="transition-colors hover:bg-surface-2/50">{children}</tr>,
          th: ({ children }) => (
            <th className="px-4 py-2.5 font-semibold text-brass whitespace-nowrap">{children}</th>
          ),
          td: ({ children }) => <td className="px-4 py-2.5 text-fg align-top leading-normal">{children}</td>,
          code: ({ inline, className, children, ...props }: { inline?: boolean; className?: string; children?: React.ReactNode }) => {
            const match = /language-(\w+)/.exec(className || "");
            const lang = match ? match[1] : "";
            if (!inline && (lang || String(children).includes("\n"))) {
              return (
                <div className="my-3 overflow-hidden rounded-xl border border-line bg-surface-2">
                  {lang && (
                    <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-1.5 font-mono text-xs text-muted">
                      <span>{lang}</span>
                    </div>
                  )}
                  <pre className="overflow-x-auto p-4 font-mono text-sm leading-relaxed text-fg whitespace-pre">
                    <code>{children}</code>
                  </pre>
                </div>
              );
            }
            return (
              <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-brass" {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function speak(text: string, enabled: boolean) {
  if (!enabled || typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-US";
  utter.rate = 1;
  window.speechSynthesis.speak(utter);
}

function chime(text: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification("Aria", { body: text });
  } catch {
    /* the page can still show the reminder */
  }
}

function downloadIcs(event: CalendarEvent) {
  const blob = new Blob([toIcs(event)], { type: "text/calendar" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${event.title.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "meeting"}.ics`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function Desk() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [ready, setReady] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [kind, setKind] = useState<Kind>("meeting");
  const [formNote, setFormNote] = useState("");
  const [voiceHint, setVoiceHint] = useState("Tap the ring and speak.");
  const eventsRef = useRef<CalendarEvent[]>([]);
  const pendingRef = useRef<Pending>(null);
  const voiceRef = useRef(true);
  const runRef = useRef<(text: string) => void>(() => {});
  const recogRef = useRef<Recog | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    voiceRef.current = voiceOn;
  }, [voiceOn]);

  useEffect(() => {
    const loaded = loadEvents();
    eventsRef.current = loaded;
    setEvents(loaded);
    const clockNow = new Date();
    setNow(clockNow);
    const nextHour = new Date(clockNow);
    nextHour.setMinutes(0, 0, 0);
    nextHour.setHours(nextHour.getHours() + 1);
    setWhen(localInput(nextHour));
    setReady(true);
    if (!recogCtor()) setVoiceHint("This browser has no speech recognition. Type instead — I’ll still talk back.");
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines, thinking]);

  useEffect(() => {
    if (!ready) return;
    const tick = () => {
      const moment = new Date();
      setNow(moment);
      const { events: next, lines: notes } = collectReminders(eventsRef.current, moment);
      if (next !== eventsRef.current) {
        eventsRef.current = next;
        saveEvents(next);
        setEvents(next);
      }
      if (!notes.length) return;
      const text = notes.join(" ");
      setBanner(text);
      setLines((prev) => [...prev, { id: uid(), role: "aria", text }]);
      speak(text, voiceRef.current);
      chime(text);
    };
    tick();
    const id = window.setInterval(tick, 20000);
    const onFocus = () => tick();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [ready]);

  const push = (role: Line["role"], text: string, open?: OpenLink) => {
    setLines((prev) => [...prev, { id: uid(), role, text, open }]);
  };

  const applyEvents = (next: CalendarEvent[]) => {
    eventsRef.current = next;
    saveEvents(next);
    setEvents(next);
  };

  const deliver = (text: string, open?: OpenLink) => {
    push("aria", text, open);
    speak(text, voiceRef.current);
    if (open) {
      const tab = window.open(open.url, "_blank", "noopener,noreferrer");
      if (!tab) setBanner("The new tab was blocked. Use the open button in the reply.");
    }
  };

  const handle = async (raw: string) => {
    const said = raw.trim();
    if (!said || thinking) return;
    push("you", said);
    setDraft("");
    const result = respond(said, eventsRef.current, pendingRef.current, new Date());
    pendingRef.current = result.pending;
    if (result.events !== eventsRef.current) applyEvents(result.events);
    if (result.askModel) {
      setThinking(true);
      try {
        const answer = await askAria({ data: { message: said } });
        deliver(answer.text);
      } catch {
        deliver("I didn't get an answer that time. Ask me again — a study question, sports, or anything else.");
      } finally {
        setThinking(false);
      }
      return;
    }
    if (/Meeting scheduled|Reminder set/.test(result.text) && typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    deliver(result.text, result.open);
  };

  runRef.current = (text) => {
    void handle(text);
  };

  const toggleListen = () => {
    const Ctor = recogCtor();
    if (!Ctor) {
      setVoiceHint("This browser has no speech recognition. Type instead.");
      return;
    }
    if (!recogRef.current) {
      const recog = new Ctor();
      recog.lang = "en-US";
      recog.interimResults = true;
      recog.continuous = false;
      recog.onstart = () => {
        setListening(true);
        setVoiceHint("Listening…");
      };
      recog.onresult = (event) => {
        let finalText = "";
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const phrase = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText += phrase;
          else interim += phrase;
        }
        if (interim) setDraft(interim);
        if (finalText.trim()) runRef.current(finalText.trim());
      };
      recog.onerror = (event) => {
        if (event.error !== "aborted" && event.error !== "no-speech") setVoiceHint("Microphone didn’t come through. You can type.");
      };
      recog.onend = () => {
        setListening(false);
        setVoiceHint("Tap the ring and speak.");
      };
      recogRef.current = recog;
    }
    try {
      if (listening) recogRef.current.stop();
      else recogRef.current.start();
    } catch {
      setVoiceHint("Allow the microphone, then tap the ring again.");
    }
  };

  const onForm = (event: FormEvent) => {
    event.preventDefault();
    const moment = new Date();
    const parsed = new Date(when);
    const result = scheduleExact(
      eventsRef.current,
      { title, when: parsed, kind, minutes: 30 },
      moment,
    );
    setFormNote(result.text);
    if (result.events !== eventsRef.current) {
      applyEvents(result.events);
      setTitle("");
      push("aria", result.text);
      speak(result.text, voiceRef.current);
      if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    }
  };

  const cancel = (id: string) => {
    const result = cancelById(eventsRef.current, id, new Date());
    applyEvents(result.events);
    push("aria", result.text);
    speak(result.text, voiceRef.current);
  };

  const listed = activeEvents(events);
  const today = now ? listed.filter((event) => sameDay(new Date(event.startsAt), now)) : [];
  const later = now ? listed.filter((event) => new Date(event.startsAt) >= new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) : listed;

  return (
    <div className="min-h-screen bg-bg text-fg">
      {banner ? (
        <div className="border-b border-line bg-surface px-4 py-3">
          <div className="mx-auto flex max-w-[1240px] items-start justify-between gap-4">
            <p className="text-sm text-pretty">{banner}</p>
            <button type="button" className="min-h-11 shrink-0 text-sm text-brass" onClick={() => setBanner(null)}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      <div className="mx-auto grid min-h-screen max-w-[1240px] lg:h-screen lg:grid-cols-[260px_minmax(0,1fr)_300px] lg:overflow-hidden">
        <aside className="blotter hidden h-screen flex-col gap-8 overflow-y-auto border-r border-line px-6 py-7 lg:flex">
          <Brand />
          <Listen listening={listening} hint={voiceHint} onToggle={toggleListen} />
          <PromptList onPick={(prompt) => runRef.current(prompt)} />
        </aside>

        <main className="flex min-w-0 flex-col lg:h-screen">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
            <div className="lg:hidden">
              <Brand compact />
            </div>
            <p className="hidden font-display text-lg text-balance text-fg lg:block">
              {now
                ? writtenDate(now, true)
                : "Your desk"}
            </p>
            <button
              type="button"
              className="grid size-11 place-items-center rounded-full border border-line text-fg"
              aria-label={voiceOn ? "Mute spoken replies" : "Speak replies"}
              aria-pressed={voiceOn}
              onClick={() => {
                setVoiceOn((value) => !value);
                if (voiceOn && typeof window !== "undefined") window.speechSynthesis?.cancel();
              }}
            >
              {voiceOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </button>
          </header>

          <div className="border-b border-line px-4 py-4 lg:hidden">
            <Listen listening={listening} hint={voiceHint} onToggle={toggleListen} />
          </div>

          <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:overflow-y-auto">
            {lines.length === 0 ? (
              <div className="max-w-xl">
                <p className="font-display text-4xl text-balance text-fg">How can I help?</p>
                <p className="mt-3 max-w-md text-pretty text-muted">
                  Ask me anything — study questions, sports scores, news, or the latest result. I can also open a site or schedule a meeting.
                </p>
                <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:hidden">
                  {EXAMPLES.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="min-h-11 rounded-card border border-line px-3 py-2 text-left text-sm text-fg"
                      onClick={() => runRef.current(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="flex flex-col gap-4" aria-live="polite">
              {lines.map((line) => (
                <article key={line.id} className="max-w-3xl w-full">
                  <p className="text-xs text-muted">{line.role === "you" ? "You" : "Aria"}</p>
                  {renderContent(line.text, line.role === "aria")}
                  {line.open ? (
                    <a
                      className="mt-2 inline-flex min-h-11 items-center text-sm text-brass"
                      href={line.open.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {line.open.label}
                    </a>
                  ) : null}
                </article>
              ))}
              {thinking ? <p className="font-display text-xl text-muted">One moment.</p> : null}
            </div>
          </div>

          <form
            className="border-t border-line px-4 py-3 sm:px-6"
            onSubmit={(event) => {
              event.preventDefault();
              void handle(draft);
            }}
          >
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="ask">
                Message Aria
              </label>
              <textarea
                id="ask"
                rows={1}
                value={draft}
                maxLength={2000}
                placeholder="Ask anything, or schedule a meeting"
                className="max-h-28 min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2 text-base text-fg outline-none placeholder:text-muted"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void handle(draft);
                  }
                }}
              />
              <button
                type="submit"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-brass text-brass-ink disabled:opacity-50"
                aria-label="Send"
                disabled={!draft.trim() || thinking}
              >
                <ArrowUp className="size-5" />
              </button>
            </div>
          </form>
        </main>

        <aside className="min-w-0 overflow-y-auto border-t border-line px-4 py-6 sm:px-6 lg:h-screen lg:border-t-0 lg:border-l lg:px-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-display text-6xl leading-none tabular-nums text-fg">{now ? now.getDate() : "—"}</p>
              <p className="mt-2 text-sm text-muted">
                {now ? writtenDate(now, false) : "Today"}
                {now ? ` · ${clock(now)}` : ""}
              </p>
            </div>
            <p className="max-w-28 text-right text-sm text-muted">Saved on this device</p>
          </div>

          <h2 className="mt-8 font-display text-2xl text-fg">Today</h2>
          <EventList events={today} now={now} onCancel={cancel} empty="Nothing today. Schedule one and I’ll remind you." />

          <h2 className="mt-8 font-display text-2xl text-fg">Later</h2>
          <EventList events={later} now={now} onCancel={cancel} empty="No later meetings yet." />

          <form className="mt-8 border-t border-line pt-6" onSubmit={onForm}>
            <div className="flex items-center gap-2">
              <CalendarPlus className="size-4 text-brass" />
              <h2 className="font-display text-2xl text-fg">Write one in</h2>
            </div>
            <label className="mt-4 block text-sm text-muted" htmlFor="event-title">
              Title
            </label>
            <input
              id="event-title"
              value={title}
              maxLength={200}
              required
              placeholder="Team sync"
              className="mt-1 min-h-11 w-full border-b border-line bg-transparent text-fg outline-none placeholder:text-muted focus:border-brass"
              onChange={(event) => setTitle(event.target.value)}
            />
            <div className="mt-4 grid gap-3">
              <div>
                <label className="block text-sm text-muted" htmlFor="event-kind">
                  Type
                </label>
                <select
                  id="event-kind"
                  value={kind}
                  className="mt-1 min-h-11 w-full border-b border-line bg-transparent text-fg outline-none"
                  onChange={(event) => setKind(event.target.value as Kind)}
                >
                  <option value="meeting">Meeting</option>
                  <option value="reminder">Reminder</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-muted" htmlFor="event-when">
                  When
                </label>
                <input
                  id="event-when"
                  type="datetime-local"
                  required
                  value={when}
                  className="mt-1 min-h-11 w-full border-b border-line bg-transparent text-fg outline-none"
                  onChange={(event) => setWhen(event.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="mt-5 min-h-11 rounded-full bg-brass px-4 text-sm font-medium text-brass-ink">
              Save to my calendar
            </button>
            {formNote ? <p className="mt-3 text-sm text-pretty text-muted">{formNote}</p> : null}
          </form>
        </aside>
      </div>
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div>
      <p className={`font-display italic text-brass ${compact ? "text-3xl" : "text-4xl"}`}>Aria</p>
      {!compact ? <p className="mt-1 text-sm text-muted">Voice desk</p> : null}
    </div>
  );
}

function Listen({ listening, hint, onToggle }: { listening: boolean; hint: string; onToggle: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 lg:items-start">
      <button
        type="button"
        className={`orb grid place-items-center text-brass ${listening ? "live" : ""}`}
        aria-pressed={listening}
        aria-label={listening ? "Stop listening" : "Start listening"}
        onClick={onToggle}
      >
        <Mic className="size-7" />
      </button>
      <div className={`bars ${listening ? "live" : ""}`} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <p className="max-w-56 text-center text-sm text-pretty text-muted lg:text-left">{hint}</p>
    </div>
  );
}

function PromptList({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="mt-auto flex flex-col gap-2">
      <p className="font-display text-lg text-fg">Try saying</p>
      {EXAMPLES.map((prompt) => (
        <button key={prompt} type="button" className="min-h-11 text-left text-sm text-muted hover:text-fg" onClick={() => onPick(prompt)}>
          {prompt}
        </button>
      ))}
    </div>
  );
}

function EventList({
  events,
  now,
  onCancel,
  empty,
}: {
  events: CalendarEvent[];
  now: Date | null;
  onCancel: (id: string) => void;
  empty: string;
}) {
  if (!events.length) return <p className="mt-3 text-sm text-pretty text-muted">{empty}</p>;
  return (
    <ul className="mt-2">
      {events.map((event) => {
        const start = new Date(event.startsAt);
        const past = now ? event.endsAt < now.getTime() : false;
        return (
          <li key={event.id} className="flex items-start justify-between gap-3 border-b border-line py-3">
            <div className="min-w-0">
              <p className={`truncate font-medium ${past ? "text-muted" : "text-fg"}`}>{event.title}</p>
              <p className="text-sm tabular-nums text-muted">
                {event.kind === "reminder" ? "Reminder · " : ""}
                {now ? `${dayLabel(start, now)} · ${clock(start)}` : clock(start)}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              {event.kind === "meeting" ? (
                <button type="button" className="min-h-11 px-2 text-sm text-muted" onClick={() => downloadIcs(event)}>
                  ICS
                </button>
              ) : null}
              <button type="button" className="min-h-11 px-2 text-sm text-brass" onClick={() => onCancel(event.id)}>
                Cancel
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
