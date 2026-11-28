import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectReminders, respond, type CalendarEvent, type Pending } from "./engine.ts";

const now = new Date(2026, 10, 23, 10, 0, 0);

function run(text: string, events: CalendarEvent[] = [], pending: Pending = null) {
  return respond(text, events, pending, now);
}

function only(result: ReturnType<typeof run>): CalendarEvent {
  const added = result.events.filter((event) => event.status === "scheduled");
  assert.equal(added.length, 1);
  return added[0];
}

describe("schedule meetings", () => {
  it("schedules a named meeting tomorrow afternoon", () => {
    const result = run("schedule a meeting called Team sync tomorrow at 3 PM");
    const event = only(result);
    assert.equal(event.kind, "meeting");
    assert.equal(event.title, "Team sync");
    assert.equal(event.startsAt, new Date(2026, 10, 24, 15, 0, 0).getTime());
    assert.match(result.text, /Meeting scheduled: Team sync/i);
    assert.match(result.text, /remind you on that day/i);
    assert.equal(result.pending, null);
  });

  it("accepts indian-english phrasing and a bare hour", () => {
    const result = run("can you please fix a meeting tomorrow at 5");
    const event = only(result);
    assert.equal(event.startsAt, new Date(2026, 10, 24, 17, 0, 0).getTime());
    assert.match(result.text, /5:00 PM/);
  });

  it("books an appointment with a person on a weekday", () => {
    const result = run("book an appointment with Dr Shah on Friday at 4:30 pm");
    const event = only(result);
    assert.equal(event.title, "Dr Shah");
    assert.equal(event.startsAt, new Date(2026, 10, 27, 16, 30, 0).getTime());
  });

  it("uses next monday when today is monday", () => {
    const result = run("set up a meeting for budget review next Monday at 11am");
    const event = only(result);
    assert.equal(event.title, "Budget Review");
    assert.equal(event.startsAt, new Date(2026, 10, 30, 11, 0, 0).getTime());
  });

  it("parses a written date and an about-title", () => {
    const result = run("create a meeting on 25th november at 4 pm about design critique");
    const event = only(result);
    assert.equal(event.title, "Design Critique");
    assert.equal(event.startsAt, new Date(2026, 10, 25, 16, 0, 0).getTime());
  });

  it("asks for details instead of refusing", () => {
    const result = run("schedule a meeting");
    assert.equal(result.events.length, 0);
    assert.equal(result.pending?.intent, "schedule");
    assert.doesNotMatch(result.text, /not able|cannot schedule|can't schedule/i);
    const follow = respond("Team sync tomorrow at 3 PM", [], result.pending, now);
    assert.equal(only(follow).title, "Team sync");
  });

  it("rejects a past time", () => {
    const result = run("schedule a meeting today at 9 am");
    assert.equal(result.events.length, 0);
    assert.match(result.text, /already past/i);
  });

  it("warns when a meeting overlaps", () => {
    const first = only(run("schedule a meeting called Standup tomorrow at 3 PM"));
    const second = run("schedule a meeting called Review tomorrow at 3:15 PM", [first]);
    assert.equal(second.events.length, 2);
    assert.match(second.text, /overlaps/i);
  });
});

describe("reminders and lookup", () => {
  it("sets a relative reminder", () => {
    const result = run("remind me to call mom in 30 minutes");
    const event = only(result);
    assert.equal(event.kind, "reminder");
    assert.equal(event.title, "Call Mom");
    assert.equal(event.startsAt, now.getTime() + 30 * 60000);
  });

  it("puts the title after the time", () => {
    const result = run("remind me tomorrow at 9 am to take medicine");
    const event = only(result);
    assert.equal(event.title, "Take Medicine");
    assert.equal(event.startsAt, new Date(2026, 10, 24, 9, 0, 0).getTime());
  });

  it("says there are no meetings today", () => {
    const result = run("check whether i have any meeting");
    assert.match(result.text, /no meetings today/i);
  });

  it("lists today's meetings and a named date", () => {
    const meeting = only(run("schedule a meeting called Standup today at 6 PM"));
    const friday = only(run("schedule a meeting called Review on Friday at 4 PM"));
    const today = run("do I have any meetings today", [meeting, friday]);
    assert.match(today.text, /Standup/);
    assert.doesNotMatch(today.text, /Review/);
    const onFriday = run("any meetings on Friday", [meeting, friday]);
    assert.match(onFriday.text, /Review/);
    assert.match(onFriday.text, /Friday/);
    const dated = run("check whether I have any meeting on 25 November", [meeting, friday]);
    assert.match(dated.text, /no meetings on/i);
  });

  it("cancels by name", () => {
    const meeting = only(run("schedule a meeting called Team sync tomorrow at 3 PM"));
    const result = run("cancel team sync", [meeting]);
    assert.equal(result.events[0].status, "cancelled");
    assert.match(result.text, /Cancelled Team sync/);
  });
});

describe("sites, clock, math", () => {
  it("opens youtube and a search", () => {
    const home = run("open youtube");
    assert.equal(home.open?.url, "https://www.youtube.com");
    const search = run("open YouTube and search for India");
    assert.equal(search.open?.url, "https://www.youtube.com/results?search_query=India");
    const google = run("search for Python tutorials on Google");
    assert.equal(google.open?.url, "https://www.google.com/search?q=Python%20tutorials");
  });

  it("tells the time and calculates", () => {
    assert.match(run("what time is it").text, /10:00 AM/);
    assert.equal(run("calculate 15% of 8500").text, "1275");
  });
});

describe("day-of reminders", () => {
  it("announces on the meeting date, then again when it starts", () => {
    const event = only(run("schedule a meeting called Team sync tomorrow at 3 PM"));
    assert.equal(event.dayAnnounced, false);
    const morning = new Date(2026, 10, 24, 8, 0, 0);
    const first = collectReminders([event], morning);
    assert.equal(first.lines.length, 1);
    assert.match(first.lines[0], /you have a meeting today/i);
    assert.match(first.lines[0], /Team sync/);
    const again = collectReminders(first.events, new Date(2026, 10, 24, 9, 0, 0));
    assert.deepEqual(again.lines, []);
    const start = collectReminders(first.events, new Date(2026, 10, 24, 15, 0, 30));
    assert.match(start.lines[0], /happening now/i);
    const later = collectReminders(start.events, new Date(2026, 10, 24, 15, 5, 0));
    assert.deepEqual(later.lines, []);
  });
});
