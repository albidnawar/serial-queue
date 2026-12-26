import type { TicketType } from "@/lib/queue-rules";

/** The token as a ticket. Dark is an appointment, grey a walk-in, dashed someone not here yet. */
export function Slip({ token, type, absent, className = "" }: { token: string; type: TicketType; absent?: boolean; className?: string }) {
  const kind = absent ? "slip-absent" : type === "APPOINTMENT" ? "slip-appointment" : "slip-walk-in";
  return <span className={`slip ${kind} ${className}`}>{token}</span>;
}
