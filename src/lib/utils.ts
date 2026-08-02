import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

// Merges conditional class names via clsx, then resolves conflicting
// Tailwind utility classes via twMerge (later classes win).
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
