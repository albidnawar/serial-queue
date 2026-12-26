import { expect, test } from "vitest";
import { projectQueue, type QueueTicket } from "@/lib/queue-rules";
import { sampleDay } from "@/lib/sample-day";

const MINUTES: Record<string, number> = { haircut: 30, "beard-trim": 15, facial: 45, "hair-colour": 60 };

test("the sample day tells the same story whenever it is loaded", () => {
  const stories = new Set<string>();
  // Every 20 seconds for an hour, because booked times are rounded to 5 minutes.
  for (let step = 0; step < 180; step++) {
    const now = new Date(Date.UTC(2026, 11, 26, 9, 0, step * 20));
    const { tickets } = sampleDay(now, "2026-12-26");
    const queue = tickets.map((t) => ({ ...t, minutes: MINUTES[t.serviceId] }) as unknown as QueueTicket);
    const names = new Map(tickets.map((t) => [t.id, `${t.type === "WALK_IN" ? "W" : "A"}${t.number}`]));
    stories.add(projectQueue(queue, now).map((p) => names.get(p.id)).join(" "));
  }
  expect([...stories]).toEqual(["A2 W4 A4 W5 A3 A5"]);
});
