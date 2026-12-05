import { Suspense } from "react";
import Start, { ChooseBusiness, Preview, PreviewCard } from "./start";

export default function Home() {
  return (
    <main className="relative w-full flex-1 overflow-hidden">
      {/* soft background shapes */}
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-sage-wash/70 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-40 h-[28rem] w-[28rem] rounded-full bg-honey-wash/70 blur-3xl" />

      <div className="relative mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <header className="mb-10 flex items-center justify-between sm:mb-14">
          <p className="font-hand text-3xl font-semibold text-sage-deep">LocalScout</p>
          <p className="hidden text-sm text-ink-soft sm:block">Delhi NCR · Pune · Bengaluru</p>
        </header>

        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16">
          <div className="min-w-0">
            {/* The first question is static HTML; later steps are read from the URL in the browser. */}
            <Suspense fallback={<ChooseBusiness />}>
              <Start />
            </Suspense>
          </div>
          <div className="hidden lg:sticky lg:top-10 lg:block">
            <Suspense fallback={<PreviewCard business={null} />}>
              <Preview />
            </Suspense>
          </div>
        </div>
      </div>
    </main>
  );
}
