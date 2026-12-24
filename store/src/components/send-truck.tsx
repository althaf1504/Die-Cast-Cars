"use client";
import { useEffect } from "react";
import { sendTruck } from "@/lib/haul";
import type { Truck } from "@shared/trucks";

/** Tells the transition which tow truck to send, and what its banner says. Its pictures wait until the page has settled. */
export function SendTruck({ truck, sign }: { truck: Truck; sign: string[] | null }) {
  const words = sign?.join("\n");
  useEffect(() => {
    const timer = setTimeout(() => sendTruck(truck, words?.split("\n")), 800);
    return () => clearTimeout(timer);
  }, [truck, words]);
  return null;
}
