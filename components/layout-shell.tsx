"use client";

import { usePathname } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ScrollProgressClient } from "@/components/scroll-progress-client";

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isBare = pathname?.startsWith("/admin") || pathname?.startsWith("/q/");

  if (isBare) {
    return <>{children}</>;
  }

  return (
    <>
      <ScrollProgressClient />
      <Navbar />
      <main className="relative">{children}</main>
      <Footer />
    </>
  );
}
