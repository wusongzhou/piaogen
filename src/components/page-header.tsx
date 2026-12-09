"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { EASE_EDITORIAL } from "@/components/motion-primitives";

interface PageHeaderProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}

/** Anthropic-style editorial page header: small eyebrow, large serif headline, calm lead paragraph. */
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: PageHeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
      className="flex flex-col gap-6 pb-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="max-w-3xl">
        <p className="text-sm text-muted-foreground">{eyebrow}</p>
        <h2 className="mt-3 font-serif text-[34px] leading-[1.12] font-medium tracking-tight text-foreground sm:text-5xl">
          {title}
        </h2>
        {description && (
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </motion.header>
  );
}
