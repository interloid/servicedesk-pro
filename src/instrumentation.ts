import type { Instrumentation } from "next";

import { SENTRY_DATA_COLLECTION } from "@/config/sentry";

// Tracing costs server CPU and Sentry quota. Errors are always
// reported, whatever this is.
const TRACES_SAMPLE_RATE = 0.01;

export async function register() {
  if (!process.env.SENTRY_DSN) return;

  if (process.env.NEXT_RUNTIME === "nodejs") {
    const Sentry = await import("@sentry/nextjs");
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NEXT_PUBLIC_APP_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: TRACES_SAMPLE_RATE,
      dataCollection: SENTRY_DATA_COLLECTION,
    });
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    const Sentry = await import("@sentry/nextjs");
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NEXT_PUBLIC_APP_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: TRACES_SAMPLE_RATE,
      dataCollection: SENTRY_DATA_COLLECTION,
    });
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  ...args
) => {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
