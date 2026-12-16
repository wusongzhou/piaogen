"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** Anthropic-style editorial page header: small eyebrow, large serif headline, calm lead paragraph. */
export function PageHeader({
  eyebrow,
  title,
  description,
  className,
  children,
}: PageHeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
      className={cn(
        "flex flex-col gap-4 pb-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:pb-4",
        className
      )}
    >
      <div className="max-w-3xl">
        <p className="text-sm text-muted-foreground">{eyebrow}</p>
        <h2 className="mt-2 font-serif text-[32px] leading-[1.12] font-medium tracking-tight text-foreground sm:mt-3 sm:text-5xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground sm:mt-4 sm:text-base">
            {description}
          </p>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </motion.header>
  );
}
