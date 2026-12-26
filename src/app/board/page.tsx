import type { Metadata } from "next";
import { PublicBoard } from "@/components/public-board";
import { boardView } from "@/lib/queue-service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Waiting room board" };

export default async function BoardPage() {
  return <PublicBoard initial={await boardView()} />;
}
