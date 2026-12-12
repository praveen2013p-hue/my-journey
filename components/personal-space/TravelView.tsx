"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import {
  daysUntil,
  destinationGradient,
  parseItinerary,
  travelStats,
  tripNights,
  tripPhase,
  type TripPhase,
} from "@/lib/personal-space/travel";
import {
  parseLinks,
  serializeLinks,
  type SavedLink,
} from "@/lib/personal-space/links";
import { compressImageToDataUrl } from "./LifeCategoryView";
import { SavedLinksEditor } from "./SavedLinks";
import { TripPlanTimeline, TripPlanner } from "./TripPlanner";
import {
  BucketFolders,
  FolderSelect,
  moveToFolder,
  type EntryKind,
} from "./BucketFolders";
import {
  allFolderPaths,
  canonicalPath,
  leafName,
  folderOf,
  inFolder,
  isWithin,
  pathParts,
  readSavedFolders,
  writeSavedFolders,
  UNSORTED,
} from "@/lib/personal-space/bucket-folders";
import {
  emptyPlan,
  joinTripNote,
  planBudget,
  splitTripNote,
  type TripPlan,
} from "@/lib/personal-space/trip-plan";
import { undoableDelete } from "@/lib/toast";

/*
 * Travel = trips stored as life_entries rows in the 'travel' category:
 * title = trip name, location = destination, start/end = dates, cost =
 * budget/spend (₹), photo_url = cover, note = itinerary ("Day 1: ..."
 * lines become a day-by-day timeline), done = visited, link = saved
 * links (one "Title | url" per line, see lib/personal-space/links.ts).
 * A bucket-list place is simply a trip with no dates yet. Places and
 * trips can sit in nested folders (India > Kerala, Trek > Himalaya); the
 * folder path is category_tag, see bucket-folders.ts.
 */

type Section = "upcoming" | "bucket" | "past";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmt(iso: string, withYear = true): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

function dateRange(e: LifeEntryRow): string | null {
  if (e.start_date && e.end_date)
    return `${fmt(e.start_date, false)} – ${fmt(e.end_date)}`;
  if (e.start_date) return fmt(e.start_date);
  if (e.end_date) return fmt(e.end_date);
  return null;
}

