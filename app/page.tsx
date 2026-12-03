import { Suspense } from "react";
import Start, { ChooseBusiness } from "./start";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-5 py-8 sm:py-14">
      <p className="mb-8 font-hand text-2xl font-semibold text-sage-deep">LocalScout</p>
      {/* The first question is static HTML; later steps are read from the URL in the browser. */}
      <Suspense fallback={<ChooseBusiness />}>
        <Start />
      </Suspense>
    </main>
  );
}
