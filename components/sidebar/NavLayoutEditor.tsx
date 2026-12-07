"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import type { MutualFundProfileRow, NavLayout, NavLayoutSection } from "@/lib/db/schema-types";
import { NAV_ITEM_REGISTRY, type NavItemId } from "@/lib/nav-layout";
import { CloseIcon, GripIcon, PencilIcon, PlusIcon } from "@/components/icons";
import { MutualFundsTreeNav } from "./MutualFundsTreeNav";
import { NavLink } from "./NavLink";
import { ICON_BY_ITEM_ID } from "./nav-icons";

/**
 * Sidebar drag-and-drop customization (direct ask: "full customization
 * freedom where i can place one section into other by dragging
 * dropping"). Items are freely draggable within and across sections;
 * sections themselves are draggable to reorder; a user can add/rename/
 * delete a section. Dashboard and Settings are NOT rendered by this
 * component - they're the two fixed anchors `Sidebar.tsx` keeps outside
 * it, by the user's own choice when this was scoped.
 *
 * Only active when the sidebar is expanded - `collapsed` mode renders a
 * plain flat read-only list (every section's items, in saved order, no
 * drag affordances): there's no room for drag handles at icon-only width,
 * and reorganizing is a "sit down and arrange things" task, not a
 * glanceable one.
 */
