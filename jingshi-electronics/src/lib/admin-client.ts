"use client";

import { isAbortError } from "@/lib/abort";

export async function adminFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  try {
    const res = await fetch(input, init);
    if (res.status === 401 && typeof window !== "undefined") {
      window.location.replace("/login?from=/admin");
    }
    return res;
  } catch (err) {
    if (isAbortError(err)) {
      return new Response("{}", {
        status: 499,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw err;
  }
}
