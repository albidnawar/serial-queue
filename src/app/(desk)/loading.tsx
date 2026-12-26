export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-[var(--page)] px-4 py-8 lg:px-8" aria-busy="true">
      <p className="text-muted">Loading the queue…</p>
      <div className="mt-4 h-56 bg-paper-2" />
      <div className="mt-8 space-y-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-11 bg-paper-2" />)}
      </div>
    </main>
  );
}
