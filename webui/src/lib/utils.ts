import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes, letting later (caller) classes win. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
