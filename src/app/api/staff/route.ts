import { staffView } from "@/lib/queue-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await staffView(), { headers: { "Cache-Control": "no-store" } });
}
