"use client";

import { displayWait } from "@/lib/queue-rules";
import { clock } from "@/lib/time";
import type { BoardView } from "@/lib/views";
import { Slip } from "./slip";
import { StaleNotice } from "./stale-notice";
import { usePoll } from "./use-poll";

const typeOf = (token: string) => (token.startsWith("A") ? "APPOINTMENT" : "WALK_IN");

export function PublicBoard({ initial }: { initial: BoardView }) {
  const { data, stale } = usePoll("/api/board", initial);

  return (
    <div className="on-ink flex min-h-dvh flex-col bg-ink text-paper-3">
      {stale && <StaleNotice since={data.now} />}
      <main className="mx-auto grid w-full max-w-[120rem] flex-1 grid-cols-1 content-start gap-x-20 gap-y-10 px-4 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:px-12 lg:py-12 2xl:px-20 2xl:py-16">
        <section aria-live="polite" className="lg:sticky lg:top-12 lg:self-start">
          <h1 className="text-xl lg:text-3xl">Now serving</h1>
          {data.current ? (
            <p key={data.current} className="slip slip-now slip-big called mt-4 w-full text-[clamp(6rem,24vw,8rem)] lg:mt-6 lg:text-[clamp(8rem,17vw,21rem)]">{data.current}</p>
          ) : (
            <p className="mt-4 text-2xl text-on-ink-muted lg:mt-6 lg:text-3xl">Nobody at the moment</p>
          )}
          <p className="mt-5 max-w-[36ch] text-on-ink-muted lg:text-xl 2xl:text-3xl">
            {data.current ? "Please go to the desk when your token shows here." : "The desk will call the next token shortly."}
          </p>
          <p className="figure mt-6 text-xl lg:text-3xl 2xl:text-5xl">{clock(data.now)}</p>
        </section>

        <section aria-labelledby="waiting">
          <h2 id="waiting" className="text-xl lg:text-3xl">Waiting</h2>
          {data.queue.length === 0 ? (
            <p className="mt-4 border-t border-ink-rule pt-4 text-on-ink-muted lg:mt-6 lg:text-xl">Nobody is waiting. Walk-ins can be seen now.</p>
          ) : (
            <table className="mt-4 w-full border-collapse lg:mt-6">
              <thead className="text-left text-sm text-on-ink-muted lg:text-lg 2xl:text-2xl">
                <tr>
                  <th scope="col" className="pb-2 font-normal">Place</th>
                  <th scope="col" className="pb-2 font-normal">Token</th>
                  <th scope="col" className="pb-2 text-right font-normal">Estimated wait</th>
                </tr>
              </thead>
              <tbody>
                {data.queue.map((row) => (
                  <tr key={row.token} className="border-t border-ink-rule">
                    <td className="figure py-3 text-lg text-on-ink-muted lg:py-4 lg:text-2xl 2xl:text-4xl">{row.position}</td>
                    <td className="py-3 lg:py-4"><Slip token={row.token} type={typeOf(row.token)} className="h-10 min-w-16 text-xl lg:h-14 lg:min-w-24 lg:text-3xl 2xl:h-20 2xl:min-w-36 2xl:text-5xl" /></td>
                    <td className="figure py-3 text-right text-xl lg:py-4 lg:text-3xl 2xl:text-5xl">{displayWait(row.waitMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-6 max-w-[60ch] text-sm text-on-ink-muted lg:text-md 2xl:text-xl">
            W is a walk-in and A is an appointment. Appointments are called close to their booked time, so the order can change.
          </p>
        </section>
      </main>
    </div>
  );
}
