"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const EVERY = 5_000;

/** Refresh a view every 5 seconds while the tab is visible. */
export function usePoll<T>(url: string, initial: T) {
  const [data, setData] = useState(initial);
  const [stale, setStale] = useState(false);
  const sent = useRef(0);
  const applied = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++sent.current;
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as T;
      // A slow old answer must not replace a newer one.
      if (id < applied.current) return;
      applied.current = id;
      setData(next);
      setStale(false);
    } catch {
      if (id >= applied.current) setStale(true);
    }
  }, [url]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(tick, EVERY);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  return { data, stale, refresh };
}
