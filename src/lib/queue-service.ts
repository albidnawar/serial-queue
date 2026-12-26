import type { EventType, Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import type { NewTicket } from "./input";
import {
  appointmentsInRow, holdsSlot, pickNext, projectQueue, RULES, type QueueTicket,
} from "./queue-rules";
import { sampleDay } from "./sample-day";
import { clock, dhakaDay, dhakaTime, fromDhaka } from "./time";
import type { BoardView, StaffRow, StaffView, TicketView } from "./views";

/** A problem to show to staff in plain words. */
export class QueueError extends Error {}

const MAX_TICKETS_PER_DAY = 200;
const MINUTE = 60_000;

type Tx = Prisma.TransactionClient;
type Row = Prisma.TicketGetPayload<{ include: { service: true } }>;
type DayTicket = Row & QueueTicket;

export const token = (t: { type: string; number: number }) =>
  `${t.type === "WALK_IN" ? "W" : "A"}${t.number}`;

async function loadDay(tx: Tx, day: string): Promise<DayTicket[]> {
  const rows = await tx.ticket.findMany({ where: { day }, include: { service: true } });
  return rows.map((row) => ({ ...row, minutes: row.service.minutes }));
}

/**
 * Run a change while holding the queue lock. A second change waits here until
 * the first has saved, then sees its result. This is what stops two people
 * pressing "Call next" together from calling two customers.
 */
function withQueueLock<T>(change: (tx: Tx, now: Date, day: string) => Promise<T>): Promise<T> {
  return db().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('serial-queue'))`;
      const now = new Date();
      return change(tx, now, dhakaDay(now));
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}

const log = (tx: Tx, day: string, ticketId: string, type: EventType, at: Date, reason?: string) =>
  tx.queueEvent.create({ data: { day, ticketId, type, at, reason } });

async function findToday(tx: Tx, id: string, day: string): Promise<Row> {
  const ticket = await tx.ticket.findFirst({ where: { id, day }, include: { service: true } });
  if (!ticket) throw new QueueError("That ticket is not in today's queue.");
  return ticket;
}

// ---------- Changes ----------

export function addTicket(input: NewTicket) {
  return withQueueLock(async (tx, now, day) => {
    const service = await tx.service.findUnique({ where: { id: input.serviceId } });
    if (!service) throw new QueueError("Choose a service from the list.");

    let appointmentAt: Date | null = null;
    if (input.type === "APPOINTMENT") {
      appointmentAt = fromDhaka(day, input.time);
      if (input.time < dhakaTime(now)) {
        throw new QueueError(`${clock(appointmentAt)} has already passed. Choose a later time today.`);
      }
    }

    const tickets = await loadDay(tx, day);
    if (tickets.length >= MAX_TICKETS_PER_DAY) {
      throw new QueueError("Today's queue is full.");
    }
    const number = 1 + Math.max(0, ...tickets.filter((t) => t.type === input.type).map((t) => t.number));
    const clash = appointmentAt && findClash(tickets, appointmentAt, service.minutes);

    const walkIn = input.type === "WALK_IN";
    const ticket = await tx.ticket.create({
      data: {
        day, number, type: input.type, customerName: input.customerName, serviceId: service.id,
        status: walkIn ? "WAITING" : "BOOKED", appointmentAt, arrivedAt: walkIn ? now : null, createdAt: now,
      },
    });
    await log(tx, day, ticket.id, "ADDED", now);

    return {
      id: ticket.id,
      token: token(ticket),
      message: clash
        ? `${token(ticket)} added, but it overlaps ${token(clash)} at ${clock(clash.appointmentAt!)}. One of them will start late.`
        : `${token(ticket)} added for ${ticket.customerName}.`,
    };
  });
}

function findClash(tickets: DayTicket[], start: Date, minutes: number) {
  const end = start.getTime() + minutes * MINUTE;
  return tickets.find(
    (t) =>
      (t.status === "BOOKED" || t.status === "WAITING") && t.appointmentAt && holdsSlot(t) &&
      t.appointmentAt.getTime() < end && t.appointmentAt.getTime() + t.minutes * MINUTE > start.getTime(),
  );
}

export function checkIn(id: string) {
  return withQueueLock(async (tx, now, day) => {
    const ticket = await findToday(tx, id, day);
    if (ticket.status !== "BOOKED") throw new QueueError(`${token(ticket)} has already been checked in or closed.`);
    await tx.ticket.update({ where: { id }, data: { status: "WAITING", arrivedAt: now } });
    await log(tx, day, id, "ARRIVED", now);
    const kept = holdsSlot({ ...ticket, minutes: ticket.service.minutes, arrivedAt: now });
    return {
      message: kept
        ? `${token(ticket)} is here.`
        : `${token(ticket)} is here, but more than ${RULES.graceMinutes} min late. They now queue by arrival time.`,
    };
  });
}

/**
 * Finish the current customer, if any, and call the next one.
 * `expectedCurrentId` is who the staff member saw as current when they pressed
 * the button. If that has changed, someone else got there first.
 */
export function callNext(expectedCurrentId: string | null) {
  return withQueueLock(async (tx, now, day) => {
    const tickets = await loadDay(tx, day);
    const current = tickets.find((t) => t.status === "IN_SERVICE");
    if ((current?.id ?? null) !== expectedCurrentId) {
      throw new QueueError(
        current ? `${token(current)} has already been called on another screen.` : "The queue has just changed. Check it and try again.",
      );
    }

    const pick = pickNext(tickets, now, appointmentsInRow(tickets));
    if (!pick) throw new QueueError("Nobody is waiting.");

    if (current) await finishTicket(tx, current, now, day);
    await tx.ticket.update({ where: { id: pick.ticket.id }, data: { status: "IN_SERVICE", startedAt: now } });
    await log(tx, day, pick.ticket.id, "CALLED", now, pick.reason);
    return { message: `${token(pick.ticket)} called. ${pick.reason}` };
  });
}

async function finishTicket(tx: Tx, ticket: Row, now: Date, day: string) {
  await tx.ticket.update({ where: { id: ticket.id }, data: { status: "COMPLETED", endedAt: now } });
  await log(tx, day, ticket.id, "COMPLETED", now);
}

export function finish(id: string) {
  return withQueueLock(async (tx, now, day) => {
    const ticket = await findToday(tx, id, day);
    if (ticket.status !== "IN_SERVICE") throw new QueueError(`${token(ticket)} is not being served now.`);
    await finishTicket(tx, ticket, now, day);
    return { message: `${token(ticket)} finished.` };
  });
}

export function markMissed(id: string) {
  return withQueueLock(async (tx, now, day) => {
    const ticket = await findToday(tx, id, day);
    if (ticket.status === "COMPLETED" || ticket.status === "MISSED") {
      throw new QueueError(`${token(ticket)} is already closed.`);
    }
    // Clearing startedAt keeps someone who never sat down out of the served history.
    await tx.ticket.update({ where: { id }, data: { status: "MISSED", startedAt: null, endedAt: now } });
    await log(tx, day, id, "MISSED", now);
    return { message: `${token(ticket)} marked as missed. You can bring them back from the missed list.` };
  });
}

export function returnToQueue(id: string) {
  return withQueueLock(async (tx, now, day) => {
    const ticket = await findToday(tx, id, day);
    if (ticket.status !== "MISSED") throw new QueueError(`${token(ticket)} is not on the missed list.`);
    await tx.ticket.update({ where: { id }, data: { status: "WAITING", arrivedAt: now, endedAt: null } });
    await log(tx, day, id, "RETURNED", now);
    return { message: `${token(ticket)} is back in the queue.` };
  });
}

/** Replace today's queue with fictional customers, timed around right now. */
export function loadSampleDay() {
  return withQueueLock(async (tx, now, day) => {
    await tx.ticket.deleteMany({ where: { day } });
    const { tickets, events } = sampleDay(now, day);
    await tx.ticket.createMany({ data: tickets });
    await tx.queueEvent.createMany({ data: events });
    return { message: "Sample day loaded. All names are fictional." };
  });
}

// ---------- Views ----------

export async function staffView(): Promise<StaffView> {
  const now = new Date();
  const day = dhakaDay(now);
  const [tickets, services, events] = await Promise.all([
    loadDay(db(), day),
    db().service.findMany({ orderBy: { sort: "asc" } }),
    db().queueEvent.findMany({
      where: { day }, orderBy: [{ at: "desc" }, { id: "desc" }], take: 8, include: { ticket: true },
    }),
  ]);
  const projection = new Map(projectQueue(tickets, now).map((p) => [p.id, p]));
  const pick = pickNext(tickets, now, appointmentsInRow(tickets));
  const current = tickets.find((t) => t.status === "IN_SERVICE");

  const row = (t: DayTicket): StaffRow => {
    const p = projection.get(t.id);
    return {
      id: t.id, token: token(t), name: t.customerName, type: t.type, service: t.service.name, minutes: t.minutes,
      appointmentAt: t.appointmentAt?.toISOString() ?? null, arrivedAt: t.arrivedAt?.toISOString() ?? null,
      lostSlot: t.type === "APPOINTMENT" && !holdsSlot(t),
      position: p?.position ?? null, waitMinutes: p?.waitMinutes ?? null,
    };
  };

  const queue = tickets.filter((t) => t.status === "WAITING").map(row).sort((a, b) => a.position! - b.position!);
  const likely = queue[0];
  return {
    now: now.toISOString(),
    services: services.map(({ id, name, minutes }) => ({ id, name, minutes })),
    current: current
      ? { ...row(current), elapsedMinutes: Math.max(0, Math.floor((now.getTime() - current.startedAt!.getTime()) / MINUTE)) }
      : null,
    next: pick && { id: pick.ticket.id, token: token(pick.ticket), name: pick.ticket.customerName, reason: pick.reason },
    likelyNext: pick && current && likely && likely.id !== pick.ticket.id ? likely.token : null,
    queue,
    booked: tickets
      .filter((t) => t.status === "BOOKED")
      .sort((a, b) => a.appointmentAt!.getTime() - b.appointmentAt!.getTime())
      .map((t) => ({
        ...row(t),
        lateMinutes: Math.max(0, Math.floor((now.getTime() - t.appointmentAt!.getTime()) / MINUTE)),
      })),
    missed: tickets.filter((t) => t.status === "MISSED").map(row),
    servedCount: tickets.filter((t) => t.status === "COMPLETED").length,
    events: events.map((e) => ({ id: e.id, token: token(e.ticket), type: e.type, at: e.at.toISOString(), reason: e.reason })),
  };
}

/** The public board. It never includes a name, a service or a ticket link. */
export async function boardView(): Promise<BoardView> {
  const now = new Date();
  const tickets = await loadDay(db(), dhakaDay(now));
  const byId = new Map(tickets.map((t) => [t.id, t]));
  const current = tickets.find((t) => t.status === "IN_SERVICE");
  return {
    now: now.toISOString(),
    current: current ? token(current) : null,
    queue: projectQueue(tickets, now)
      .filter((p) => p.position !== null)
      .map((p) => ({ token: token(byId.get(p.id)!), position: p.position!, waitMinutes: p.waitMinutes })),
  };
}

export async function ticketView(id: string): Promise<TicketView | null> {
  const now = new Date();
  const ticket = await db().ticket.findUnique({ where: { id }, include: { service: true } });
  if (!ticket) return null;
  const today = ticket.day === dhakaDay(now);
  const tickets = today ? await loadDay(db(), ticket.day) : [];
  const mine = projectQueue(tickets, now).find((p) => p.id === id);
  const current = tickets.find((t) => t.status === "IN_SERVICE");
  const open = ticket.status !== "COMPLETED" && ticket.status !== "MISSED";
  return {
    now: now.toISOString(),
    token: token(ticket),
    type: ticket.type,
    service: ticket.service.name,
    status: !today && open ? "EXPIRED" : ticket.status,
    appointmentAt: ticket.appointmentAt?.toISOString() ?? null,
    lostSlot: ticket.type === "APPOINTMENT" && !holdsSlot({ ...ticket, minutes: ticket.service.minutes }),
    position: mine?.position ?? null,
    waitMinutes: mine?.waitMinutes ?? null,
    expectedAhead: mine?.expectedAhead ?? 0,
    current: current ? token(current) : null,
  };
}
