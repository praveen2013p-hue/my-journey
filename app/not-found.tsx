import Link from "next/link";

/** Themed "page not found" (the default one ignored the chosen look). Renders inside the root layout, so it gets the look's colours. */
export default function NotFound() {
  return (
    <main id="main" className="flex min-h-screen flex-1 items-center justify-center bg-bg p-6 text-text">
      <div className="mj-fade-in flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-panel px-6 py-12 text-center">
        <span className="font-serif text-5xl font-semibold text-gold-light">404</span>
        <h1 className="font-serif text-2xl font-semibold">This page isn&apos;t here</h1>
        <p className="text-sm text-muted">The link may be old, or the page was renamed. Everything else is where you left it.</p>
        <Link
          href="/dashboard"
          className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-gold bg-gold px-5 text-sm font-semibold !text-bg hover:bg-gold-hover"
        >
          Go to Dashboard
        </Link>
      </div>
    </main>
  );
}
