import { ticketId } from "@/lib/input";
import { ticketView } from "@/lib/queue-service";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = ticketId.safeParse(id).success ? await ticketView(id) : null;
  if (!view) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
