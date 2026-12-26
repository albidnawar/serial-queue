import { describe, expect, test } from "vitest";
import {
  appointmentsInRow, bookedStart, displayStart, displayWait, freeAt, holdsSlot, pickNext, projectQueue,
  type QueueTicket,
} from "@/lib/queue-rules";

const NOW = new Date("2026-12-26T09:00:00Z");
/** Minutes from now. Negative is in the past. */
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

const walkIn = (id: string, arrived: number, minutes = 30, rest: Partial<QueueTicket> = {}): QueueTicket => ({
  id, type: "WALK_IN", status: "WAITING", minutes, appointmentAt: null, arrivedAt: at(arrived), startedAt: null, ...rest,
});
const appt = (id: string, slot: number, arrived: number | null, minutes = 30, rest: Partial<QueueTicket> = {}): QueueTicket => ({
  id, type: "APPOINTMENT", status: arrived === null ? "BOOKED" : "WAITING", minutes,
  appointmentAt: at(slot), arrivedAt: arrived === null ? null : at(arrived), startedAt: null, ...rest,
});
const next = (tickets: QueueTicket[], inRow = 0) => {
  const pick = pickNext(tickets, NOW, inRow);
  return pick && [pick.ticket.id, pick.rule];
};
const order = (tickets: QueueTicket[]) => projectQueue(tickets, NOW).map((p) => p.id);

describe("who is next", () => {
  test("nobody waiting means nobody is called", () => {
    expect(next([])).toBeNull();
  });
  test("walk-ins go in the order they arrived", () => {
    expect(next([walkIn("late", -5), walkIn("early", -20)])).toEqual(["early", "arrival-order"]);
  });
  test("a due appointment goes ahead of a walk-in who has waited longer", () => {
    expect(next([walkIn("w", -60), appt("a", 0, -5)])).toEqual(["a", "appointment-due"]);
  });
  test("due appointments go by scheduled time, not arrival", () => {
    expect(next([appt("a2", -1, -30), appt("a1", -10, -10)])).toEqual(["a1", "appointment-due"]);
  });
  test("arriving early does not let an appointment jump when a walk-in fits first", () => {
    expect(next([walkIn("w", -5, 30), appt("a", 45, -20)])).toEqual(["w", "arrival-order"]);
  });
  test("a walk-in may delay an appointment by exactly 10 minutes, not 11", () => {
    expect(next([walkIn("w", -5, 30), appt("a", 20, -5)])).toEqual(["w", "arrival-order"]);
    expect(next([walkIn("w", -5, 30), appt("a", 19, -5)])).toEqual(["a", "protect-appointment"]);
  });
  test("after two appointments in a row a waiting walk-in gets a turn", () => {
    const queue = [walkIn("w", -60), appt("a", 0, -5)];
    expect(next(queue, 1)).toEqual(["a", "appointment-due"]);
    expect(next(queue, 2)).toEqual(["w", "walk-in-turn"]);
  });
  test("the walk-in turn only applies when a walk-in is waiting", () => {
    expect(next([appt("a", 0, -5)], 5)).toEqual(["a", "appointment-due"]);
  });
  test("an early appointment is called if the room is otherwise empty", () => {
    expect(next([appt("a", 40, -5)])).toEqual(["a", "appointment-early"]);
  });
  test("the chair is not kept empty for someone who has not arrived", () => {
    expect(next([walkIn("w", -5, 60), appt("a", 5, null)])).toEqual(["w", "arrival-order"]);
  });
});

describe("late appointments", () => {
  test("10 minutes late keeps the slot, 11 loses it", () => {
    expect(holdsSlot(appt("a", -20, -10))).toBe(true);
    expect(holdsSlot(appt("a", -20, -9))).toBe(false);
  });
  test("a late arrival queues by arrival time with the walk-ins", () => {
    const late = appt("late", -30, -5);
    expect(next([late, walkIn("w", -15)])).toEqual(["w", "arrival-order"]);
    expect(next([late, walkIn("w", -2)])).toEqual(["late", "arrival-order"]);
  });
});

