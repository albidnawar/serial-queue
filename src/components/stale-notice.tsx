import { clock } from "@/lib/time";

export function StaleNotice({ since }: { since: string }) {
  return (
    <p role="alert" className="bg-accent-2 px-4 py-2 text-sm font-medium text-ink lg:px-8">
      Not updating. This is the queue as it was at {clock(since)}. Trying again every few seconds.
    </p>
  );
}
