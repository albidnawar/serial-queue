"use client";

import Link from "next/link";
import { bookedStart, displayStart, displayWait, RULES } from "@/lib/queue-rules";
import { clock } from "@/lib/time";
import type { TicketView } from "@/lib/views";
import { StaleNotice } from "./stale-notice";
import { usePoll } from "./use-poll";

const ordinal = (n: number) => {
  const tail = n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${tail}`;
};

export function TicketStatusView({ id, initial }: { id: string; initial: TicketView }) {
  const { data, stale } = usePoll(`/api/tickets/${id}`, initial);

  return (
    <>
      {stale && <StaleNotice since={data.now} />}
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-lg">Your token</h1>
          <p className="text-sm text-muted">
            {data.service}
            {data.appointmentAt && `, booked for ${clock(data.appointmentAt)}`}
          </p>
        </div>
        <p className={`slip slip-big mt-3 w-full text-[7.5rem] ${data.status === "IN_SERVICE" ? "slip-now" : data.type === "APPOINTMENT" ? "slip-appointment" : "slip-walk-in"}`}>{data.token}</p>
        <div aria-live="polite" className="panel mt-3 px-5 py-5">
          <Status data={data} />
        </div>
        <p className="mt-6 text-sm text-muted">
          {data.current && data.status !== "IN_SERVICE" && `Now serving ${data.current}. `}
          Updated {clock(data.now)}. This page updates by itself.
        </p>
        <Link href="/board" className="mt-3 inline-flex min-h-11 items-center self-start text-sm underline">See the whole queue</Link>
      </main>
    </>
  );
}

function Estimate({ minutes, start }: { minutes: number; start: Date }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-rule pt-4">
      <div>
        <dt className="text-sm text-muted">Estimated wait</dt>
        <dd className="figure mt-1 text-xl">{displayWait(minutes)}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted">Around</dt>
        <dd className="figure mt-1 text-xl">{clock(start)}</dd>
      </div>
    </dl>
  );
}

function Status({ data }: { data: TicketView }) {
  switch (data.status) {
    case "WAITING":
      return (
        <>
          <h2 className="text-2xl">{data.position === 1 ? "You are next" : `You are ${ordinal(data.position ?? 0)} in line`}</h2>
          <Estimate minutes={data.waitMinutes ?? 0} start={displayStart(data.now, data.waitMinutes ?? 0)} />
          {data.expectedAhead > 0 && (
            <p className="mt-4 text-sm">
              This includes time kept for {data.expectedAhead === 1 ? "a booked customer who is" : `${data.expectedAhead} booked customers who are`} still on the way.
            </p>
          )}
          {data.lostSlot && (
            <p className="mt-4 text-sm">You arrived more than {RULES.graceMinutes} minutes after your booked time, so you are queued by arrival time.</p>
          )}
          <p className="mt-4 text-sm">Your place can change, because appointments are called close to their booked time.</p>
        </>
      );
    case "BOOKED":
      return (
        <>
          <h2 className="text-2xl">You are booked for {data.appointmentAt && clock(data.appointmentAt)}</h2>
          {data.waitMinutes !== null && data.appointmentAt && (
            <Estimate minutes={data.waitMinutes} start={bookedStart(data.now, data.waitMinutes, data.appointmentAt)} />
          )}
          <p className="mt-4">
            Tell the desk when you arrive, and you will see your place in line here. Your slot is kept for {RULES.graceMinutes} minutes after that time. Later than that, you queue by arrival time.
          </p>
        </>
      );
    case "IN_SERVICE":
      return (
        <>
          <h2 className="text-2xl">It is your turn</h2>
          <p className="mt-3">Please go to the desk now.</p>
        </>
      );
    case "COMPLETED":
      return (
        <>
          <h2 className="text-2xl">All done</h2>
          <p className="mt-3">Thank you for your visit.</p>
        </>
      );
    case "MISSED":
      return (
        <>
          <h2 className="text-2xl">We missed you</h2>
          <p className="mt-3">Your token was called or your booked time passed. Speak to the desk and they can put you back in the queue.</p>
        </>
      );
    case "EXPIRED":
      return (
        <>
          <h2 className="text-2xl">This token is from another day</h2>
          <p className="mt-3">Tokens start again each day. Ask the desk for a new one.</p>
        </>
      );
  }
}
