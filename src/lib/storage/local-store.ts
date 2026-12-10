"use client";

import { useSyncExternalStore } from "react";
import { initialState, migrate, STORAGE_KEY, type LocalState } from "./schema";

/**
 * Tiny external store backed by localStorage.
 * Components subscribe with useAppState(selector). All writes go through update().
 */

let state: LocalState | null = null;
const listeners = new Set<() => void>();
const SERVER_SNAPSHOT = initialState();

function load(): LocalState {
  if (state) return state;
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    state = migrate(raw ? JSON.parse(raw) : null);
    persist(state);
  } catch {
    state = initialState();
  }
  return state;
}

function persist(s: LocalState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Storage full or disabled (private mode). The app keeps working in memory.
  }
}

export function getState(): LocalState {
  return load();
}

export function update(fn: (s: LocalState) => LocalState) {
  const next = fn(load());
  state = next;
  persist(next);
  listeners.forEach((l) => l());
}

export function replaceState(next: LocalState) {
  state = migrate(next);
  persist(state);
  listeners.forEach((l) => l());
}

export function resetState() {
  const fresh = initialState();
  state = fresh;
  persist(fresh);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      state = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAppState<T>(selector: (s: LocalState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(load()),
    () => selector(SERVER_SNAPSHOT),
  );
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
