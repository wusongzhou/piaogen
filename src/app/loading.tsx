import { BrandMark } from "@/components/brand-mark";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header placeholder matching DashboardShell */}
      <header className="sticky top-0 z-30 bg-background/85 pt-safe backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
          <div className="flex shrink-0 items-center gap-2">
            <BrandMark className="size-6 sm:size-7" />
            <span className="font-serif text-[19px] font-medium tracking-tight text-foreground sm:text-[22px]">
              票根
            </span>
          </div>

          <div className="hidden items-center gap-6 sm:flex">
            <Skeleton className="h-4 w-9" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-9" />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Skeleton className="h-9 w-16 rounded-full sm:w-20" />
            <Skeleton className="hidden h-9 w-24 rounded-full sm:block" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 pt-4 pb-24 sm:space-y-20 sm:px-6 sm:pt-14 sm:pb-24">
        {/* Mobile Hero Skeleton */}
        <div className="space-y-3 sm:hidden">
          <div className="space-y-3 rounded-2xl border border-border/80 bg-card p-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-3.5 w-36" />
          </div>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-14 rounded-full" />
            ))}
          </div>
        </div>

        {/* Desktop Hero skeleton */}
        <div className="hidden flex-col gap-6 pb-4 sm:flex sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-3xl space-y-4">
            <Skeleton className="h-4 w-16" />
            <div className="space-y-3">
              <Skeleton className="h-10 w-64 sm:h-12 sm:w-80" />
              <Skeleton className="h-10 w-48 sm:h-12 sm:w-64" />
            </div>
            <Skeleton className="h-4 w-72 sm:w-96" />
          </div>
          <Skeleton className="h-9 w-full rounded-full sm:w-[148px]" />
        </div>

        {/* 4 borderless stat columns */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="space-y-3 lg:border-l lg:border-border lg:pl-8 lg:first:border-l-0 lg:first:pl-0"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-9 w-32 sm:h-10 sm:w-40" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))}
        </div>

        {/* Hairline-separated 12-col chart & donut skeleton */}
        <div className="grid gap-x-16 gap-y-14 lg:grid-cols-12">
          <section className="border-t border-border pt-8 lg:col-span-7">
            <div className="mb-7 space-y-2">
              <Skeleton className="h-7 w-32" />
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="h-[240px] w-full rounded-xl sm:h-[300px]" />
          </section>

          <section className="border-t border-border pt-8 lg:col-span-5">
            <div className="mb-7 space-y-2">
              <Skeleton className="h-7 w-32" />
              <Skeleton className="h-4 w-44" />
            </div>
            <div className="flex h-[200px] items-center justify-center">
              <Skeleton className="size-44 rounded-full" />
            </div>
            <div className="mt-6 space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-10" />
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Mobile Bottom Tab Bar Skeleton */}
      <nav
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 pb-safe sm:hidden"
      >
        <div className="grid grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-1.5"
            >
              <Skeleton className="h-6 w-10 rounded-full" />
              <Skeleton className="h-2.5 w-7" />
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}
