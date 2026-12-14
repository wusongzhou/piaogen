"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function OfflinePage() {
  useEffect(() => {
    const handleOnline = () => {
      window.location.reload();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-sm shadow-sm">
        <CardContent className="py-4 text-center sm:py-2">
          <div className="mx-auto mb-5 flex justify-center">
            <BrandMark className="size-12" />
          </div>
          <h1 className="font-serif text-2xl font-medium tracking-tight text-foreground">
            当前处于离线状态
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            恢复网络连接后自动继续
          </p>
          <Button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 h-10 rounded-full px-6"
          >
            <RefreshCw className="size-4" />
            重新加载
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
