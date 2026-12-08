/** Small affordance above a wide table that scrolls horizontally on narrow screens, so the cut-off edge reads as "swipe" rather than "broken". */
export function ScrollHint() {
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted sm:hidden">
      <span aria-hidden="true">↔</span> Swipe to see more columns
    </div>
  );
}
