import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";

/**
 * A believable half-finished day, timed around `now`. Every name is made up.
 * It is set up to show the rules: a checked-in appointment close to its time,
 * a customer who came too late to keep the slot, and bookings still to arrive.
 */
export function sampleDay(now: Date, day: string) {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
  /** Appointment times look odd at 3:47, so round them to 5 minutes. */
  const slot = (minutes: number) => new Date(Math.round(at(minutes).getTime() / 300_000) * 300_000);

  const ticket = (
    type: "WALK_IN" | "APPOINTMENT", number: number, customerName: string, serviceId: string,
    status: Prisma.TicketCreateManyInput["status"], rest: Partial<Prisma.TicketCreateManyInput>,
  ): Prisma.TicketCreateManyInput & { id: string } => ({
    id: randomUUID(), day, type, number, customerName, serviceId, status, createdAt: rest.arrivedAt ?? at(-180), ...rest,
  });

  const w1 = ticket("WALK_IN", 1, "Rafiq Mondol", "beard-trim", "COMPLETED", { arrivedAt: at(-85), startedAt: at(-80), endedAt: at(-64) });
  const a1 = ticket("APPOINTMENT", 1, "Nusrat Alam", "facial", "COMPLETED", { appointmentAt: slot(-60), arrivedAt: at(-66), startedAt: at(-61), endedAt: at(-15) });
  const w2 = ticket("WALK_IN", 2, "Tanvir Sarker", "haircut", "IN_SERVICE", { arrivedAt: at(-52), startedAt: at(-14) });
  const w3 = ticket("WALK_IN", 3, "Shapla Rozario", "facial", "MISSED", { arrivedAt: at(-48), endedAt: at(-15) });
  const w4 = ticket("WALK_IN", 4, "Mitali Biswas", "haircut", "WAITING", { arrivedAt: at(-31) });
  const w5 = ticket("WALK_IN", 5, "Jubayer Hoque", "beard-trim", "WAITING", { arrivedAt: at(-18) });
  const a2 = ticket("APPOINTMENT", 2, "Farhana Kabir", "haircut", "WAITING", { appointmentAt: slot(15), arrivedAt: at(-6) });
  const a3 = ticket("APPOINTMENT", 3, "Sohel Majumder", "beard-trim", "WAITING", { appointmentAt: slot(-35), arrivedAt: at(-9) });
  const a4 = ticket("APPOINTMENT", 4, "Rezwana Dutta", "haircut", "BOOKED", { appointmentAt: slot(75) });
  const a5 = ticket("APPOINTMENT", 5, "Imran Talukder", "hair-colour", "BOOKED", { appointmentAt: slot(140) });

  const event = (t: { id: string }, type: Prisma.QueueEventCreateManyInput["type"], minutes: number, reason?: string) => ({
    day, ticketId: t.id, type, at: at(minutes), reason,
  });
  const events = [
    event(a1, "CALLED", -61, "Appointment time has come."),
    event(a1, "COMPLETED", -15),
    event(w3, "MISSED", -15),
    event(w2, "CALLED", -14, "Waiting longest. No checked-in appointment is ahead."),
    event(a3, "ARRIVED", -9),
    event(a2, "ARRIVED", -6),
  ];
  return { tickets: [w1, a1, w2, w3, w4, a2, a3, a4, a5, w5], events };
}