function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function Media({ trip, className }: { trip: LifeEntryRow; className: string }) {
  if (trip.photo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={trip.photo_url}
        alt=""
        className={`${className} object-cover`}
      />
    );
  }
  return (
    <div
      className={`${className} relative overflow-hidden`}
      style={{ background: destinationGradient(trip.location ?? trip.title) }}
    >
      <span
        aria-hidden="true"
        className="absolute -bottom-6 -right-2 font-serif text-[120px] leading-none text-white/15"
      >
        {(trip.location ?? trip.title).charAt(0).toUpperCase()}
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 200 60"
        className="absolute bottom-0 left-0 w-full text-black/15"
        preserveAspectRatio="none"
      >
        <path
          d="M0 60 L0 38 L30 22 L55 40 L85 12 L120 42 L150 26 L200 44 L200 60 Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

function Badge({
  phase,
  trip,
  today,
}: {
  phase: TripPhase;
  trip: LifeEntryRow;
  today: string;
}) {
  let text: string;
  let cls = "bg-white/90 text-[#1a1a1a]";
  if (phase === "ongoing") {
    text = "● On this trip now";
    cls = "bg-[#3dbe7a] text-white";
  } else if (phase === "upcoming") {
    const d = daysUntil(trip.start_date, today);
    text =
      d === null
        ? "Planned"
        : d === 0
          ? "Departs today"
          : d === 1
            ? "Departs tomorrow"
            : `In ${d} days`;
    cls = "bg-[#e3c173] text-[#2a1d05]";
  } else if (phase === "past") {
    text = "✓ Visited";
  } else {
    text = "✦ Dream destination";
  }
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shadow ${cls}`}
    >
      {text}
    </span>
  );
}

function TripCard({
  trip,
  today,
  onOpen,
  folderLabel,
}: {
  trip: LifeEntryRow;
  today: string;
  onOpen: () => void;
  /** Sub-folder path shown on the card when it sits deeper than the open folder. */
  folderLabel?: string | null;
}) {
  const phase = tripPhase(trip, today);
  const nights = tripNights(trip.start_date, trip.end_date);
  const range = dateRange(trip);
  const split = splitTripNote(trip.note);
  const days = split.plan
    ? split.plan.days.length
    : parseItinerary(split.notes).days.length;
  const links = parseLinks(trip.link).length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="ps-trip-card group flex flex-col overflow-hidden rounded-2xl border border-border bg-panel text-left"
    >
      <div className="relative h-44 overflow-hidden">
        <Media trip={trip} className="ps-trip-media h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/10" />
        <div className="absolute left-3 top-3">
          <Badge phase={phase} trip={trip} today={today} />
        </div>
        {nights != null && (
          <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            {nights + 1}D / {nights}N
          </span>
        )}
        <div className="absolute inset-x-3 bottom-3 text-white">
          <p className="text-xs font-medium text-white/85">
            📍 {trip.location ?? "Somewhere new"}
          </p>
          <h3 className="font-serif text-2xl font-semibold leading-tight">
            {trip.title}
          </h3>
        </div>
      </div>
      <div className="flex flex-1 items-end justify-between gap-3 px-4 py-3">
        <div className="text-xs text-muted">
          {folderLabel && (
            <p className="mb-0.5 truncate font-medium text-gold-light">
              📁 {folderLabel}
            </p>
          )}
          <p>{range ?? "Dates open"}</p>
          {days > 0 && <p className="mt-0.5">🗓 {days}-day itinerary</p>}
          {links > 0 && (
            <p className="mt-0.5">
              🔗 {links} saved link{links === 1 ? "" : "s"}
            </p>
          )}
        </div>
        {trip.cost != null && (
          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wider text-muted">
              {phase === "past" ? "Spent" : "Budget"}
            </p>
            <p className="text-lg font-bold text-text">{rupees(trip.cost)}</p>
          </div>
        )}
      </div>
    </button>
  );
}

/** Splits a saved note into notes + plan; an older "Day 1: ..." text itinerary becomes planner days. */
function initialPlan(note: string | null): { notes: string; plan: TripPlan } {
  const { notes, plan } = splitTripNote(note);
  if (plan) return { notes, plan };
  const legacy = parseItinerary(notes);
  if (!legacy.days.length) return { notes, plan: emptyPlan() };
  return {
    notes: legacy.intro.join("\n"),
    plan: {
      v: 1,
      travellers: 1,
      detail: "simple",
      days: legacy.days.map((d, i) => ({
        id: `legacy-${i}`,
        title: d.label.replace(/^Day \d+ · ?/, ""),
        stay: null,
        items: d.items.map((t, j) => ({
          id: `legacy-${i}-${j}`,
          kind: "activity" as const,
          time: "",
          title: t,
          cost: 0,
        })),
      })),
    },
  };
}

interface FormValues {
  title: string;
  location: string;
  start_date: string;
  end_date: string;
  cost: string;
  photo_url: string;
  note: string;
}

function TripForm({
  trip,
  bucket,
  folders,
  defaultFolder,
  onClose,
}: {
  trip: LifeEntryRow | null;
  bucket: boolean;
  folders: string[];
  defaultFolder: string | null;
  onClose: () => void;
}) {
  // Folders apply to planned trips too, so a trip planned inside
  // India › Kerala stays filed there.
  const [folder, setFolderValue] = useState<string | null>(
    trip ? folderOf(trip) : defaultFolder,
  );
  const router = useRouter();
  const [initial] = useState(() => initialPlan(trip?.note ?? null));
  const [v, setV] = useState<FormValues>({
    title: trip?.title ?? "",
    location: trip?.location ?? "",
    start_date: trip?.start_date ?? "",
    end_date: trip?.end_date ?? "",
    cost: trip?.cost != null ? String(trip.cost) : "",
    photo_url: trip?.photo_url ?? "",
    note: initial.notes,
  });
  const [plan, setPlan] = useState<TripPlan>(initial.plan);
  const autoTotal = planBudget(plan).total;
  const [links, setLinks] = useState<SavedLink[]>(() => parseLinks(trip?.link));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set =
    (k: keyof FormValues) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setV({ ...v, [k]: e.target.value });

  async function photo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 1600, 0.78);
      setV((cur) => ({ ...cur, photo_url: url }));
    } catch {
      setError("Couldn't use that photo.");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v.title.trim()) {
      setError("Name the trip.");
      return;
    }
    if (v.start_date && v.end_date && v.end_date < v.start_date) {
      setError("The return date is before the start date.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      title: v.title.trim(),
      location: v.location.trim() || null,
      start_date: v.start_date || null,
      end_date: v.end_date || null,
      cost: autoTotal > 0 ? autoTotal : v.cost ? Number(v.cost) : null,
      photo_url: v.photo_url || null,
      note: joinTripNote(v.note, plan),
      link: serializeLinks(links),
      category_tag: folder,
    };
    try {
      const res = trip
        ? await fetch(`/api/life-entries/${trip.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/life-entries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ category: "travel", ...payload }),
          });
      if (!res.ok) throw new Error("Couldn't save the trip.");
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const field =
    "mt-1 block min-h-[42px] w-full rounded-xl border border-border-strong bg-field px-3 text-sm text-text";
  return (
    <form
      onSubmit={save}
      className="mj-fade-in flex flex-col gap-4 rounded-2xl border border-border bg-panel p-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-2xl font-semibold">
          {trip
            ? bucket
              ? "Edit bucket-list place"
              : "Edit trip"
            : bucket
              ? "Add to bucket list"
              : "Plan a trip"}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-muted hover:text-text"
        >
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-muted lg:col-span-2">
          Trip name
          <input
            value={v.title}
            onChange={set("title")}
            placeholder={
              bucket
                ? "e.g. See the northern lights"
                : "e.g. Kerala backwaters with family"
            }
            autoFocus
            className={field}
          />
        </label>
        <label className="text-xs font-medium text-muted lg:col-span-2">
          Destination
          <input
            value={v.location}
            onChange={set("location")}
            placeholder="City, Country"
            className={field}
          />
        </label>
        {!bucket && (
          <>
            <label className="text-xs font-medium text-muted">
              Departure
              <input
                type="date"
                value={v.start_date}
                onChange={set("start_date")}
                className={field}
              />
            </label>
            <label className="text-xs font-medium text-muted">
              Return
              <input
                type="date"
                value={v.end_date}
                onChange={set("end_date")}
                className={field}
              />
            </label>
          </>
        )}
        <label className="text-xs font-medium text-muted">
          {bucket
            ? "Rough budget (₹)"
            : autoTotal > 0
              ? "Budget (auto from plan)"
              : "Budget / spent (₹)"}
          {autoTotal > 0 ? (
            <span
              className={`${field} flex items-center font-semibold text-gold-light`}
            >
              {rupees(autoTotal)}
            </span>
          ) : (
            <input
              type="number"
              min="0"
              step="1"
              value={v.cost}
              onChange={set("cost")}
              placeholder="0"
              className={field}
            />
          )}
        </label>
        <label className="text-xs font-medium text-muted">
          Folder
          <FolderSelect
            value={folder}
            paths={folders}
            onChange={setFolderValue}
            className={field}
          />
        </label>
        <label className="text-xs font-medium text-muted">
          Cover photo
          <span
            className={`${field} flex cursor-pointer items-center gap-2 text-muted hover:text-text`}
          >
            🖼 {v.photo_url ? "Change photo" : "Upload"}
            <input
              type="file"
              accept="image/*"
              onChange={photo}
              className="hidden"
            />
          </span>
        </label>
      </div>
      {!bucket && (
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h4 className="font-serif text-xl font-semibold">
              Day-by-day plan
            </h4>
            <span className="text-xs text-muted">
              Transport, timings, stays, links. The budget totals itself.
            </span>
          </div>
          <TripPlanner
            plan={plan}
            onChange={setPlan}
            start={v.start_date || null}
            end={v.end_date || null}
          />
        </div>
      )}
      <label className="text-xs font-medium text-muted">
        {bucket
          ? "Why I want to go, ideas"
          : "Notes (packing list, visas, reminders)"}
        <textarea
          value={v.note}
          onChange={set("note")}
          rows={bucket ? 5 : 3}
          placeholder={
            bucket
              ? "Best time to go: Sep-Mar\nWant to see the aurora and stay in a glass igloo"
              : "Carry passports, book airport cab a day before…"
          }
          className="mt-1 block w-full rounded-xl border border-border-strong bg-field px-3 py-2 text-sm leading-relaxed text-text"
        />
      </label>
      <div className="text-xs font-medium text-muted">
        <p className="mb-1">Useful links (hotels, blogs, videos, bookings)</p>
        <SavedLinksEditor links={links} onChange={setLinks} compact />
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[42px] rounded-full border border-gold bg-gold px-6 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {saving
            ? "Saving…"
            : trip
              ? "Save"
              : bucket
                ? "Add to bucket list"
                : "Add trip"}
        </button>
        {error && <span className="text-sm text-neg">{error}</span>}
      </div>
    </form>
  );
}

