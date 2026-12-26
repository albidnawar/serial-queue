/**
 * The queue rules. No screen code and no database code lives here.
 *
 * `pickNext` answers "who is next?". `projectQueue` answers "how long is the
 * wait?" by running the same `pickNext` over and over on a pretend clock, so
 * the order staff follow and the times customers see come from one rule.
 *
 * Assumption: one queue and one service point (one doctor or one chair).
 */

export const RULES = {
  /** An appointment keeps its time slot if the customer arrives up to this late. */
  graceMinutes: 10,
  /** A walk-in may push a checked-in appointment back by at most this much. */
  maxAppointmentDelay: 10,
  /** After this many appointments in a row, a waiting walk-in gets a turn. */
  maxAppointmentsInRow: 2,
  /** A service that has run past its usual length is assumed to need this much more. */
  overrunMinutes: 5,
} as const;

export type TicketType = "WALK_IN" | "APPOINTMENT";
export type TicketStatus =
  | "BOOKED"
  | "WAITING"
  | "IN_SERVICE"
  | "COMPLETED"
  | "MISSED";

export interface QueueTicket {
  id: string;
  type: TicketType;
  status: TicketStatus;
  /** Usual length of the chosen service. */
  minutes: number;
  appointmentAt: Date | null;
  arrivedAt: Date | null;
  startedAt: Date | null;
}

export type PickRule =
  | "appointment-due"
  | "walk-in-turn"
  | "protect-appointment"
  | "arrival-order"
  | "appointment-early";

export interface Pick<T extends QueueTicket = QueueTicket> {
  ticket: T;
  rule: PickRule;
  /** Plain-language reason, shown to staff and saved in the queue log. */
  reason: string;
}

export interface Projection {
  id: string;
  /** Place in line among customers who are here. Null if not checked in yet. */
  position: number | null;
  waitMinutes: number;
  startsAt: Date;
  /** Booked customers who are not here yet but are expected to go first. */
  expectedAhead: number;
}

const MINUTE = 60_000;
const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * MINUTE);

/**
 * True while an appointment still holds its time slot. Someone who arrives
 * after the grace period has lost it and queues by arrival, like a walk-in.
 */
export function holdsSlot(ticket: QueueTicket): boolean {
  if (ticket.type !== "APPOINTMENT" || !ticket.appointmentAt) return false;
  if (!ticket.arrivedAt) return true;
  return (
    ticket.arrivedAt <= addMinutes(ticket.appointmentAt, RULES.graceMinutes)
  );
}

const byArrival = (a: QueueTicket, b: QueueTicket) =>
  a.arrivedAt!.getTime() - b.arrivedAt!.getTime() || a.id.localeCompare(b.id);

const bySlot = (a: QueueTicket, b: QueueTicket) =>
  a.appointmentAt!.getTime() - b.appointmentAt!.getTime() || byArrival(a, b);

/** How many appointments in a row were served most recently, newest first. */
export function appointmentsInRow(tickets: QueueTicket[]): number {
  const served = tickets
    .filter(
      (t) =>
        t.startedAt && (t.status === "IN_SERVICE" || t.status === "COMPLETED"),
    )
    .sort((a, b) => b.startedAt!.getTime() - a.startedAt!.getTime());
  const firstOther = served.findIndex((t) => !holdsSlot(t));
  return firstOther === -1 ? served.length : firstOther;
}

/** Decide who should be called at `now`. Only customers who are here count. */
export function pickNext<T extends QueueTicket>(
  waiting: T[],
  now: Date,
  inRow: number,
): Pick<T> | null {
  const here = waiting.filter((t) => t.status === "WAITING" && t.arrivedAt);
  const appointments = here.filter(holdsSlot).sort(bySlot);
  const walkIns = here.filter((t) => !holdsSlot(t)).sort(byArrival);
  const [appointment] = appointments;
  const [walkIn] = walkIns;

  if (!appointment && !walkIn) return null;

  if (!appointment) {
    return {
      ticket: walkIn,
      rule: "arrival-order",
      reason: "Waiting longest. No checked-in appointment is ahead.",
    };
  }

  const due = appointment.appointmentAt! <= now;

  if (!walkIn) {
    return due
      ? {
          ticket: appointment,
          rule: "appointment-due",
          reason: "Appointment time has come.",
        }
      : {
          ticket: appointment,
          rule: "appointment-early",
          reason: "Arrived early and no walk-in is waiting.",
        };
  }

  if (inRow >= RULES.maxAppointmentsInRow) {
    return {
      ticket: walkIn,
      rule: "walk-in-turn",
      reason: `${inRow} appointments in a row have been served, so the longest-waiting customer gets a turn.`,
    };
  }

  if (due) {
    return {
      ticket: appointment,
      rule: "appointment-due",
      reason: "Appointment time has come, so it goes ahead of walk-ins.",
    };
  }

  const walkInEnds = addMinutes(now, walkIn.minutes);
  const delay =
    (walkInEnds.getTime() - appointment.appointmentAt!.getTime()) / MINUTE;
  if (delay > RULES.maxAppointmentDelay) {
    return {
      ticket: appointment,
      rule: "protect-appointment",
      reason: `Called early. The next walk-in would make this appointment about ${Math.round(delay)} min late.`,
    };
  }

  return {
    ticket: walkIn,
    rule: "arrival-order",
    reason: "Waiting longest, and there is time before the next appointment.",
  };
}

