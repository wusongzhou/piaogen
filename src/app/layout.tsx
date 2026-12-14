import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import { MotionProvider } from "@/components/motion-primitives";
import { RouteCurtainHost } from "@/components/login-curtains";
import { PwaManager } from "@/components/pwa-manager";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  applicationName: "票根",
  title: "票根",
  description: "个人信用卡账单统计与分析",
  appleWebApp: {
    capable: true,
    title: "票根",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FAF9F5",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} ${sourceSerif.variable} antialiased`}
    >
      <body className="min-h-screen bg-background text-foreground overflow-x-clip">
        <MotionProvider>
          <TooltipProvider delayDuration={300}>
            {children}
            <PwaManager />
            <Toaster />
            <RouteCurtainHost />
          </TooltipProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
