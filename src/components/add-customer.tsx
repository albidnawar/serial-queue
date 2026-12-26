"use client";

import { useRef, useState, useTransition } from "react";
import { CalendarClock, Footprints, UserPlus } from "lucide-react";
import { addTicketAction, type ActionResult } from "@/app/actions";
import { dhakaTime } from "@/lib/time";
import type { StaffView } from "@/lib/views";

interface Props { services: StaffView["services"]; now: string; onAdded: (result: ActionResult) => void }

export function AddCustomer({ services, now, onAdded }: Props) {
  const [type, setType] = useState<"WALK_IN" | "APPOINTMENT">("WALK_IN");
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { ...Object.fromEntries(new FormData(event.currentTarget)), type };
    startTransition(async () => {
      const result = await addTicketAction(input).catch(
        (): ActionResult => ({ ok: false, message: "That did not save. Check the connection and try again." }),
      );
      if (result.ok) {
        setError(null);
        form.current?.reset();
        setType("WALK_IN");
        onAdded(result);
      } else {
        setError(result);
        const field = result.field && form.current?.elements.namedItem(result.field);
        if (field instanceof HTMLElement) field.focus();
      }
    });
  }

  const invalid = (field: string) => (error?.field === field ? { "aria-invalid": true, "aria-describedby": "add-error" } : {});

  return (
    <section id="add" aria-labelledby="add-title" className="panel p-5">
      <div className="panel-head"><h2 id="add-title">Add customer</h2></div>
      <form ref={form} onSubmit={submit} noValidate className="mt-4 grid grid-cols-1 gap-4">
        <fieldset>
          <legend className="sr-only">Booking type</legend>
          <div className="cells">
            <label><input type="radio" name="type" value="WALK_IN" checked={type === "WALK_IN"} onChange={() => setType("WALK_IN")} /><Footprints size={16} strokeWidth={1.75} aria-hidden /> Walk-in</label>
            <label><input type="radio" name="type" value="APPOINTMENT" checked={type === "APPOINTMENT"} onChange={() => setType("APPOINTMENT")} /><CalendarClock size={16} strokeWidth={1.75} aria-hidden /> Appointment</label>
          </div>
        </fieldset>
        <label className="grid gap-1.5 text-sm">
          Customer name
          <input name="customerName" className="field" autoComplete="off" maxLength={60} {...invalid("customerName")} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Service
          <select name="serviceId" className="field" defaultValue={services[0]?.id} {...invalid("serviceId")}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.minutes} min</option>)}
          </select>
        </label>
        {type === "APPOINTMENT" && (
          <label className="grid gap-1.5 text-sm">
            Time today
            <input name="time" type="time" className="field" min={dhakaTime(new Date(now))} {...invalid("time")} />
          </label>
        )}
        {error && <p id="add-error" role="alert" className="text-sm font-medium text-error">{error.message}</p>}
        <button type="submit" className="btn min-h-11" disabled={busy} aria-busy={busy}>
          <UserPlus size={16} strokeWidth={1.75} aria-hidden /> {busy ? "Adding…" : type === "WALK_IN" ? "Add to queue" : "Book appointment"}
        </button>
      </form>
    </section>
  );
}
