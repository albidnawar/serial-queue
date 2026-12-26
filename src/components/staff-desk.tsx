"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { CalendarClock, Check, ChevronRight, Footprints, Monitor, QrCode, Undo2, UserCheck, UserX } from "lucide-react";
import {
  callNextAction, checkInAction, finishAction, loadSampleDayAction, markMissedAction, returnToQueueAction, type ActionResult,
} from "@/app/actions";
import { displayStart, displayWait, RULES } from "@/lib/queue-rules";
import { clock, longDay } from "@/lib/time";
import type { StaffRow, StaffView } from "@/lib/views";
import { AddCustomer } from "./add-customer";
import { StaleNotice } from "./stale-notice";
import { TicketCard } from "./ticket-card";
import { usePoll } from "./use-poll";

type Run = (action: () => Promise<ActionResult>) => void;

export function StaffDesk({ initial }: { initial: StaffView }) {
  const { data, stale, refresh } = usePoll("/api/staff", initial);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [ticket, setTicket] = useState<{ id: string; token: string } | null>(null);
  const [busy, startTransition] = useTransition();

  // Good news clears itself. Problems stay until they are read.
  useEffect(() => {
    if (!notice?.ok) return;
    const timer = setTimeout(() => setNotice(null), 6_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const run: Run = (action) =>
    startTransition(async () => {
      const result = await action().catch(
        (): ActionResult => ({ ok: false, message: "That did not save. Check the connection and try again." }),
      );
      setNotice(result);
      await refresh();
    });

  const showTicket = (row: { id: string; token: string }) => setTicket({ id: row.id, token: row.token });

  const empty = !data.current && !data.queue.length && !data.booked.length && !data.missed.length && !data.servedCount;

  return (
    <>
      <header className="on-ink bg-ink text-paper">
        <div className="mx-auto flex min-h-14 w-full max-w-[var(--page)] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 lg:px-8">
          <h1 className="text-xl">Serial</h1>
          <p className="text-sm text-on-ink-muted">{longDay(data.now)}, {clock(data.now)}</p>
          <nav className="ml-auto flex items-center gap-4 text-sm">
            <a href="#add" className="inline-flex min-h-11 items-center lg:hidden">Add customer</a>
            <Link href="/board" target="_blank" className="inline-flex min-h-11 items-center gap-2">
              <Monitor size={18} aria-hidden /> Public board
            </Link>
          </nav>
        </div>
      </header>
      {stale && <StaleNotice since={data.now} />}

      <main className="mx-auto grid w-full max-w-[var(--page)] grid-cols-1 items-start gap-x-10 gap-y-8 px-4 pt-6 pb-24 lg:grid-cols-[minmax(0,1fr)_22rem] lg:px-8">
        <div className="grid min-w-0 grid-cols-1 gap-8">
          <NowPlate data={data} busy={busy} run={run} />
          {empty ? (
            <section className="border-2 border-ink p-6">
              <h2 className="text-xl">No customers yet today</h2>
              <p className="mt-2 max-w-[56ch]">Add the first one with the form, or load a sample day of made-up customers to see how the queue works.</p>
              <button type="button" className="btn mt-4" disabled={busy} onClick={() => run(loadSampleDayAction)}>Load sample day</button>
            </section>
          ) : (
            <Queue data={data} busy={busy} run={run} showTicket={showTicket} />
          )}
          <Booked data={data} busy={busy} run={run} showTicket={showTicket} />
          <Missed data={data} busy={busy} run={run} />
        </div>

        <aside className="grid min-w-0 grid-cols-1 gap-8">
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
              <p>Trying this out? You can start again with made-up customers.</p>
              <button
                type="button" className="btn btn-row mt-3" disabled={busy}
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
          <p className={`pointer-events-auto flex max-w-2xl items-center gap-4 border-2 border-ink py-1 pr-1 pl-4 text-sm font-medium ${notice.ok ? "bg-paper-3 text-ink" : "bg-accent-2 text-ink"}`}>
            <span className="py-2">{notice.message}</span>
            <button type="button" className="btn btn-row border-0" onClick={() => setNotice(null)}>Close</button>
          </p>
        )}
      </div>
    </>
  );
}

function NowPlate({ data, busy, run }: { data: StaffView; busy: boolean; run: Run }) {
  const { current, next } = data;
  const overrun = current ? current.elapsedMinutes - current.minutes : 0;
  return (
    <section aria-label="Now serving and next" className="on-ink grid grid-cols-1 bg-ink text-paper md:grid-cols-2">
      <div className="p-5 lg:p-6">
        <h2 className="text-md">Now serving</h2>
        {current ? (
          <>
            <p className="mt-2 text-[4.5rem] leading-none font-extrabold tracking-[-0.05em] text-accent-2" data-testid="current-token">{current.token}</p>
            <p className="mt-3 text-lg font-extrabold break-words">{current.name}</p>
            <p className="mt-1 text-sm text-on-ink-muted">
              {current.service}, {current.elapsedMinutes} of about {current.minutes} min{overrun > 0 && `, ${overrun} min over`}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" className="btn" disabled={busy} onClick={() => run(() => finishAction(current.id))}><Check size={18} aria-hidden /> Finish</button>
              <button type="button" className="btn" disabled={busy} onClick={() => run(() => markMissedAction(current.id))}><UserX size={18} aria-hidden /> Did not come</button>
            </div>
          </>
        ) : (
          <p className="mt-3 max-w-[30ch] text-lg">{next ? "The chair is free. Call the next customer." : "The chair is free and nobody is waiting."}</p>
        )}
      </div>

      <div className="flex flex-col border-t border-ink-rule p-5 md:border-t-0 md:border-l lg:p-6">
        <h2 className="text-md">Next</h2>
        {next ? (
          <>
            <p className="mt-2 text-2xl font-extrabold break-words" data-testid="next-customer">{next.token} {next.name}</p>
            <p className="mt-2 text-sm text-on-ink-muted">{next.reason}</p>
            {data.likelyNext && (
              <p className="mt-2 text-sm text-accent-2">If this service runs its usual length, {data.likelyNext} is expected first instead.</p>
            )}
          </>
        ) : (
          <p className="mt-3 max-w-[34ch]">{data.booked.length ? "Nobody has checked in. Mark booked customers as here when they arrive." : "Nobody is waiting."}</p>
        )}
        <div className="mt-auto pt-5">
          <button
            type="button" className="btn btn-primary min-h-13 w-full text-md" disabled={busy || !next}
            onClick={() => run(() => callNextAction(current?.id ?? null))}
          >
            {current ? "Finish and call" : "Call"} {next?.token ?? "next"} <ChevronRight size={20} aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}

function TypeLabel({ row }: { row: StaffRow }) {
  const Icon = row.type === "WALK_IN" ? Footprints : CalendarClock;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <Icon size={16} aria-hidden className="shrink-0" />
      {row.type === "WALK_IN" ? "Walk-in" : `Appointment ${clock(row.appointmentAt!)}`}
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
        <p className="py-4">Nobody is waiting. New walk-ins show here straight away.</p>
      ) : (
        <>
          <table className="queue hidden md:table" data-testid="queue">
            <thead>
              <tr>
                <th scope="col">Place</th><th scope="col">Token</th><th scope="col">Customer</th><th scope="col">Booking</th><th scope="col">Wait</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.queue.map((row) => (
                <tr key={row.id}>
                  <td>{row.position}</td>
                  <td className="text-lg! font-extrabold">{row.token}</td>
                  <td><span className="font-medium break-words">{row.name}</span><br /><span className="text-xs text-muted">{row.service}, {row.minutes} min</span></td>
                  <td><TypeLabel row={row} /><br /><span className="text-xs text-muted">Here since {clock(row.arrivedAt!)}</span></td>
                  <td className="whitespace-nowrap"><span className="text-md font-extrabold">{displayWait(row.waitMinutes!)}</span><br /><span className="text-xs text-muted">{clock(displayStart(data.now, row.waitMinutes!))}</span></td>
                  <td className="pr-0!"><RowActions row={row} busy={busy} run={run} showTicket={showTicket} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <ol className="md:hidden">
            {data.queue.map((row) => (
              <li key={row.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-x-3 border-b border-rule py-4">
                <span className="text-xl font-extrabold">{row.token}</span>
                <span className="min-w-0">
                  <span className="block font-medium break-words">{row.name}</span>
                  <span className="block text-sm text-muted">{row.service}</span>
                  <span className="mt-1 block text-sm"><TypeLabel row={row} /></span>
                </span>
                <span className="text-right">
                  <span className="block font-extrabold">{displayWait(row.waitMinutes!)}</span>
                  <span className="block text-sm text-muted">{clock(displayStart(data.now, row.waitMinutes!))}</span>
                </span>
                <span className="col-span-3 mt-3"><RowActions row={row} busy={busy} run={run} showTicket={showTicket} /></span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function RowActions({ row, busy, run, showTicket }: { row: StaffRow; busy: boolean; run: Run; showTicket: (row: StaffRow) => void }) {
  return (
    <span className="flex gap-2 md:justify-end">
      <button type="button" className="btn btn-row" onClick={() => showTicket(row)} aria-label={`QR code for ${row.token}`}><QrCode size={16} aria-hidden /> QR</button>
      <button type="button" className="btn btn-row" disabled={busy} onClick={() => run(() => markMissedAction(row.id))} aria-label={`${row.token} left`}><UserX size={16} aria-hidden /> Left</button>
    </span>
  );
}

function Booked({ data, busy, run, showTicket }: ListProps) {
  if (!data.booked.length) return null;
  return (
    <section aria-labelledby="booked-title">
      <div className="panel-head">
        <h2 id="booked-title">Booked, not here yet</h2>
        <p className="text-sm text-muted">{data.booked.length}</p>
      </div>
      <ul data-testid="booked">
        {data.booked.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-rule py-3">
            <span className="w-24 font-extrabold">{clock(row.appointmentAt!)}</span>
            <span className="min-w-48 flex-1">
              <span className="font-medium break-words">{row.token} {row.name}</span>
              <span className="block text-xs text-muted">{row.service}, {row.minutes} min</span>
            </span>
            {row.lateMinutes > 0 && <span className="tag">{row.lateMinutes} min late</span>}
            <span className="flex gap-2">
              <button type="button" className="btn btn-row" onClick={() => showTicket(row)} aria-label={`QR code for ${row.token}`}><QrCode size={16} aria-hidden /> QR</button>
              <button type="button" className="btn btn-row" disabled={busy} onClick={() => run(() => markMissedAction(row.id))} aria-label={`${row.token} no-show`}><UserX size={16} aria-hidden /> No-show</button>
              <button type="button" className="btn btn-row" disabled={busy} onClick={() => run(() => checkInAction(row.id))} aria-label={`${row.token} is here`}><UserCheck size={16} aria-hidden /> Is here</button>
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
        <p className="text-sm text-muted">{data.missed.length}</p>
      </div>
      <ul data-testid="missed">
        {data.missed.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule py-3">
            <span className="min-w-48 flex-1 font-medium break-words">{row.token} {row.name}</span>
            <button type="button" className="btn btn-row" disabled={busy} onClick={() => run(() => returnToQueueAction(row.id))} aria-label={`Return ${row.token} to queue`}><Undo2 size={16} aria-hidden /> Return to queue</button>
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
      <ol className="text-sm">
        {data.events.map((event) => (
          <li key={event.id} className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-2 border-b border-rule py-2">
            <time dateTime={event.at} className="text-muted">{clock(event.at)}</time>
            <span><span className="font-medium">{event.token} {EVENT_TEXT[event.type]}</span>{event.reason && <span className="block text-xs text-muted">{event.reason}</span>}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
