"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Check, Monitor, QrCode, Undo2, UserCheck, UserX } from "lucide-react";
import {
  callNextAction, checkInAction, finishAction, loadSampleDayAction, markMissedAction, returnToQueueAction, type ActionResult,
} from "@/app/actions";
import { displayStart, displayWait, RULES } from "@/lib/queue-rules";
import { clock, longDay } from "@/lib/time";
import type { StaffRow, StaffView } from "@/lib/views";
import { AddCustomer } from "./add-customer";
import { DayAhead } from "./day-ahead";
import { Slip } from "./slip";
import { StaleNotice } from "./stale-notice";
import { TicketCard } from "./ticket-card";
import { usePoll } from "./use-poll";

type Run = (action: () => Promise<ActionResult>, name?: string) => void;

export function StaffDesk({ initial }: { initial: StaffView }) {
  const { data, stale, refresh } = usePoll("/api/staff", initial);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [ticket, setTicket] = useState<{ id: string; token: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const [running, setRunning] = useState<string | undefined>();

  // Good news clears itself. Problems stay until they are read.
  useEffect(() => {
    if (!notice?.ok) return;
    const timer = setTimeout(() => setNotice(null), 6_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const run: Run = (action, name) => {
    setRunning(name);
    startTransition(async () => {
      const result = await action().catch(
        (): ActionResult => ({ ok: false, message: "That did not save. Check the connection and try again." }),
      );
      setNotice(result);
      await refresh();
    });
  };

  const showTicket = (row: { id: string; token: string }) => setTicket({ id: row.id, token: row.token });

  const empty = !data.current && !data.queue.length && !data.booked.length && !data.missed.length && !data.servedCount;

  return (
    <>
      <header className="border-b border-rule bg-paper-3">
        <div className="mx-auto flex min-h-14 w-full max-w-[var(--page)] flex-wrap items-center gap-x-6 px-4 lg:px-8">
          <h1 className="text-xl">Serial</h1>
          <p className="text-sm text-muted">{longDay(data.now)}, <span className="figure text-ink">{clock(data.now)}</span></p>
          <nav className="flex items-center gap-1 text-sm max-sm:-ml-2.5 max-sm:w-full sm:ml-auto">
            <Link href="/board" target="_blank" className="btn btn-quiet"><Monitor size={16} strokeWidth={1.75} aria-hidden /> Public board</Link>
          </nav>
        </div>
      </header>
      {stale && <StaleNotice since={data.now} />}

      <main className="mx-auto grid w-full max-w-[var(--page)] grid-cols-1 items-start gap-x-12 gap-y-10 px-4 pt-6 pb-24 lg:grid-cols-[minmax(0,1fr)_21rem] lg:px-8">
        {/* On narrow screens both columns dissolve into one, so adding a customer can sit right under the plate. */}
        <div className="contents min-w-0 grid-cols-1 gap-10 lg:grid">
          <NowPlate data={data} busy={busy} calling={busy && running === "call"} run={run} />
          <DayAhead data={data} />
          {empty ? (
            <section className="panel p-6">
              <h2 className="text-xl">No customers yet today</h2>
              <p className="mt-2 max-w-[56ch]">Add the first one with the form, or load a sample day of made-up customers to see how the queue works.</p>
              <button type="button" className="btn mt-5" disabled={busy} onClick={() => run(loadSampleDayAction)}>Load sample day</button>
            </section>
          ) : (
            <Queue data={data} busy={busy} run={run} showTicket={showTicket} />
          )}
          <Booked data={data} busy={busy} run={run} showTicket={showTicket} />
          <Missed data={data} busy={busy} run={run} />
        </div>

        <aside className="contents min-w-0 grid-cols-1 gap-8 lg:grid">
          <AddCustomer services={data.services} now={data.now} onAdded={(result) => { setNotice(result); if (result.ok && result.ticket) showTicket(result.ticket); void refresh(); }} />
          {ticket && <TicketCard key={ticket.id} ticket={ticket} onClose={() => setTicket(null)} />}
          <Log data={data} />
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-2 font-medium">How the order is decided</summary>
            <ul className="mt-1 list-disc space-y-2 pl-5">
              <li>Walk-ins are called in the order they arrive.</li>
              <li>An appointment goes first once its time comes, or slightly early if a walk-in would make it more than {RULES.maxAppointmentDelay} minutes late.</li>
              <li>After {RULES.maxAppointmentsInRow} appointments in a row, a waiting walk-in gets a turn.</li>
              <li>Someone more than {RULES.graceMinutes} minutes late for an appointment queues by arrival time.</li>
            </ul>
          </details>
          {!empty && (
            <div className="border-t border-rule pt-4 text-sm">
              <p className="text-muted">Trying this out? You can start again with made-up customers.</p>
              <button
                type="button" className="btn btn-small mt-3" disabled={busy}
                onClick={() => { if (window.confirm("This deletes everyone in today's queue and loads made-up customers. Continue?")) { setTicket(null); run(loadSampleDayAction); } }}
              >
                Replace with sample day
              </button>
            </div>
          )}
        </aside>
      </main>

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center p-4">
        {notice && (
          <p className={`notice pointer-events-auto flex max-w-2xl items-center gap-3 rounded-control py-1.5 pr-1.5 pl-4 text-sm ${notice.ok ? "on-ink bg-ink text-paper-3" : "bg-now text-ink"}`}>
            <span className="py-1.5">{notice.message}</span>
            <button type="button" className="btn btn-quiet text-current!" onClick={() => setNotice(null)}>Close</button>
          </p>
        )}
      </div>
    </>
  );
}

function NowPlate({ data, busy, calling, run }: { data: StaffView; busy: boolean; calling: boolean; run: Run }) {
  const { current, next } = data;
  const overrun = current ? current.elapsedMinutes - current.minutes : 0;
  return (
    <section aria-label="Now serving and next" className="on-ink grid grid-cols-1 rounded-panel max-lg:-order-2 bg-ink text-paper-3 md:grid-cols-2">
      <div className="flex flex-col p-5 lg:p-6">
        <h2 className="text-sm text-on-ink-muted">Now serving</h2>
        {current ? (
          <>
            <div className="mt-4 flex items-center gap-5">
              <p className="slip slip-now slip-big text-[3.5rem]" data-testid="current-token">{current.token}</p>
              <div className="min-w-0">
                <p className="text-xl font-medium break-words">{current.name}</p>
                <p className="mt-1 text-sm text-on-ink-muted">
                  {current.service}, <span className="figure">{current.elapsedMinutes}</span> of about <span className="figure">{current.minutes}</span> min{overrun > 0 && `, ${overrun} min over`}
                </p>
              </div>
            </div>
            <div className="mt-auto flex flex-wrap gap-2 pt-6">
              <button type="button" className="btn border-ink-rule" disabled={busy} onClick={() => run(() => finishAction(current.id))}><Check size={16} strokeWidth={1.75} aria-hidden /> Finish</button>
              <button type="button" className="btn btn-quiet min-h-10 text-on-ink-muted hover:text-paper-3!" disabled={busy} onClick={() => run(() => markMissedAction(current.id))}><UserX size={16} strokeWidth={1.75} aria-hidden /> Did not come</button>
            </div>
          </>
        ) : (
          <p className="mt-4 max-w-[30ch] text-xl">{next ? "The chair is free. Call the next customer." : "The chair is free and nobody is waiting."}</p>
        )}
      </div>

      <div className="flex flex-col border-t border-ink-rule p-5 md:border-t-0 md:border-l lg:p-6">
        <h2 className="text-sm text-on-ink-muted">Next</h2>
        {next ? (
          <>
            <p className="mt-4 text-xl font-medium break-words" data-testid="next-customer"><span className="figure">{next.token}</span> {next.name}</p>
            <p className="mt-1 text-sm text-on-ink-muted">{next.reason}</p>
            {data.likelyNext && (
              <p className="mt-2 text-sm text-now">If this service runs its usual length, {data.likelyNext} is expected first instead.</p>
            )}
          </>
        ) : (
          <p className="mt-4 max-w-[34ch]">{data.booked.length ? "Nobody has checked in. Mark booked customers as here when they arrive." : "Nobody is waiting."}</p>
        )}
        <div className="mt-auto pt-6">
          <button
            type="button" className="btn btn-primary min-h-13 w-full text-lg" disabled={busy || !next} aria-busy={calling}
            onClick={() => run(() => callNextAction(current?.id ?? null), "call")}
          >
            {calling ? "Calling…" : <>{current ? "Finish and call" : "Call"} {next?.token ?? "next"}</>}
          </button>
        </div>
      </div>
    </section>
  );
}

function BookingLabel({ row }: { row: StaffRow }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      {row.type === "WALK_IN" ? "Walk-in" : <span>Appointment <span className="figure">{clock(row.appointmentAt!)}</span></span>}
      {row.lostSlot && <span className="tag">Came late</span>}
    </span>
  );
}

interface ListProps { data: StaffView; busy: boolean; run: Run; showTicket: (row: StaffRow) => void }

function Queue({ data, busy, run, showTicket }: ListProps) {
  return (
    <section aria-labelledby="queue-title">
      <div className="panel-head">
        <h2 id="queue-title">Waiting</h2>
        <p className="text-sm text-muted">{data.queue.length} waiting, {data.servedCount} served today</p>
      </div>
      {data.queue.length === 0 ? (
        <p className="mt-3 border-t border-rule py-4 text-muted">Nobody is waiting. New walk-ins show here straight away.</p>
      ) : (
        <>
          <table className="queue mt-3 hidden md:table" data-testid="queue">
            <thead>
              <tr>
                <th scope="col">Place</th><th scope="col">Token</th><th scope="col">Customer</th><th scope="col">Booking</th><th scope="col">Wait</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.queue.map((row) => (
                <tr key={row.id}>
                  <td className="figure text-muted">{row.position}</td>
                  <td><Slip token={row.token} type={row.type} /></td>
                  <td><span className="font-medium break-words">{row.name}</span><span className="block text-xs text-muted">{row.service}, {row.minutes} min</span></td>
                  <td className="text-sm"><BookingLabel row={row} /><span className="block text-xs text-muted">Here since <span className="figure">{clock(row.arrivedAt!)}</span></span></td>
                  <td className="figure whitespace-nowrap"><span className="font-medium">{displayWait(row.waitMinutes!)}</span><span className="block text-xs text-muted">{clock(displayStart(data.now, row.waitMinutes!))}</span></td>
                  <td className="pr-0!"><RowActions row={row} busy={busy} run={run} showTicket={showTicket} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <ol className="mt-3 md:hidden">
            {data.queue.map((row) => (
              <li key={row.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] gap-x-3 border-t border-rule pt-4 pb-1.5">
                <Slip token={row.token} type={row.type} />
                <span className="min-w-0">
                  <span className="block font-medium break-words">{row.name}</span>
                  <span className="block text-sm text-muted">{row.service}</span>
                  <span className="mt-0.5 block text-sm"><BookingLabel row={row} /></span>
                </span>
                <span className="figure text-right">
                  <span className="block font-medium">{displayWait(row.waitMinutes!)}</span>
                  <span className="block text-sm text-muted">{clock(displayStart(data.now, row.waitMinutes!))}</span>
                </span>
                <span className="col-span-2 col-start-2 -ml-2.5"><RowActions row={row} busy={busy} run={run} showTicket={showTicket} /></span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function QrButton({ row, showTicket }: { row: StaffRow; showTicket: (row: StaffRow) => void }) {
  return <button type="button" className="btn btn-quiet" onClick={() => showTicket(row)} aria-label={`QR code for ${row.token}`}><QrCode size={16} strokeWidth={1.75} aria-hidden /> QR</button>;
}

function RowActions({ row, busy, run, showTicket }: { row: StaffRow; busy: boolean; run: Run; showTicket: (row: StaffRow) => void }) {
  return (
    <span className="flex gap-1 md:justify-end">
      <QrButton row={row} showTicket={showTicket} />
      <button type="button" className="btn btn-quiet md:-mr-2.5" disabled={busy} onClick={() => run(() => markMissedAction(row.id))} aria-label={`${row.token} left`}><UserX size={16} strokeWidth={1.75} aria-hidden /> Left</button>
    </span>
  );
}

function Booked({ data, busy, run, showTicket }: ListProps) {
  if (!data.booked.length) return null;
  return (
    <section aria-labelledby="booked-title">
      <div className="panel-head">
        <h2 id="booked-title">Booked, not here yet</h2>
        <p className="figure text-sm text-muted">{data.booked.length}</p>
      </div>
      <ul className="mt-3" data-testid="booked">
        {data.booked.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3">
            <Slip token={row.token} type={row.type} absent />{" "}
            <span className="min-w-40 flex-1">
              <span className="font-medium break-words">{row.name}</span>
              <span className="block text-xs text-muted">{row.service}, {row.minutes} min</span>
            </span>
            <span className="flex items-center gap-2">
              {row.lateMinutes > 0 && <span className="tag">{row.lateMinutes} min late</span>}
              <span className="figure text-sm">{clock(row.appointmentAt!)}</span>
            </span>
            <span className="flex gap-1 max-md:-ml-2.5 max-md:w-full">
              <QrButton row={row} showTicket={showTicket} />
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => run(() => markMissedAction(row.id))} aria-label={`${row.token} no-show`}><UserX size={16} strokeWidth={1.75} aria-hidden /> No-show</button>
              <button type="button" className="btn btn-small ml-1" disabled={busy} onClick={() => run(() => checkInAction(row.id))} aria-label={`${row.token} is here`}><UserCheck size={16} strokeWidth={1.75} aria-hidden /> Is here</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Missed({ data, busy, run }: { data: StaffView; busy: boolean; run: Run }) {
  if (!data.missed.length) return null;
  return (
    <section aria-labelledby="missed-title">
      <div className="panel-head">
        <h2 id="missed-title">Missed</h2>
        <p className="figure text-sm text-muted">{data.missed.length}</p>
      </div>
      <ul className="mt-3" data-testid="missed">
        {data.missed.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3">
            <Slip token={row.token} type={row.type} />
            <span className="min-w-40 flex-1 text-muted break-words">{row.name}</span>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => run(() => returnToQueueAction(row.id))} aria-label={`Return ${row.token} to queue`}><Undo2 size={16} strokeWidth={1.75} aria-hidden /> Return to queue</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const EVENT_TEXT: Record<string, string> = {
  ADDED: "added", ARRIVED: "arrived", CALLED: "called", COMPLETED: "finished", MISSED: "missed", RETURNED: "back in queue",
};

function Log({ data }: { data: StaffView }) {
  if (!data.events.length) return null;
  return (
    <section aria-labelledby="log-title">
      <div className="panel-head"><h2 id="log-title">Recent activity</h2></div>
      <ol className="mt-3 text-sm">
        {data.events.map((event) => (
          <li key={event.id} className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-2 border-t border-rule py-2">
            <time dateTime={event.at} className="figure text-muted">{clock(event.at)}</time>
            <span><span className="figure">{event.token}</span> {EVENT_TEXT[event.type]}{event.reason && <span className="block text-xs text-muted">{event.reason}</span>}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
