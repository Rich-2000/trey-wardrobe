"use client";
import { openSearch } from "./CommandPalette";

export function SearchButton({ className, children }: { className?: string; children: React.ReactNode }) {
  return <button type="button" onClick={openSearch} className={className}>{children}</button>;
}
