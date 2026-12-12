"use client";

import { useEffect, useState } from "react";
import type { NavLayout } from "@/lib/db/schema-types";
import { NAV_ITEM_REGISTRY, type NavItemId } from "@/lib/nav-layout";
import { CloseIcon, GripIcon, PencilIcon, PlusIcon } from "@/components/icons";
import { NavLink } from "./NavLink";
import { ICON_BY_ITEM_ID } from "./nav-icons";

type Props = {
  initialLayout: NavLayout;
  collapsed: boolean;
  pathname: string;
  onNavigate: () => void;
};

type EditorComponent = (props: Props) => React.ReactNode;

/**
 * Speed (Dec 2026): the sidebar's drag-and-drop editor (and the dnd-kit
 * library it needs) used to be part of the JavaScript every page waited
 * for before it could respond. Now the page first shows
 * `StaticNavSections` - the very same links and markup, minus the drag
 * wiring - and the editor's code downloads on its own right after the page
 * is up, then takes over in place. Nothing looks different; dragging works
 * as soon as that small download lands (well under a second).
 */
export function NavSections(props: Props) {
  const [Editor, setEditor] = useState<{ C: EditorComponent } | null>(null);
  useEffect(() => {
    let alive = true;
    import("./NavLayoutEditor").then((m) => {
      if (alive) setEditor({ C: m.NavLayoutEditor });
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!Editor) return <StaticNavSections {...props} />;
  return <Editor.C {...props} />;
}

/** Same markup as NavLayoutEditor's sections at rest (see SectionBlock / SortableItem there). */
export function StaticNavSections({ initialLayout, collapsed, pathname, onNavigate }: Props) {
  function renderItem(itemId: string) {
    const Icon = ICON_BY_ITEM_ID[itemId as NavItemId];
    const meta = NAV_ITEM_REGISTRY[itemId as NavItemId];
    return (
      <NavLink item={{ href: meta.href, label: meta.label, labelKey: itemId, Icon }} collapsed={false} pathname={pathname} onNavigate={onNavigate} />
    );
  }

  if (collapsed) {
    return (
      <>
        {initialLayout.sections.map((section) => (
          <div key={section.id}>
            <div className="my-1 border-t border-border" />
            {section.itemIds.map((itemId) => (
              <div key={itemId}>{renderItem(itemId)}</div>
            ))}
          </div>
        ))}
      </>
    );
  }

  return (
    <>
      {initialLayout.sections.map((section) => (
        <div key={section.id}>
          <div className="mt-3 mb-0.5">
            <div className="group flex items-center gap-1 px-1 py-1">
              <button
                type="button"
                aria-label={`Drag to reorder "${section.label}" section`}
                className="flex-shrink-0 cursor-grab rounded p-0.5 text-muted/50 opacity-0 transition-opacity hover:bg-panel-alt hover:text-muted focus-visible:opacity-100 group-hover:opacity-100 active:cursor-grabbing"
              >
                <GripIcon />
              </button>
              <span className="mj-nav-section min-w-0 flex-1 truncate text-[10px] font-semibold uppercase tracking-[0.22em] text-muted" title={section.label}>
                {section.label}
              </span>
              <button
                type="button"
                aria-label={`Rename "${section.label}" section`}
                className="flex-shrink-0 rounded p-0.5 text-muted opacity-0 hover:bg-panel-alt hover:text-text group-hover:opacity-100"
              >
                <PencilIcon width={11} height={11} />
              </button>
              {section.itemIds.length === 0 && (
                <button
                  type="button"
                  aria-label={`Delete empty "${section.label}" section`}
                  className="flex-shrink-0 rounded p-0.5 text-muted opacity-0 hover:bg-neg-wash hover:text-neg group-hover:opacity-100"
                >
                  <CloseIcon width={12} height={12} />
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            {section.itemIds.map((itemId) => (
              <div key={itemId} className="group/item flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Drag to move"
                  className="flex-shrink-0 cursor-grab rounded p-1 text-muted/40 opacity-0 hover:bg-panel-alt hover:text-muted group-hover/item:opacity-100 active:cursor-grabbing"
                >
                  <GripIcon />
                </button>
                <div className="min-w-0 flex-1">{renderItem(itemId)}</div>
              </div>
            ))}
          </div>
          {section.itemIds.length === 0 && (
            <div className="mx-3 my-1 rounded-lg border border-dashed border-border px-3 py-2.5 text-center text-xs text-muted">
              Drag an item here
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        className="mt-0.5 flex min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-medium text-muted hover:bg-panel-alt hover:text-text"
      >
        <PlusIcon width={13} height={13} />
        New section
      </button>
    </>
  );
}
