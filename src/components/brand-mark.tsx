import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
}

/**
 * Minimalist geometric ticket-stub / ledger emblem inspired by Anthropic's editorial mark.
 */
export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-8 shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#141413" />
      <rect x="8.5" y="9" width="15" height="2.2" rx="1.1" fill="#FAF9F5" />
      <rect x="8.5" y="14.9" width="10.5" height="2.2" rx="1.1" fill="#FAF9F5" />
      <rect x="8.5" y="20.8" width="15" height="2.2" rx="1.1" fill="#FAF9F5" opacity="0.65" />
      <circle cx="22.3" cy="16" r="2.1" fill="#D97757" />
    </svg>
  );
}
