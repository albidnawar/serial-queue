import { boardView } from "@/lib/queue-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await boardView(), { headers: { "Cache-Control": "no-store" } });
}
