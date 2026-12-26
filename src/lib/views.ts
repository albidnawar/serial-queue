import type { TicketStatus, TicketType } from "./queue-rules";

/** What each screen receives. Dates travel as ISO strings. */

export interface StaffRow {
  id: string;
  token: string;
  name: string;
  type: TicketType;
  service: string;
  minutes: number;
  appointmentAt: string | null;
  arrivedAt: string | null;
  /** Arrived after the grace period, so queues by arrival time. */
  lostSlot: boolean;
  position: number | null;
  waitMinutes: number | null;
}

export interface StaffView {
  now: string;
  services: { id: string; name: string; minutes: number }[];
  current: (StaffRow & { elapsedMinutes: number }) | null;
  /** Who "Call next" would call at this moment. */
  next: { id: string; token: string; name: string; reason: string } | null;
  /** Set when someone else is expected first if the current service runs its usual length. */
  likelyNext: string | null;
  queue: StaffRow[];
  booked: (StaffRow & { lateMinutes: number })[];
  missed: StaffRow[];
  servedCount: number;
  events: { id: string; token: string; type: string; at: string; reason: string | null }[];
}

export interface BoardView {
  now: string;
  current: string | null;
  queue: { token: string; position: number; waitMinutes: number }[];
}

export interface TicketView {
  now: string;
  token: string;
  type: TicketType;
  service: string;
  status: TicketStatus | "EXPIRED";
  appointmentAt: string | null;
  lostSlot: boolean;
  position: number | null;
  waitMinutes: number | null;
  expectedAhead: number;
  /** Token being served now. */
  current: string | null;
}
