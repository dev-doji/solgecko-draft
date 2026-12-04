"use client";
import { useEffect } from "react";

/** Registers the service worker, which makes the app installable. Skipped while developing. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
