"use client";

import type { ReactNode } from "react";
import { Reveal } from "@/components/motion-primitives";
import { cn } from "@/lib/utils";

interface EditorialSectionProps {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  responsiveHeader?: boolean;
  children: ReactNode;
}

/** Borderless editorial section: hairline on top, serif heading, calm description. */
export function EditorialSection({
  id,
  title,
  description,
  action,
  className,
  responsiveHeader = false,
  children,
}: EditorialSectionProps) {
  return (
    <Reveal className={className}>
      <section
        id={id}
        className={cn(
          "border-t border-border pt-5 sm:pt-8",
          id && "scroll-mt-16 sm:scroll-mt-20 sm:pt-10"
        )}
      >
        <div
          className={cn(
            "mb-3.5 sm:mb-7",
            responsiveHeader
              ? "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
              : "flex items-end justify-between gap-4"
          )}
        >
          <div>
            <h3 className="font-serif text-lg font-medium tracking-tight text-foreground sm:text-2xl">
              {title}
            </h3>
            {description && (
              <p className="mt-1 text-xs text-muted-foreground sm:mt-1.5 sm:text-sm">
                {description}
              </p>
            )}
          </div>
          {action}
        </div>
        {children}
      </section>
    </Reveal>
  );
}
