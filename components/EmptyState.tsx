/**
 * The "nothing to show yet" box, shared by every page. Children stay the
 * message; `title` adds a bolder first line and `action` a button or link
 * underneath, so empty pages invite the next step instead of ending flat.
 */
export function EmptyState({
  children,
  title,
  action,
}: {
  children: React.ReactNode;
  title?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mj-fade-in flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-border bg-panel/60 px-6 py-10 text-center text-sm text-muted">
      <span
        className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-gold-wash text-lg text-gold"
        aria-hidden="true"
      >
        ✦
      </span>
      {title && <p className="text-base font-medium text-foreground">{title}</p>}
      {children}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
