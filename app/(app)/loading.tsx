/**
 * Shown the instant a page is tapped, while its data loads (installed-app
 * feel: the screen answers immediately instead of freezing on the old page).
 * Only paints after a short delay so quick pages never flash it.
 */
export default function Loading() {
  return (
    <div className="mj-loading mx-auto w-full max-w-5xl space-y-4 px-4 py-6" role="status" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-panel-alt" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-panel-alt" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-panel-alt" />
    </div>
  );
}
