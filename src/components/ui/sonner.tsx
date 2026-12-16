"use client";

import type { CSSProperties } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Spinner } from "@/components/ui/spinner";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-center"
      offset={{ top: "max(1rem, env(safe-area-inset-top))" }}
      mobileOffset={{ top: "max(0.75rem, env(safe-area-inset-top))" }}
      className="toaster group"
      icons={{
        success: <CheckCircle2 className="size-4 text-sage" />,
        info: <Info className="size-4 text-muted-foreground" />,
        warning: <AlertTriangle className="size-4 text-brand-deep" />,
        error: <XCircle className="size-4 text-destructive" />,
        loading: <Spinner className="size-4 text-brand-deep" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "rounded-2xl border border-border bg-background/95 text-foreground shadow-[0_12px_32px_-8px_rgba(20,20,19,0.14)] backdrop-blur-md",
          title: "text-sm font-medium",
          description: "text-xs text-muted-foreground",
          success: "border-[#D2DFCA]",
          error: "border-destructive/30",
          warning: "border-brand/35",
        },
      }}
      style={
        {
          "--normal-bg": "#FAF9F5",
          "--normal-text": "#141413",
          "--normal-border": "#E6E4DC",
          "--border-radius": "1rem",
        } as CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
