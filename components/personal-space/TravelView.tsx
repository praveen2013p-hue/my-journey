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
import { compressImageToDataUrl } from "./LifeCategoryView";

/*
 * Travel = trips stored as life_entries rows in the 'travel' category:
 * title = trip name, location = destination, start/end = dates, cost =
 * budget/spend (₹), photo_url = cover, note = itinerary ("Day 1: ..."
 * lines become a day-by-day timeline), done = visited.
 */

type Section = "upcoming" | "bucket" | "past";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmt(iso: string, withYear = true): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
}

function dateRange(e: LifeEntryRow): string | null {
  if (e.start_date && e.end_date) return `${fmt(e.start_date, false)} – ${fmt(e.end_date)}`;
  if (e.start_date) return fmt(e.start_date);
  if (e.end_date) return fmt(e.end_date);
  return null;
}

function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function Media({ trip, className }: { trip: LifeEntryRow; className: string }) {
  if (trip.photo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={trip.photo_url} alt="" className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} relative overflow-hidden`} style={{ background: destinationGradient(trip.location ?? trip.title) }}>
      <span aria-hidden="true" className="absolute -bottom-6 -right-2 font-serif text-[120px] leading-none text-white/15">
        {(trip.location ?? trip.title).charAt(0).toUpperCase()}
      </span>
      <svg aria-hidden="true" viewBox="0 0 200 60" className="absolute bottom-0 left-0 w-full text-black/15" preserveAspectRatio="none">
        <path d="M0 60 L0 38 L30 22 L55 40 L85 12 L120 42 L150 26 L200 44 L200 60 Z" fill="currentColor" />
      </svg>
    </div>
  );
}

function Badge({ phase, trip, today }: { phase: TripPhase; trip: LifeEntryRow; today: string }) {
  let text: string;
  let cls = "bg-white/90 text-[#1a1a1a]";
  if (phase === "ongoing") {
    text = "● On this trip now";
    cls = "bg-[#3dbe7a] text-white";
  } else if (phase === "upcoming") {
    const d = daysUntil(trip.start_date, today);
    text = d === null ? "Planned" : d === 0 ? "Departs today" : d === 1 ? "Departs tomorrow" : `In ${d} days`;
    cls = "bg-[#e3c173] text-[#2a1d05]";
  } else if (phase === "past") {
    text = "✓ Visited";
  } else {
    text = "✦ Dream destination";
  }
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shadow ${cls}`}>{text}</span>;
}