function TripDetail({
  trip,
  today,
  onClose,
  onEdit,
  onPlan,
  folders,
}: {
  trip: LifeEntryRow;
  today: string;
  onClose: () => void;
  onEdit: () => void;
  onPlan: () => void;
  folders: string[];
}) {
  const router = useRouter();
  const [movingTo, setMovingTo] = useState<string | null | undefined>(
    undefined,
  );
  async function move(folder: string | null) {
    setMovingTo(folder);
    try {
      await moveToFolder(trip.id, folder);
      router.refresh();
    } finally {
      setMovingTo(undefined);
    }
  }
  const [links, setLinks] = useState<SavedLink[]>(() => parseLinks(trip.link));
  const [savingLinks, setSavingLinks] = useState(false);

  async function saveLinks(next: SavedLink[]) {
    const before = links;
    setLinks(next);
    setSavingLinks(true);
    try {
      const res = await fetch(`/api/life-entries/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ link: serializeLinks(next) }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setLinks(before);
    } finally {
      setSavingLinks(false);
    }
  }
  const phase = tripPhase(trip, today);
  const nights = tripNights(trip.start_date, trip.end_date);
  const split = splitTripNote(trip.note);
  const structured = split.plan && split.plan.days.length ? split.plan : null;
  const plan = parseItinerary(split.notes);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function toggleVisited() {
    await fetch(`/api/life-entries/${trip.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: !trip.done }),
    });
    router.refresh();
  }
  async function remove() {
    if (!(await undoableDelete(`Deleting "${trip.title}"`))) return;
    await fetch(`/api/life-entries/${trip.id}`, { method: "DELETE" });
    router.refresh();
    onClose();
  }

  const facts: Array<[string, string]> = [
    ["When", dateRange(trip) ?? "Dates open"],
    [
      "Duration",
      nights != null ? `${nights + 1} days · ${nights} nights` : "—",
    ],
    [
      phase === "past" ? "Spent" : "Budget",
      trip.cost != null ? rupees(trip.cost) : "—",
    ],
    [
      "Per day",
      trip.cost != null && nights != null
        ? rupees(trip.cost / (nights + 1))
        : "—",
    ],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={trip.title}
        onClick={(e) => e.stopPropagation()}
        className="mj-fade-in h-full w-full max-w-xl overflow-y-auto bg-bg shadow-2xl"
      >
        <div className="relative h-64">
          <Media trip={trip} className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/20" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 h-9 w-9 rounded-full bg-black/55 text-white hover:bg-black/75"
          >
            ✕
          </button>
          <div className="absolute left-5 top-4">
            <Badge phase={phase} trip={trip} today={today} />
          </div>
          <div className="absolute inset-x-5 bottom-4 text-white">
            <p className="text-sm text-white/85">
              📍 {trip.location ?? "Somewhere new"}
            </p>
            <h2 className="font-serif text-4xl font-semibold leading-tight">
              {trip.title}
            </h2>
          </div>
        </div>

        <div className="flex flex-col gap-6 p-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {facts.map(([k, val]) => (
              <div
                key={k}
                className="rounded-xl border border-border bg-panel px-3 py-2.5"
              >
                <p className="text-[11px] uppercase tracking-wider text-muted">
                  {k}
                </p>
                <p className="mt-0.5 text-sm font-semibold">{val}</p>
              </div>
            ))}
          </div>

          {plan.intro.length > 0 && (
            <div className="font-serif text-lg leading-relaxed text-text">
              {plan.intro.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}

          {structured && (
            <section>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                Day-by-day plan
              </h3>
              <TripPlanTimeline plan={structured} start={trip.start_date} />
            </section>
          )}

          {!structured && plan.days.length > 0 && (
            <section>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                Itinerary
              </h3>
              <ol className="relative ml-3 border-l-2 border-dashed border-gold-border">
                {plan.days.map((d, i) => (
                  <li key={i} className="relative mb-5 pl-6 last:mb-0">
                    <span className="absolute -left-[11px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-bg">
                      {i + 1}
                    </span>
                    <p className="font-semibold">{d.label}</p>
                    {d.items.length > 0 && (
                      <ul className="mt-1.5 flex flex-col gap-1">
                        {d.items.map((item, j) => (
                          <li
                            key={j}
                            className="rounded-lg bg-panel px-3 py-1.5 text-sm text-muted"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="flex flex-wrap items-center gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
              Folder
            </h3>
            <FolderSelect
              value={movingTo !== undefined ? movingTo : folderOf(trip)}
              paths={folders}
              onChange={move}
              className="min-h-[38px] min-w-0 max-w-full rounded-xl border border-border-strong bg-field px-3 text-sm"
            />
            {movingTo !== undefined && (
              <span className="text-xs text-muted">Moving…</span>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
              Saved links
            </h3>
            <SavedLinksEditor
              links={links}
              onChange={saveLinks}
              busy={savingLinks}
            />
          </section>

          {!structured &&
            plan.days.length === 0 &&
            plan.intro.length === 0 &&
            phase !== "bucket" && (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                No plan yet. Edit the trip to plan it day by day: transport,
                timings, stays and costs.
              </p>
            )}

          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {phase === "bucket" && (
              <button
                type="button"
                onClick={onPlan}
                className="rounded-full border border-gold bg-gold px-4 py-2 text-sm font-semibold text-bg hover:bg-gold-hover"
              >
                ✈︎ Start planning this trip
              </button>
            )}
            <button
              type="button"
              onClick={onEdit}
              className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:bg-panel"
            >
              ✎ Edit
            </button>
            <button
              type="button"
              onClick={toggleVisited}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${trip.done ? "border-pos-border bg-pos-wash text-pos" : "border-border-strong hover:bg-panel"}`}
            >
              {trip.done ? "✓ Visited" : "Mark as visited"}
            </button>
            <button
              type="button"
              onClick={remove}
              className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium text-neg hover:bg-panel"
            >
              Delete
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

/**
 * A destination folder opened: everything for that place in one page,
 * trips being planned (day-by-day planner, budget, links), places to see
 * someday, and trips already taken there. Sub-folders show on each card.
 */
function DestinationPlan({
  folder,
  trips,
  places,
  past,
  today,
  subLabel,
  onOpen,
  onAddTrip,
  onAddPlace,
}: {
  folder: string;
  trips: LifeEntryRow[];
  places: LifeEntryRow[];
  past: LifeEntryRow[];
  today: string;
  subLabel: (e: LifeEntryRow) => string | null;
  onOpen: (id: string) => void;
  onAddTrip: () => void;
  onAddPlace: () => void;
}) {
  const name = leafName(folder);
  const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3";
  const cards = (list: LifeEntryRow[]) => (
    <div className={grid}>
      {list.map((trip) => (
        <TripCard
          key={trip.id}
          trip={trip}
          today={today}
          folderLabel={subLabel(trip)}
          onOpen={() => onOpen(trip.id)}
        />
      ))}
    </div>
  );
  const heading = (title: string, n: number, action?: React.ReactNode) => (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <h3 className="font-serif text-2xl font-semibold">{title}</h3>
      <span className="text-sm text-muted">{n}</span>
      <span className="h-px flex-1 bg-border" />
      {action}
    </div>
  );
  const addBtn = (label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-border-strong px-3.5 py-1.5 text-sm font-medium hover:border-gold hover:bg-panel"
    >
      {label}
    </button>
  );
  return (
    <div className="mj-fade-in flex flex-col gap-7">
      <section>
        {heading("✈︎ Trips planned", trips.length, trips.length > 0 && addBtn("+ Plan another", onAddTrip))}
        {trips.length ? (
          cards(trips)
        ) : (
          <button
            type="button"
            onClick={onAddTrip}
            className="flex w-full flex-col items-center gap-1.5 rounded-2xl border border-dashed border-gold-border bg-panel/60 px-6 py-8 text-center hover:border-gold"
          >
            <span className="font-serif text-xl font-semibold">Plan a trip to {name}</span>
            <span className="max-w-md text-sm text-muted">
              Dates, day-by-day plan (trains, flights, stays, timings), budget
              that adds itself up, packing notes and links.
            </span>
          </button>
        )}
      </section>
      <section>
        {heading("✦ Places to see", places.length, places.length > 0 && addBtn("+ Add a place", onAddPlace))}
        {places.length ? (
          cards(places)
        ) : (
          <button
            type="button"
            onClick={onAddPlace}
            className="flex w-full flex-col items-center gap-1.5 rounded-2xl border border-dashed border-border-strong bg-panel/40 px-6 py-6 text-center hover:border-gold"
          >
            <span className="font-semibold">Add a place you want to see in {name}</span>
            <span className="text-sm text-muted">
              No dates needed. Turn it into a trip when you&apos;re ready.
            </span>
          </button>
        )}
      </section>
      {past.length > 0 && (
        <section>
          {heading("✓ Been there", past.length)}
          {cards(past)}
        </section>
      )}
    </div>
  );
}

export function TravelView({ entries }: { entries: LifeEntryRow[] }) {
  const [today, setToday] = useState("");
  const [section, setSection] = useState<Section>("upcoming");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{
    id: string | null;
    bucket: boolean;
    /** Folder a new trip/place starts in (the open folder). */
    folder?: string | null;
  } | null>(null);
  const [savedFolders, setSavedFolders] = useState<string[]>([]);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);

  // Empty folders live in this browser only (see bucket-folders.ts).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSavedFolders(readSavedFolders()), []);
  function updateSaved(fn: (cur: string[]) => string[]) {
    setSavedFolders((cur) => {
      const next = fn(cur);
      writeSavedFolders(next);
      return next;
    });
  }

  // Today's date only on the client, so the server render and the
  // browser never disagree about "days to go" across a timezone edge.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setToday(todayIso()), []);

  const t = today || "1970-01-01";
  const stats = useMemo(() => travelStats(entries, t), [entries, t]);
  const grouped = useMemo(() => {
    const up: LifeEntryRow[] = [];
    const bucket: LifeEntryRow[] = [];
    const past: LifeEntryRow[] = [];
    for (const e of entries) {
      const p = tripPhase(e, t);
      if (p === "upcoming" || p === "ongoing") up.push(e);
      else if (p === "bucket") bucket.push(e);
      else past.push(e);
    }
    up.sort((a, b) =>
      (a.start_date ?? a.end_date ?? "").localeCompare(
        b.start_date ?? b.end_date ?? "",
      ),
    );
    past.sort((a, b) =>
      (b.end_date ?? b.start_date ?? b.created_at).localeCompare(
        a.end_date ?? a.start_date ?? a.created_at,
      ),
    );
    bucket.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { upcoming: up, bucket, past };
  }, [entries, t]);

  const next = grouped.upcoming[0];
  const nextIn = next ? daysUntil(next.start_date, t) : null;
  const open = entries.find((e) => e.id === openId) ?? null;
  const editing = form?.id
    ? (entries.find((e) => e.id === form.id) ?? null)
    : null;

  const pastByYear = useMemo(() => {
    const m = new Map<string, LifeEntryRow[]>();
    for (const e of grouped.past) {
      const y = (e.start_date ?? e.end_date ?? e.created_at).slice(0, 4);
      m.set(y, [...(m.get(y) ?? []), e]);
    }
    return [...m.entries()];
  }, [grouped.past]);

  const tabs: Array<[Section, string, number]> = [
    ["upcoming", "Upcoming", grouped.upcoming.length],
    ["bucket", "Bucket list", grouped.bucket.length],
    ["past", "Past trips", grouped.past.length],
  ];

  // One nested folder tree for every trip and place (all tabs).
  const folderPaths = useMemo(
    () => allFolderPaths(entries, savedFolders),
    [entries, savedFolders],
  );
  const shownFolder =
    activeFolder != null && folderPaths.some((p) => p === activeFolder)
      ? activeFolder
      : null;
  const [createRequest, setCreateRequest] = useState(0);
  const kindOf = (e: LifeEntryRow): EntryKind => {
    const p = tripPhase(e, t);
    return p === "bucket" ? "place" : p === "past" ? "past" : "trip";
  };

  const list = grouped[section];
  // Inside a destination, cards from deeper sub-folders say where they sit.
  const subLabel = (trip: LifeEntryRow): string | null => {
    if (!shownFolder) return null;
    const f = folderOf(trip);
    if (!f || !isWithin(f, shownFolder)) return null;
    const rest = pathParts(f).slice(pathParts(shownFolder).length);
    return rest.length ? rest.join(" › ") : null;
  };
  const addInFolder = (bucket: boolean, folder: string | null) => {
    setForm({ id: null, bucket, folder: folder === UNSORTED ? null : folder });
    if (!folder) setSection(bucket ? "bucket" : "upcoming");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex flex-col gap-5">
      <header
        className="relative overflow-hidden rounded-2xl px-6 py-8 text-white sm:px-10"
        style={{
          background:
            "linear-gradient(120deg, #0b2545 0%, #13315c 35%, #1d6fa5 75%, #6ec1e4 100%)",
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 400 120"
          className="pointer-events-none absolute -right-6 bottom-0 w-[520px] max-w-[70%] text-white/10"
          preserveAspectRatio="none"
        >
          <path
            d="M0 120 L0 80 L40 55 L70 75 L110 30 L150 70 L190 45 L230 80 L270 40 L320 75 L360 50 L400 70 L400 120 Z"
            fill="currentColor"
          />
        </svg>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-10 top-6 text-3xl opacity-70"
        >
          ✈︎
        </span>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/70">
          My travels
        </p>
        <h2 className="mt-1 font-serif text-4xl font-semibold sm:text-5xl">
          Where to next?
        </h2>
        <p className="mt-2 max-w-lg text-sm text-white/80">
          {next && nextIn != null && nextIn >= 0
            ? `${next.title} is ${nextIn === 0 ? "today" : `${nextIn} day${nextIn === 1 ? "" : "s"} away`}. Pack light.`
            : "Plan the next one, keep the memories of the last one."}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveFolder(null);
              setCreateRequest((n) => n + 1);
              document
                .getElementById("travel-destinations")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className="min-h-[42px] rounded-full bg-[#e3c173] px-5 text-sm font-semibold text-[#2a1d05] shadow-lg hover:bg-[#f1d898]"
          >
            📁 Make a destination folder
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ id: null, bucket: false, folder: shownFolder });
              if (!shownFolder) setSection("upcoming");
            }}
            className="min-h-[42px] rounded-full border border-white/40 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"
          >
            + Plan a trip
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ id: null, bucket: true, folder: shownFolder });
              if (!shownFolder) setSection("bucket");
            }}
            className="min-h-[42px] rounded-full border border-white/40 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"
          >
            ✦ Add to bucket list
          </button>
          {[
            [stats.trips, "trips taken"],
            [stats.places, "places"],
            [stats.nights, "nights away"],
            [stats.spent ? rupees(stats.spent) : "₹0", "spent on travel"],
          ].map(([n, label]) => (
            <span
              key={label as string}
              className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs backdrop-blur"
            >
              <b className="text-sm">{n}</b> {label}
            </span>
          ))}
        </div>
      </header>

      {form && (
        <TripForm
          key={`${form.id ?? "new"}-${form.bucket}-${form.folder ?? ""}`}
          trip={editing}
          bucket={form.bucket}
          folders={folderPaths}
          defaultFolder={form.folder !== undefined ? form.folder : shownFolder}
          onClose={() => setForm(null)}
        />
      )}

      <section id="travel-destinations" className="flex scroll-mt-24 flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-serif text-2xl font-semibold">My destinations</h3>
          <span className="hidden text-xs text-muted sm:inline">
            Plan everything for a place inside its folder
          </span>
        </div>
        <BucketFolders
          entries={entries}
          kindOf={kindOf}
          allPaths={folderPaths}
          active={shownFolder}
          createRequest={createRequest}
          onSelect={(f) =>
            setActiveFolder(f == null ? null : canonicalPath(f, folderPaths))
          }
          onSavedChange={updateSaved}
          onAddTrip={(f) => addInFolder(false, f)}
          onAddPlace={(f) => addInFolder(true, f)}
        />
      </section>

      {shownFolder ? (
        <DestinationPlan
          folder={shownFolder}
          trips={inFolder(grouped.upcoming, shownFolder)}
          places={inFolder(grouped.bucket, shownFolder)}
          past={inFolder(grouped.past, shownFolder)}
          today={t}
          subLabel={subLabel}
          onOpen={setOpenId}
          onAddTrip={() => addInFolder(false, shownFolder)}
          onAddPlace={() => addInFolder(true, shownFolder)}
        />
      ) : (
      <>
      <div className="flex gap-1 self-start rounded-full border border-border-strong bg-panel p-1">
        {tabs.map(([key, label, n]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${section === key ? "bg-gold text-bg" : "text-muted hover:text-text"}`}
          >
            {label} <span className="opacity-70">{n}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-panel/60 px-6 py-12 text-center">
          <p className="font-serif text-2xl">
            {section === "upcoming"
              ? "No trips on the calendar."
              : section === "bucket"
                ? "Your bucket list is empty."
                : "No past trips yet."}
          </p>
          <p className="mt-1 text-sm text-muted">
            {section === "bucket"
              ? "Places you dream of visiting, with links you collect along the way."
              : "Plan a trip to get started."}
          </p>
          <button
            type="button"
            onClick={() => addInFolder(section === "bucket", null)}
            className="mt-4 min-h-[40px] rounded-full border border-gold bg-gold px-5 text-sm font-semibold text-bg hover:bg-gold-hover"
          >
            {section === "bucket"
              ? "✦ Add a dream destination"
              : "+ Plan a trip"}
          </button>
        </div>
      ) : section === "past" ? (
        <div className="flex flex-col gap-6">
          {pastByYear.map(([year, trips]) => (
            <section key={year}>
              <h3 className="mb-3 flex items-center gap-3 font-serif text-2xl font-semibold">
                {year}
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs font-normal text-muted">
                  {trips.length} trips
                </span>
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {trips.map((trip) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    today={t}
                    onOpen={() => setOpenId(trip.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              today={t}
              folderLabel={subLabel(trip)}
              onOpen={() => setOpenId(trip.id)}
            />
          ))}
        </div>
      )}

      </>
      )}

      {open && (
        <TripDetail
          trip={open}
          today={t}
          onClose={() => setOpenId(null)}
          folders={folderPaths}
          onEdit={() => {
            setOpenId(null);
            setForm({ id: open.id, bucket: tripPhase(open, t) === "bucket" });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onPlan={() => {
            setOpenId(null);
            setForm({ id: open.id, bucket: false });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}
