"use client";

import { displayWait } from "@/lib/queue-rules";
import { clock } from "@/lib/time";
import type { BoardView } from "@/lib/views";
import { StaleNotice } from "./stale-notice";
import { usePoll } from "./use-poll";

export function PublicBoard({ initial }: { initial: BoardView }) {
  const { data, stale } = usePoll("/api/board", initial);

  return (
    <div className="on-ink flex min-h-dvh flex-col bg-ink text-paper">
      {stale && <StaleNotice since={data.now} />}
      <main className="mx-auto grid w-full max-w-[var(--page)] flex-1 grid-cols-1 content-start gap-x-16 gap-y-8 px-4 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:px-12 lg:py-12">
        <section aria-live="polite" className="lg:sticky lg:top-12 lg:self-start">
          <h1 className="text-xl lg:text-3xl">Now serving</h1>
          <p className="mt-2 text-[clamp(5.5rem,20vw,16rem)] leading-none font-extrabold tracking-[-0.05em] text-accent-2">
            {data.current ?? "–"}
          </p>
          <p className="mt-4 max-w-[34ch] text-on-ink-muted lg:text-lg">
            {data.current ? "Please go to the desk when your token shows here." : "Nobody is being served at the moment."}
          </p>
          <p className="mt-4 text-on-ink-muted lg:text-lg">{clock(data.now)}</p>
        </section>

        <section aria-labelledby="waiting">
          <h2 id="waiting" className="text-xl lg:text-3xl">Waiting</h2>
          {data.queue.length === 0 ? (
            <p className="mt-4 border-t-2 border-paper pt-4 lg:text-lg">Nobody is waiting. Walk-ins can be seen now.</p>
          ) : (
            <table className="mt-3 w-full border-collapse">
              <thead>
                <tr className="border-b-2 border-paper text-left text-sm text-on-ink-muted lg:text-md">
                  <th scope="col" className="py-2 font-medium">Place</th>
                  <th scope="col" className="py-2 font-medium">Token</th>
                  <th scope="col" className="py-2 text-right font-medium">Estimated wait</th>
                </tr>
              </thead>
              <tbody>
                {data.queue.map((row) => (
                  <tr key={row.token} className="border-b border-ink-rule">
                    <td className="py-3 text-lg text-on-ink-muted lg:text-2xl">{row.position}</td>
                    <td className="py-3 text-2xl font-extrabold lg:text-[2.75rem] lg:leading-tight">{row.token}</td>
                    <td className="py-3 text-right text-xl font-extrabold text-accent-2 lg:text-3xl">{displayWait(row.waitMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-6 max-w-[60ch] text-sm text-on-ink-muted">
            W is a walk-in and A is an appointment. Appointments are called close to their booked time, so the order can change.
          </p>
        </section>
      </main>
    </div>
  );
}