function TripCard({ trip, today, onOpen }: { trip: LifeEntryRow; today: string; onOpen: () => void }) {
  const phase = tripPhase(trip, today);
  const nights = tripNights(trip.start_date, trip.end_date);
  const range = dateRange(trip);
  const days = parseItinerary(trip.note).days.length;
  return (
    <button type="button" onClick={onOpen} className="ps-trip-card group flex flex-col overflow-hidden rounded-2xl border border-border bg-panel text-left">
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
          <p className="text-xs font-medium text-white/85">📍 {trip.location ?? "Somewhere new"}</p>
          <h3 className="font-serif text-2xl font-semibold leading-tight">{trip.title}</h3>
        </div>
      </div>
      <div className="flex flex-1 items-end justify-between gap-3 px-4 py-3">
        <div className="text-xs text-muted">
          <p>{range ?? "Dates open"}</p>
          {days > 0 && <p className="mt-0.5">🗓 {days}-day itinerary</p>}
        </div>
        {trip.cost != null && (
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-muted">{phase === "past" ? "Spent" : "Budget"}</p>
            <p className="text-lg font-bold text-text">{rupees(trip.cost)}</p>
          </div>
        )}
      </div>
    </button>
  );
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

function TripForm({ trip, onClose }: { trip: LifeEntryRow | null; onClose: () => void }) {
  const router = useRouter();
  const [v, setV] = useState<FormValues>({
    title: trip?.title ?? "",
    location: trip?.location ?? "",
    start_date: trip?.start_date ?? "",
    end_date: trip?.end_date ?? "",
    cost: trip?.cost != null ? String(trip.cost) : "",
    photo_url: trip?.photo_url ?? "",
    note: trip?.note ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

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
      cost: v.cost ? Number(v.cost) : null,
      photo_url: v.photo_url || null,
      note: v.note.trim() || null,
    };
    try {
      const res = trip
        ? await fetch(`/api/life-entries/${trip.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        : await fetch("/api/life-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "travel", ...payload }) });
      if (!res.ok) throw new Error("Couldn't save the trip.");
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const field = "mt-1 block min-h-[42px] w-full rounded-xl border border-border-strong bg-field px-3 text-sm text-text";
  return (
    <form onSubmit={save} className="mj-fade-in flex flex-col gap-4 rounded-2xl border border-border bg-panel p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-2xl font-semibold">{trip ? "Edit trip" : "Plan a trip"}</h3>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text">
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-muted lg:col-span-2">
          Trip name
          <input value={v.title} onChange={set("title")} placeholder="e.g. Kerala backwaters with family" autoFocus className={field} />
        </label>
        <label className="text-xs font-medium text-muted lg:col-span-2">
          Destination
          <input value={v.location} onChange={set("location")} placeholder="City, Country" className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Departure
          <input type="date" value={v.start_date} onChange={set("start_date")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Return
          <input type="date" value={v.end_date} onChange={set("end_date")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Budget / spent (₹)
          <input type="number" min="0" step="1" value={v.cost} onChange={set("cost")} placeholder="0" className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Cover photo
          <span className={`${field} flex cursor-pointer items-center gap-2 text-muted hover:text-text`}>
            🖼 {v.photo_url ? "Change photo" : "Upload"}
            <input type="file" accept="image/*" onChange={photo} className="hidden" />
          </span>
        </label>
      </div>
      <label className="text-xs font-medium text-muted">
        Itinerary &amp; notes
        <textarea
          value={v.note}
          onChange={set("note")}
          rows={7}
          placeholder={"Day 1: Arrive Kochi\n- Fort Kochi walk\n- Dinner at the harbour\nDay 2: Alleppey houseboat"}
          className="mt-1 block w-full rounded-xl border border-border-strong bg-field px-3 py-2 text-sm leading-relaxed text-text"
        />
        <span className="mt-1 block text-[11px]">Start a line with “Day 1”, “Day 2”… and it becomes a day-by-day timeline.</span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="min-h-[42px] rounded-full border border-gold bg-gold px-6 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
          {saving ? "Saving…" : trip ? "Save trip" : "Add trip"}
        </button>
        {error && <span className="text-sm text-neg">{error}</span>}
      </div>
    </form>
  );
}

function TripDetail({ trip, today, onClose, onEdit }: { trip: LifeEntryRow; today: string; onClose: () => void; onEdit: () => void }) {
  const router = useRouter();
  const phase = tripPhase(trip, today);
  const nights = tripNights(trip.start_date, trip.end_date);
  const plan = parseItinerary(trip.note);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function toggleVisited() {
    await fetch(`/api/life-entries/${trip.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ done: !trip.done }) });
    router.refresh();
  }
  async function remove() {
    if (!confirm(`Delete "${trip.title}"? This can't be undone.`)) return;
    await fetch(`/api/life-entries/${trip.id}`, { method: "DELETE" });
    router.refresh();
    onClose();
  }

  const facts: Array<[string, string]> = [
    ["When", dateRange(trip) ?? "Dates open"],
    ["Duration", nights != null ? `${nights + 1} days · ${nights} nights` : "—"],
    [phase === "past" ? "Spent" : "Budget", trip.cost != null ? rupees(trip.cost) : "—"],
    ["Per day", trip.cost != null && nights != null ? rupees(trip.cost / (nights + 1)) : "—"],
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <aside
        role="dialog"
        aria-label={trip.title}
        onClick={(e) => e.stopPropagation()}
        className="mj-fade-in h-full w-full max-w-xl overflow-y-auto bg-bg shadow-2xl"
      >
        <div className="relative h-64">
          <Media trip={trip} className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/20" />
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 h-9 w-9 rounded-full bg-black/55 text-white hover:bg-black/75">
            ✕
          </button>
          <div className="absolute left-5 top-4">
            <Badge phase={phase} trip={trip} today={today} />
          </div>
          <div className="absolute inset-x-5 bottom-4 text-white">
            <p className="text-sm text-white/85">📍 {trip.location ?? "Somewhere new"}</p>
            <h2 className="font-serif text-4xl font-semibold leading-tight">{trip.title}</h2>
          </div>
        </div>

        <div className="flex flex-col gap-6 p-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {facts.map(([k, val]) => (
              <div key={k} className="rounded-xl border border-border bg-panel px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-muted">{k}</p>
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

          {plan.days.length > 0 && (
            <section>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted">Itinerary</h3>
              <ol className="relative ml-3 border-l-2 border-dashed border-gold-border">
                {plan.days.map((d, i) => (
                  <li key={i} className="relative mb-5 pl-6 last:mb-0">
                    <span className="absolute -left-[11px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[10px] font-bold text-bg">
                      {i + 1}
                    </span>
                    <p className="font-semibold">{d.label}</p>
                    {d.items.length > 0 && (
                      <ul className="mt-1.5 flex flex-col gap-1">
                        {d.items.map((item, j) => (
                          <li key={j} className="rounded-lg bg-panel px-3 py-1.5 text-sm text-muted">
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

          {plan.days.length === 0 && plan.intro.length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
              No itinerary yet. Edit the trip and add “Day 1: …” lines to plan it day by day.
            </p>
          )}

          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <button type="button" onClick={onEdit} className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:bg-panel">
              ✎ Edit trip
            </button>
            <button
              type="button"
              onClick={toggleVisited}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${trip.done ? "border-pos-border bg-pos-wash text-pos" : "border-border-strong hover:bg-panel"}`}
            >
              {trip.done ? "✓ Visited" : "Mark as visited"}
            </button>
            <button type="button" onClick={remove} className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium text-neg hover:bg-panel">
              Delete
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function TravelView({ entries }: { entries: LifeEntryRow[] }) {
  const [today, setToday] = useState("");
  const [section, setSection] = useState<Section>("upcoming");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null } | null>(null);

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
    up.sort((a, b) => (a.start_date ?? a.end_date ?? "").localeCompare(b.start_date ?? b.end_date ?? ""));
    past.sort((a, b) => (b.end_date ?? b.start_date ?? b.created_at).localeCompare(a.end_date ?? a.start_date ?? a.created_at));
    bucket.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { upcoming: up, bucket, past };
  }, [entries, t]);

  const next = grouped.upcoming[0];
  const nextIn = next ? daysUntil(next.start_date, t) : null;
  const open = entries.find((e) => e.id === openId) ?? null;
  const editing = form?.id ? entries.find((e) => e.id === form.id) ?? null : null;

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

  const list = grouped[section];

  return (
    <div className="flex flex-col gap-5">
      <header
        className="relative overflow-hidden rounded-2xl px-6 py-8 text-white sm:px-10"
        style={{ background: "linear-gradient(120deg, #0b2545 0%, #13315c 35%, #1d6fa5 75%, #6ec1e4 100%)" }}
      >
        <svg aria-hidden="true" viewBox="0 0 400 120" className="pointer-events-none absolute -right-6 bottom-0 w-[520px] max-w-[70%] text-white/10" preserveAspectRatio="none">
          <path d="M0 120 L0 80 L40 55 L70 75 L110 30 L150 70 L190 45 L230 80 L270 40 L320 75 L360 50 L400 70 L400 120 Z" fill="currentColor" />
        </svg>
        <span aria-hidden="true" className="pointer-events-none absolute right-10 top-6 text-3xl opacity-70">✈︎</span>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/70">My travels</p>
        <h2 className="mt-1 font-serif text-4xl font-semibold sm:text-5xl">Where to next?</h2>
        <p className="mt-2 max-w-lg text-sm text-white/80">
          {next && nextIn != null && nextIn >= 0
            ? `${next.title} is ${nextIn === 0 ? "today" : `${nextIn} day${nextIn === 1 ? "" : "s"} away`}. Pack light.`
            : "Plan the next one, keep the memories of the last one."}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setForm({ id: null })}
            className="min-h-[42px] rounded-full bg-[#e3c173] px-5 text-sm font-semibold text-[#2a1d05] shadow-lg hover:bg-[#f1d898]"
          >
            + Plan a trip
          </button>
          {[
            [stats.trips, "trips taken"],
            [stats.places, "places"],
            [stats.nights, "nights away"],
            [stats.spent ? rupees(stats.spent) : "₹0", "spent on travel"],
          ].map(([n, label]) => (
            <span key={label as string} className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs backdrop-blur">
              <b className="text-sm">{n}</b> {label}
            </span>
          ))}
        </div>
      </header>

      {form && <TripForm key={form.id ?? "new"} trip={editing} onClose={() => setForm(null)} />}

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
            {section === "upcoming" ? "No trips on the calendar." : section === "bucket" ? "Your bucket list is empty." : "No past trips yet."}
          </p>
          <p className="mt-1 text-sm text-muted">
            {section === "bucket" ? "Add a trip without dates and it waits here until you book it." : "Plan a trip to get started."}
          </p>
        </div>
      ) : section === "past" ? (
        <div className="flex flex-col gap-6">
          {pastByYear.map(([year, trips]) => (
            <section key={year}>
              <h3 className="mb-3 flex items-center gap-3 font-serif text-2xl font-semibold">
                {year}
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs font-normal text-muted">{trips.length} trips</span>
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {trips.map((trip) => (
                  <TripCard key={trip.id} trip={trip} today={t} onOpen={() => setOpenId(trip.id)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((trip) => (
            <TripCard key={trip.id} trip={trip} today={t} onOpen={() => setOpenId(trip.id)} />
          ))}
        </div>
      )}

      {open && (
        <TripDetail
          trip={open}
          today={t}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setForm({ id: open.id });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}
