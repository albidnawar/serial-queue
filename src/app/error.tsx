"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl">The queue could not be loaded</h1>
      <p className="mt-3">Something went wrong on this screen. The saved queue has not changed. Try again in a moment.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={reset}>Try again</button>
    </main>
  );
}
