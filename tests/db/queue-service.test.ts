import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/queue_test";
if (!process.env.DATABASE_URL.includes("queue_test")) {
  throw new Error("These tests clear the queue, so they only run on a database named queue_test.");
}

const { db } = await import("@/lib/db");
const queue = await import("@/lib/queue-service");

const walkIn = (customerName: string, serviceId = "haircut") =>
  queue.addTicket({ type: "WALK_IN", customerName, serviceId });

beforeAll(async () => {
  // Open every connection first. With only one open, calls made "together"
  // would run one after another and pass even without the queue lock.
  await Promise.all(Array.from({ length: 5 }, () => db().$executeRaw`SELECT pg_sleep(0.1)`));
});
beforeEach(async () => {
  await db().ticket.deleteMany();
});
afterAll(async () => {
  await db().$disconnect();
});

test("two staff pressing 'Call next' together call one customer", async () => {
  await walkIn("One");
  await walkIn("Two");
  const results = await Promise.allSettled([queue.callNext(null), queue.callNext(null), queue.callNext(null)]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const view = await queue.staffView();
  expect(view.current?.token).toBe("W1");
  expect(view.queue.map((t) => t.token)).toEqual(["W2"]);
});

test("two staff pressing 'Finish and call next' together move on by one", async () => {
  for (const name of ["One", "Two", "Three"]) await walkIn(name);
  await queue.callNext(null);
  const current = (await queue.staffView()).current!.id;
  const results = await Promise.allSettled([queue.callNext(current), queue.callNext(current)]);
  expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  const view = await queue.staffView();
  expect([view.current?.token, view.queue.length, view.servedCount]).toEqual(["W2", 1, 1]);
});

test("customers added at the same moment get different tokens", async () => {
  const added = await Promise.all(["a", "b", "c", "d", "e", "f"].map((name) => walkIn(name)));
  expect(added.map((t) => t.token).sort()).toEqual(["W1", "W2", "W3", "W4", "W5", "W6"]);
});

test("the reason for a call is saved with it", async () => {
  await walkIn("One");
  await queue.callNext(null);
  const [event] = await db().queueEvent.findMany({ where: { type: "CALLED" } });
  expect(event.reason).toContain("Waiting longest");
});

test("a missed customer leaves the chair and can come back at the end", async () => {
  await walkIn("One");
  await walkIn("Two");
  await queue.callNext(null);
  const { current } = await queue.staffView();
  await queue.markMissed(current!.id);
  let view = await queue.staffView();
  expect([view.current, view.missed[0].token, view.servedCount]).toEqual([null, "W1", 0]);
  await queue.returnToQueue(current!.id);
  view = await queue.staffView();
  expect(view.queue.map((t) => t.token)).toEqual(["W2", "W1"]);
});

test("a closed ticket cannot be finished, missed or returned again", async () => {
  const { id } = await walkIn("One");
  await queue.callNext(null);
  await queue.finish(id);
  await expect(queue.finish(id)).rejects.toThrow("not being served");
  await expect(queue.markMissed(id)).rejects.toThrow("already closed");
  await expect(queue.returnToQueue(id)).rejects.toThrow("not on the missed list");
  await expect(queue.callNext(null)).rejects.toThrow("Nobody is waiting");
});

test("unknown services and past times are refused", async () => {
  await expect(walkIn("One", "massage")).rejects.toThrow("Choose a service");
  const { dhakaTime } = await import("@/lib/time");
  if (dhakaTime(new Date()) > "00:00") {
    await expect(
      queue.addTicket({ type: "APPOINTMENT", customerName: "One", serviceId: "haircut", time: "00:00" }),
    ).rejects.toThrow("already passed");
  }
});

test("the board and the customer page never include a name", async () => {
  await queue.loadSampleDay();
  const names = (await db().ticket.findMany()).map((t) => t.customerName);
  const { id } = (await queue.staffView()).queue[0];
  const publicData = JSON.stringify([await queue.boardView(), await queue.ticketView(id)]);
  for (const name of names) expect(publicData).not.toContain(name);
  expect(JSON.stringify(await queue.boardView())).not.toContain(id);
});

test("all three screens agree on position and wait", async () => {
  await queue.loadSampleDay();
  const staff = await queue.staffView();
  const board = await queue.boardView();
  expect(staff.queue.length).toBeGreaterThan(3);
  expect(board.queue.map((t) => t.token)).toEqual(staff.queue.map((t) => t.token));
  for (const row of staff.queue) {
    const mine = await queue.ticketView(row.id);
    expect(mine?.position).toBe(row.position);
    expect(Math.abs(mine!.waitMinutes! - row.waitMinutes!)).toBeLessThanOrEqual(1);
  }
});
