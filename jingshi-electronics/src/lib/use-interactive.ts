"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const ready = () => true;
const initial = () => false;

// Never accept input into a server-rendered controlled field before React
// attaches its handlers. Client-side navigations are interactive right away.
export function useInteractive() {
  return useSyncExternalStore(subscribe, ready, initial);
}
