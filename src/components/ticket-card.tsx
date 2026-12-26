"use client";

import { useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { X } from "lucide-react";

/** Only shown after a click, so `window` is always there. */
export function TicketCard({ ticket, onClose }: { ticket: { id: string; token: string }; onClose: () => void }) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, and React would treat it as a cleanup.
    card.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const url = `${window.location.origin}/t/${ticket.id}`;
  return (
    <section ref={card} aria-label={`Ticket ${ticket.token}`} className="panel p-5 max-lg:-order-1" data-testid="ticket-card">
      <div className="flex items-start justify-between gap-4">
        <h2 className="font-mono text-3xl">{ticket.token}</h2>
        <button type="button" className="btn btn-quiet -mr-2" onClick={onClose}><X size={16} strokeWidth={1.75} aria-hidden /> Close</button>
      </div>
      <QRCodeSVG value={url} size={176} marginSize={2} title={`QR code for ${ticket.token}`} className="mt-3 h-44 w-44" />
      <p className="mt-3 text-sm">The customer scans this to follow their place and waiting time on their phone.</p>
      <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium underline">Open the customer&apos;s page</a>
    </section>
  );
}
