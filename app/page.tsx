import { Suspense } from "react";
import { Landing } from "./landing";
import Start from "./start";

export default function Home() {
  return (
    <main className="relative w-full flex-1 overflow-hidden">
      {/* soft background shapes */}
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-sage-wash/70 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-40 h-[28rem] w-[28rem] rounded-full bg-honey-wash/70 blur-3xl" />

      <header className="relative mx-auto mb-10 flex max-w-6xl items-center justify-between px-5 pt-8 sm:mb-14 sm:pt-10">
        <p className="font-hand text-3xl font-semibold text-sage-deep">LocalScout</p>
        <p className="hidden text-sm text-ink-soft sm:block">Delhi NCR · Pune · Bengaluru</p>
      </header>

      {/* The landing page is static HTML; later steps are read from the URL in the browser. Each brings its own width. */}
      <Suspense fallback={<Landing cities={null} />}>
        <Start />
      </Suspense>
    </main>
  );
}
