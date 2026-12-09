import { Shield } from "lucide-react";
import { cn } from "@/lib/utils";

const BEIAN_URL =
  "https://beian.miit.gov.cn/?spm=a2c4g.11186623.2.7.15693367x2KDIR#/Integrated/index";

interface BeianLinksProps {
  className?: string;
}

/** Footer ICP and public-security filing links. */
export function BeianLinks({ className }: BeianLinksProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground",
        className
      )}
    >
      <a
        href={BEIAN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="transition-colors hover:text-foreground"
      >
        滇ICP备2025051241号
      </a>
      <span aria-hidden="true" className="hidden text-border sm:inline">
        ·
      </span>
      <a
        href={BEIAN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
      >
        <Shield className="size-3 shrink-0" />
        <span>滇公网安备53011102001496号</span>
      </a>
    </div>
  );
}