export function NavLayoutEditor({
  initialLayout,
  mutualFundProfiles,
  collapsed,
  pathname,
  onNavigate,
}: {
  initialLayout: NavLayout;
  mutualFundProfiles: MutualFundProfileRow[];
  collapsed: boolean;
  pathname: string;
  onNavigate: () => void;
}) {
  const [layout, setLayout] = useState(initialLayout);
  const [syncedInitialLayout, setSyncedInitialLayout] = useState(initialLayout);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<"item" | "section" | null>(null);

  // Same render-time resync pattern as MutualFundsTreeNav's `initialProfiles`
  // elsewhere in this sidebar: a router.refresh() from another part of the
  // app re-fetches a fresh `initialLayout` server-side, but this component
  // isn't remounted by that - without this, a layout change made on
  // another device/tab would never show up here until a hard reload.
  if (initialLayout !== syncedInitialLayout) {
    setSyncedInitialLayout(initialLayout);
    setLayout(initialLayout);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function persist(next: NavLayout) {
    fetch("/api/settings/nav-layout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layout: next }),
    }).catch(() => {
      // Best-effort - the optimistic local state already reflects the
      // change; a failed save just means it won't survive a reload.
    });
  }

  function sectionOf(l: NavLayout, itemId: string): NavLayoutSection | undefined {
    return l.sections.find((s) => s.itemIds.includes(itemId));
  }

  function handleDragStart(event: DragStartEvent) {
    const type = event.active.data.current?.type as "item" | "section" | undefined;
    setActiveId(String(event.active.id));
    setActiveType(type ?? null);
  }

  /** Live cross-section movement, same pattern as dnd-kit's own "multiple containers" example - without this, an item only ever reorders inside the section it started in. */
  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || active.data.current?.type !== "item") return;

    const activeItemId = String(active.id);
    const fromSection = sectionOf(layout, activeItemId);
    if (!fromSection) return;

    const overData = over.data.current as { type?: string; sectionId?: string } | undefined;
    let toSectionId: string | undefined;
    let overItemId: string | null = null;
    if (overData?.type === "item") {
      overItemId = String(over.id);
      toSectionId = sectionOf(layout, overItemId)?.id;
    } else if (overData?.type === "section-empty-zone") {
      toSectionId = overData.sectionId;
    } else {
      return; // hovering a section header while dragging an item - sections only reorder via section drags
    }
    if (!toSectionId || toSectionId === fromSection.id) return;

    setLayout((prev) => {
      const from = prev.sections.find((s) => s.id === fromSection.id);
      const to = prev.sections.find((s) => s.id === toSectionId);
      if (!from || !to) return prev;
      const insertAt = overItemId ? to.itemIds.indexOf(overItemId) : to.itemIds.length;
      return {
        sections: prev.sections.map((s) => {
          if (s.id === from.id) return { ...s, itemIds: s.itemIds.filter((id) => id !== activeItemId) };
          if (s.id === to.id) {
            const itemIds = [...s.itemIds];
            itemIds.splice(insertAt < 0 ? itemIds.length : insertAt, 0, activeItemId);
            return { ...s, itemIds };
          }
          return s;
        }),
      };
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);
    setActiveType(null);
    if (!over) {
      persist(layout);
      return;
    }

    if (active.data.current?.type === "section") {
      if (active.id !== over.id && over.data.current?.type === "section") {
        setLayout((prev) => {
          const oldIndex = prev.sections.findIndex((s) => s.id === active.id);
          const newIndex = prev.sections.findIndex((s) => s.id === over.id);
          if (oldIndex === -1 || newIndex === -1) return prev;
          const next = { sections: arrayMove(prev.sections, oldIndex, newIndex) };
          persist(next);
          return next;
        });
        return;
      }
      persist(layout);
      return;
    }

    if (active.data.current?.type === "item" && over.data.current?.type === "item" && active.id !== over.id) {
      setLayout((prev) => {
        const section = sectionOf(prev, String(active.id));
        if (!section || !section.itemIds.includes(String(over.id))) {
          persist(prev);
          return prev;
        }
        const oldIndex = section.itemIds.indexOf(String(active.id));
        const newIndex = section.itemIds.indexOf(String(over.id));
        const next = {
          sections: prev.sections.map((s) =>
            s.id === section.id ? { ...s, itemIds: arrayMove(s.itemIds, oldIndex, newIndex) } : s,
          ),
        };
        persist(next);
        return next;
      });
      return;
    }

    persist(layout);
  }

  function renderItem(itemId: string) {
    const Icon = ICON_BY_ITEM_ID[itemId as NavItemId];
    if (itemId === "mutual_funds") {
      return <MutualFundsTreeNav profiles={mutualFundProfiles} collapsed={false} />;
    }
    const meta = NAV_ITEM_REGISTRY[itemId as NavItemId];
    return (
      <NavLink item={{ href: meta.href, label: meta.label, Icon }} collapsed={false} pathname={pathname} onNavigate={onNavigate} />
    );
  }

  function addSection() {
    const label = window.prompt("Name this section")?.trim();
    if (!label) return;
    const next: NavLayout = {
      sections: [...layout.sections, { id: crypto.randomUUID(), label, itemIds: [] }],
    };
    setLayout(next);
    persist(next);
  }

  function renameSection(sectionId: string, label: string) {
    const next: NavLayout = {
      sections: layout.sections.map((s) => (s.id === sectionId ? { ...s, label } : s)),
    };
    setLayout(next);
    persist(next);
  }

  function deleteSection(sectionId: string) {
    const next: NavLayout = { sections: layout.sections.filter((s) => s.id !== sectionId) };
    setLayout(next);
    persist(next);
  }

  if (collapsed) {
    return (
      <>
        {layout.sections.map((section) => (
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
    <DndContext
      // A fixed id, not dnd-kit's default auto-incrementing counter -
      // without this, the internal aria-describedby id it generates for
      // accessibility depends on how many DndContexts have mounted so far
      // in this browser tab, which differs between the server's fresh
      // render and the client's (which may have already mounted this
      // sidebar once before, e.g. after a client-side navigation) -
      // a hydration mismatch, found live-testing this feature.
      id="sidebar-nav-dnd"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={layout.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        {layout.sections.map((section) => (
          <SectionBlock
            key={section.id}
            section={section}
            onRename={(label) => renameSection(section.id, label)}
            onDelete={() => deleteSection(section.id)}
            renderItem={renderItem}
          />
        ))}
      </SortableContext>

      <button
        type="button"
        onClick={addSection}
        className="mt-0.5 flex min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-medium text-muted hover:bg-panel-alt hover:text-text"
      >
        <PlusIcon width={13} height={13} />
        New section
      </button>

      <DragOverlay>
        {activeId && activeType === "item" && <div className="opacity-90">{renderItem(activeId)}</div>}
        {activeId && activeType === "section" && (
          <div className="rounded-lg bg-panel px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold-light shadow-lg">
            {layout.sections.find((s) => s.id === activeId)?.label}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function SectionBlock({
  section,
  onRename,
  onDelete,
  renderItem,
}: {
  section: NavLayoutSection;
  onRename: (label: string) => void;
  onDelete: () => void;
  renderItem: (itemId: string) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
    data: { type: "section" },
  });
  const { setNodeRef: setEmptyDropRef, isOver } = useDroppable({
    id: `empty-${section.id}`,
    data: { type: "section-empty-zone", sectionId: section.id },
  });
  const [renaming, setRenaming] = useState(false);
  const [draftLabel, setDraftLabel] = useState(section.label);

  function submitRename() {
    const trimmed = draftLabel.trim();
    setRenaming(false);
    if (trimmed && trimmed !== section.label) onRename(trimmed);
    else setDraftLabel(section.label);
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "opacity-50" : ""}
    >
      <div className="my-1.5">
        <div className="border-t border-border" />
        <div className="group flex items-center gap-1 px-1 py-1.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder "${section.label}" section`}
            className="flex-shrink-0 cursor-grab rounded p-0.5 text-muted/50 hover:bg-panel-alt hover:text-muted active:cursor-grabbing"
          >
            <GripIcon />
          </button>
          {renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitRename();
              }}
              className="flex-1"
            >
              <input
                type="text"
                autoFocus
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                onBlur={submitRename}
                aria-label="Section name"
                className="min-h-[26px] w-full min-w-0 rounded-md border border-border-strong bg-field px-2 text-xs text-text"
              />
            </form>
          ) : (
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wider text-muted" title={section.label}>
              {section.label}
            </span>
          )}
          {!renaming && (
            <button
              type="button"
              onClick={() => {
                setDraftLabel(section.label);
                setRenaming(true);
              }}
              aria-label={`Rename "${section.label}" section`}
              className="flex-shrink-0 rounded p-0.5 text-muted opacity-0 hover:bg-panel-alt hover:text-text group-hover:opacity-100"
            >
              <PencilIcon width={11} height={11} />
            </button>
          )}
          {section.itemIds.length === 0 && (
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete empty "${section.label}" section`}
              className="flex-shrink-0 rounded p-0.5 text-muted opacity-0 hover:bg-neg-wash hover:text-neg group-hover:opacity-100"
            >
              <CloseIcon width={12} height={12} />
            </button>
          )}
        </div>
      </div>

      <SortableContext items={section.itemIds} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-1">
          {section.itemIds.map((itemId) => (
            <SortableItem key={itemId} itemId={itemId}>
              {renderItem(itemId)}
            </SortableItem>
          ))}
        </div>
      </SortableContext>

      {section.itemIds.length === 0 && (
        <div
          ref={setEmptyDropRef}
          className={`mx-3 my-1 rounded-lg border border-dashed px-3 py-2.5 text-center text-xs transition-colors ${
            isOver ? "border-gold-border bg-gold-wash text-gold-light" : "border-border text-muted"
          }`}
        >
          Drag an item here
        </div>
      )}
    </div>
  );
}

function SortableItem({ itemId, children }: { itemId: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: itemId,
    data: { type: "item" },
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group/item flex items-center gap-0.5 ${isDragging ? "opacity-40" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label="Drag to move"
        className="flex-shrink-0 cursor-grab rounded p-1 text-muted/40 opacity-0 hover:bg-panel-alt hover:text-muted group-hover/item:opacity-100 active:cursor-grabbing"
      >
        <GripIcon />
      </button>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
