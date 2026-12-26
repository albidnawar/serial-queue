import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketStatusView } from "@/components/ticket-status";
import { ticketId } from "@/lib/input";
import { ticketView } from "@/lib/queue-service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My place in the queue", referrer: "no-referrer" };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = ticketId.safeParse(id).success ? await ticketView(id) : null;
  if (!view) notFound();
  return <TicketStatusView id={id} initial={view} />;
}
