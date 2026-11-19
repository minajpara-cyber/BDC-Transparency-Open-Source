import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { fmtDay } from "@/lib/pnavFormat";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number, decimals = 2): string {
  if (value >= 1_000_000_000) {
    return `$${(value / 1_000_000_000).toFixed(decimals)}B`;
  }
  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(decimals)}M`;
  }
  return `$${value.toFixed(decimals)}`;
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

/** "2026-06-30" -> "Jun 30, 2026", read from the string itself: new Date()
 *  would show Jun 29 in a US time zone (see lib/dates.ts). */
export function formatDate(dateStr: string): string {
  return fmtDay(dateStr.slice(0, 10));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
