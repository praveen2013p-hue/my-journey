/** The "nothing to show yet" box - identical markup was copy-pasted across 10+ files, only the message differed. */
export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="mj-fade-in flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-border bg-panel/60 px-6 py-10 text-center text-sm text-muted">
      <span className="text-xl opacity-60" aria-hidden="true">
        ✦
      </span>
      {children}
    </div>
  );
}