/** When the service point is expected to be free. */
export function freeAt(tickets: QueueTicket[], now: Date): Date {
  const current = tickets.find((t) => t.status === "IN_SERVICE");
  if (!current?.startedAt) return now;
  const usualEnd = addMinutes(current.startedAt, current.minutes);
  return usualEnd > now ? usualEnd : addMinutes(now, RULES.overrunMinutes);
}

/**
 * Play the rest of the day forward and record when each customer would start.
 *
 * Booked customers who are not here yet are assumed to arrive on time, so
 * walk-ins are not promised a time that an appointment will take. Once a
 * booking is past the grace period it stops holding anyone up.
 */
export function projectQueue(tickets: QueueTicket[], now: Date): Projection[] {
  const pool: QueueTicket[] = tickets
    .filter((t) => t.status === "WAITING" && t.arrivedAt)
    .map((t) => ({ ...t }));

  const expected = tickets
    .filter(
      (t) =>
        t.status === "BOOKED" &&
        t.appointmentAt &&
        addMinutes(t.appointmentAt, RULES.graceMinutes) >= now,
    )
    .sort(bySlotTime);

  const results: Projection[] = [];
  let clock = freeAt(tickets, now);
  let inRow = appointmentsInRow(tickets);
  let position = 0;
  let expectedAhead = 0;
  const notHereYet = new Set(expected.map((t) => t.id));

  while (pool.length || expected.length) {
    while (expected.length && expected[0].appointmentAt! <= clock) {
      const arriving = expected.shift()!;
      pool.push({
        ...arriving,
        status: "WAITING",
        arrivedAt: arriving.appointmentAt,
      });
    }

    const pick = pickNext(pool, clock, inRow);
    if (!pick) {
      // Nobody is here, so wait for the next booking.
      clock = expected[0].appointmentAt!;
      continue;
    }

    const { ticket } = pick;
    const absent = notHereYet.has(ticket.id);
    results.push({
      id: ticket.id,
      position: absent ? null : ++position,
      waitMinutes: Math.max(
        0,
        Math.round((clock.getTime() - now.getTime()) / MINUTE),
      ),
      startsAt: clock,
      expectedAhead,
    });
    if (absent) expectedAhead++;

    inRow = holdsSlot(ticket) ? inRow + 1 : 0;
    pool.splice(pool.indexOf(ticket), 1);
    clock = addMinutes(clock, ticket.minutes);
  }

  return results;
}

function bySlotTime(a: QueueTicket, b: QueueTicket) {
  return (
    a.appointmentAt!.getTime() - b.appointmentAt!.getTime() ||
    a.id.localeCompare(b.id)
  );
}

/** Round up to 5 minutes, so the estimate does not look more exact than it is. */
const roundWait = (minutes: number) => Math.max(0, Math.ceil(minutes / 5) * 5);

/** The clock time that matches `displayWait`. */
export const displayStart = (now: Date | string, minutes: number) =>
  addMinutes(new Date(now), roundWait(minutes));

/**
 * When a booked customer who is not here yet should expect to start. A forecast
 * within 5 minutes of the booked time counts as on time.
 */
export function bookedStart(now: Date | string, minutes: number, appointmentAt: Date | string): Date {
  const booked = new Date(appointmentAt);
  const onTime = addMinutes(new Date(now), minutes) < addMinutes(booked, 5);
  return onTime && booked >= new Date(now) ? booked : displayStart(now, minutes);
}

export function displayWait(minutes: number): string {
  if (minutes <= 0) return "Now";
  const rounded = roundWait(minutes);
  if (rounded < 60) return `${rounded} min`;
  const rest = rounded % 60;
  return rest
    ? `${Math.floor(rounded / 60)} h ${rest} min`
    : `${rounded / 60} h`;
}
