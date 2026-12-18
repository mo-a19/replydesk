"use client";

import { button } from "@/components/ui";

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-xl font-semibold">This page didn&apos;t load</h1>
      <p className="mt-2 text-muted">Please try again. If it keeps happening, sign in again.</p>
      <button onClick={reset} className={`${button} mt-5`}>Try again</button>
    </div>
  );
}
