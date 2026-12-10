"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6 text-center">
      <div>
        <p className="font-display text-3xl font-bold">Something slipped off the hanger</p>
        <p className="mt-2 text-ink-500">Please try again.</p>
        <button onClick={reset} className="btn-ember mt-6">Try again</button>
      </div>
    </div>
  );
}