describe("appointments in a row", () => {
  const served = (t: QueueTicket, started: number): QueueTicket => ({ ...t, status: "COMPLETED", startedAt: at(started) });
  test("counts back to the last walk-in", () => {
    expect(appointmentsInRow([
      served(appt("a0", -120, -120), -120), served(walkIn("w", -100), -90),
      served(appt("a1", -60, -60), -60), { ...served(appt("a2", -30, -30), -30), status: "IN_SERVICE" },
    ])).toBe(2);
  });
  test("a late appointment counts as a walk-in, and missed customers do not count", () => {
    expect(appointmentsInRow([served(appt("late", -60, -30), -20)])).toBe(0);
    expect(appointmentsInRow([{ ...appt("m", -10, -10), status: "MISSED" }])).toBe(0);
  });
});

describe("waiting time", () => {
  const serving = (started: number, minutes = 30) =>
    walkIn("now", started - 5, minutes, { status: "IN_SERVICE", startedAt: at(started) });

  test("starts from what is left of the current service", () => {
    const [first, second] = projectQueue([serving(-20), walkIn("w1", -10), walkIn("w2", -5)], NOW);
    expect(first).toMatchObject({ id: "w1", position: 1, waitMinutes: 10 });
    expect(second).toMatchObject({ id: "w2", position: 2, waitMinutes: 40 });
  });
  test("a service that runs over never gives a negative wait", () => {
    expect(freeAt([serving(-50)], NOW)).toEqual(at(5));
  });
  test("a booked customer who is not here yet still takes time from walk-ins", () => {
    const projection = projectQueue([walkIn("w1", -10), walkIn("w2", -5), appt("a", 30, null, 45)], NOW);
    expect(projection.map((p) => [p.id, p.position, p.waitMinutes, p.expectedAhead])).toEqual([
      ["w1", 1, 0, 0], ["a", null, 30, 0], ["w2", 2, 75, 1],
    ]);
  });
  test("a no-show stops holding people up after the grace period", () => {
    expect(order([walkIn("w", -5), appt("gone", -11, null)])).toEqual(["w"]);
    expect(order([walkIn("w", -5), appt("maybe", -10, null)])).toEqual(["maybe", "w"]);
  });
  test("a gap before a later booking is kept, not skipped", () => {
    const projection = projectQueue([appt("a", 60, null)], NOW);
    expect(projection[0].waitMinutes).toBe(60);
  });
  test("walk-ins are never starved by back-to-back appointments", () => {
    const appointments = [0, 1, 2, 3, 4, 5].map((i) => appt(`a${i}`, i * 10 - 30, -30, 30));
    expect(order([walkIn("w1", -40), walkIn("w2", -39), ...appointments])).toEqual(
      ["a0", "a1", "w1", "a2", "a3", "w2", "a4", "a5"],
    );
  });
  test("the first person in the projection is always the one 'Call next' picks", () => {
    // Fixed-seed random queues, so a failure can be repeated.
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let round = 0; round < 500; round++) {
      const tickets = Array.from({ length: 1 + random(12) }, (_, i) =>
        random(2) ? walkIn(`w${i}`, -random(90), 10 + random(60)) : appt(`a${i}`, random(180) - 60, -random(90), 10 + random(60)));
      const projection = projectQueue(tickets, NOW);
      expect(projection[0].id).toBe(pickNext(tickets, NOW, 0)!.ticket.id);
      expect(new Set(projection.map((p) => p.id)).size).toBe(tickets.length);
      expect(projection.map((p) => p.position)).toEqual(tickets.map((_, i) => i + 1));
    }
  });
});

test("waits are rounded up to five minutes", () => {
  expect([0, 1, 5, 12, 58, 60, 61, 125].map(displayWait)).toEqual(
    ["Now", "5 min", "5 min", "15 min", "1 h", "1 h", "1 h 5 min", "2 h 5 min"],
  );
  expect(displayStart(NOW, 12)).toEqual(at(15));
  expect(displayStart(NOW, 0)).toEqual(NOW);
});

test("a booked customer sees their booked time unless the queue is running late", () => {
  expect(bookedStart(NOW, 50, at(50))).toEqual(at(50));
  expect(bookedStart(NOW, 52, at(48))).toEqual(at(48));
  expect(bookedStart(NOW, 62, at(48))).toEqual(at(65));
  // Their time has passed but the slot is still held: never show a time in the past.
  expect(bookedStart(NOW, 0, at(-3))).toEqual(NOW);
});
