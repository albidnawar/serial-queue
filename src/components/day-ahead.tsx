import { RULES } from "@/lib/queue-rules";
import { clock } from "@/lib/time";
import type { StaffRow, StaffView } from "@/lib/views";

const MINUTE = 60_000;
const HALF_HOUR = 30 * MINUTE;
/** Keeps a 15-minute service wide enough to read its token. */
const PIXELS_PER_MINUTE = 3;

interface Block { row: StaffRow; from: number; minutes: number; kind: "now" | "walk-in" | "appointment" | "absent" }

const LOOK = {
  now: "bg-now text-ink",
  "walk-in": "bg-slip text-ink",
  appointment: "bg-ink text-paper-3",
  absent: "border border-dashed border-line bg-paper text-ink",
} as const;

/** The forecast behind every waiting time, drawn to scale. */
export function DayAhead({ data }: { data: StaffView }) {
  const { current } = data;
  const blocks: Block[] = [
    ...(current
      ? [{ row: current, from: 0, minutes: current.elapsedMinutes < current.minutes ? current.minutes - current.elapsedMinutes : RULES.overrunMinutes, kind: "now" as const }]
      : []),
    ...data.queue.map((row) => ({ row, from: row.waitMinutes!, minutes: row.minutes, kind: row.type === "WALK_IN" ? ("walk-in" as const) : ("appointment" as const) })),
    // Bookings past the grace period have no forecast, so they hold no time here either.
    ...data.booked.filter((row) => row.waitMinutes !== null).map((row) => ({ row, from: row.waitMinutes!, minutes: row.minutes, kind: "absent" as const })),
  ].sort((a, b) => a.from - b.from);

  if (!blocks.length) return null;

  const now = new Date(data.now).getTime();
  const total = Math.max(60, ...blocks.map((b) => b.from + b.minutes));
  const percent = (minutes: number) => `${(minutes / total) * 100}%`;
  const time = (minutes: number) => clock(new Date(now + minutes * MINUTE));

  const ticks: number[] = [];
  for (let t = Math.ceil(now / HALF_HOUR) * HALF_HOUR; t <= now + total * MINUTE; t += HALF_HOUR) ticks.push((t - now) / MINUTE);

  const summary = blocks.map((b) => (b.kind === "now" ? `${b.row.token} now, until about ${time(b.minutes)}` : `${b.row.token} about ${time(b.from)}`)).join("; ");

  return (
    <section aria-labelledby="ahead-title">
      <div className="panel-head flex-wrap">
        <h2 id="ahead-title">The day ahead</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <Key look={LOOK.now}>Now</Key>
          <Key look={LOOK["walk-in"]}>Walk-in</Key>
          <Key look={LOOK.appointment}>Appointment</Key>
          <Key look={LOOK.absent}>Not here yet</Key>
        </ul>
      </div>
      <div className="mt-3 overflow-x-auto rounded-control pb-1" tabIndex={0} role="group" aria-label="Forecast, scrolls sideways">
        <div role="img" aria-label={summary} className="relative h-20" style={{ minWidth: total * PIXELS_PER_MINUTE }} data-testid="day-ahead">
          {ticks.map((tick) => (
            <span key={tick} aria-hidden className="absolute inset-y-0 border-l border-rule" style={{ left: percent(tick) }}>
              {/* A label too close to the end would be cut off. */}
              {tick < total - 22 && <span className="figure absolute bottom-0 left-1.5 text-xs whitespace-nowrap text-muted">{time(tick)}</span>}
            </span>
          ))}
          {blocks.map((b) => (
            <span key={b.row.id} aria-hidden title={`${b.row.token}, ${b.row.service}, about ${time(b.from)}`} className="absolute top-0 h-12 pr-0.5" style={{ left: percent(b.from), width: percent(b.minutes) }}>
              <span className={`flex h-full items-center rounded-slip px-2 font-mono text-sm font-medium ${LOOK[b.kind]}`}>{b.row.token}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Key({ look, children }: { look: string; children: string }) {
  return <li className="flex items-center gap-1.5"><span aria-hidden className={`h-3 w-4 rounded-[2px] ${look}`} />{children}</li>;
}
