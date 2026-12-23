"use client";
import { useSyncExternalStore } from "react";

/** The PIN code a shopper last typed, kept on their own device so they type it once. */
const KEY = "pin";
export const isPin = (value: string) => /^[1-9]\d{5}$/.test(value);
const listeners = new Set<() => void>();
let latest = "";

function read() {
  try { return localStorage.getItem(KEY) ?? latest; } catch { return latest; }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const usePin = () => useSyncExternalStore(subscribe, read, () => "");
export function savePin(pin: string) {
  latest = pin;
  try { localStorage.setItem(KEY, pin); } catch {}
  listeners.forEach((listener) => listener());
}
