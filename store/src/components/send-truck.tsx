"use client";
import { useEffect } from "react";
import { sendTruck } from "@/lib/haul";
import type { Truck } from "@shared/trucks";

/** Tells the transition which tow truck to send. Its pictures wait until the page has settled. */
export function SendTruck({ truck }: { truck: Truck }) {
  useEffect(() => {
    const timer = setTimeout(() => sendTruck(truck), 800);
    return () => clearTimeout(timer);
  }, [truck]);
  return null;
}
