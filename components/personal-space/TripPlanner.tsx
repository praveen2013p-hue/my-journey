"use client";

import { hostOf, isSafeUrl, normaliseUrl } from "@/lib/personal-space/links";
import {
  KIND_META,
  TRANSPORT_MODES,
  dayDate,
  planBudget,
  sortedItems,
  tripDayCount,
  type ItemKind,
  type PlanDay,
  type PlanItem,
  type TripPlan,
} from "@/lib/personal-space/trip-plan";

/*
 * Day-by-day trip planner: per day, timed items (transport with mode,
 * from/to and fare; activities; food; other), where you stay that night,
 * a link on every line, and a running budget. Controlled component: the
 * trip form owns the plan and saves it with the trip.
 */

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Math.random()).slice(2);

export function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function dayLabel(start: string | null, i: number): string {
  const d = dayDate(start, i);
  if (!d) return `Day ${i + 1}`;
  return `Day ${i + 1} · ${new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`;
}

function modeIcon(mode?: string): string {
  return (
    TRANSPORT_MODES.find((m) => m.mode === mode)?.icon ??
    KIND_META.transport.icon
  );
}

const input =
  "min-h-[36px] rounded-lg border border-border-strong bg-field px-2.5 text-sm text-text";

function LinkInput({
  value,
  onChange,
}: {
  value?: string;
  onChange: (v: string | undefined) => void;
}) {
  return (
    <input
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
      onBlur={(e) => {
        const v = e.target.value.trim();
        onChange(v ? normaliseUrl(v) : undefined);
      }}
      placeholder="🔗 Link (booking, map, blog)"
      className={`${input} w-full sm:w-52`}
    />
  );
}

function SimpleItemRow({
  item,
  onChange,
  onRemove,
}: {
  item: PlanItem;
  onChange: (next: PlanItem) => void;
  onRemove: () => void;
}) {
  const set = <K extends keyof PlanItem>(k: K, v: PlanItem[K]) =>
    onChange({ ...item, [k]: v });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="time"
        value={item.time}
        onChange={(e) => set("time", e.target.value)}
        aria-label="Time"
        className={`${input} w-[132px]`}
      />
      <input
        value={item.title}
        onChange={(e) => set("title", e.target.value)}
        placeholder="What's the plan? e.g. Train to Jaipur, City Palace, dinner"
        className={`${input} min-w-[200px] flex-1`}
      />
      <label className="flex items-center gap-1.5 text-xs text-muted">
        ₹
        <input
          type="number"
          min="0"
          value={item.cost || ""}
          onChange={(e) =>
            set("cost", Math.max(0, Number(e.target.value) || 0))
          }
          aria-label="Cost"
          className={`${input} w-24`}
        />
      </label>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove this line"
        className="rounded-md px-2 py-1 text-xs text-muted hover:text-neg"
      >
        ✕
      </button>
    </div>
  );
}

function ItemRow({
  item,
  onChange,
  onRemove,
}: {
  item: PlanItem;
  onChange: (next: PlanItem) => void;
  onRemove: () => void;
}) {
  const set = <K extends keyof PlanItem>(k: K, v: PlanItem[K]) =>
    onChange({ ...item, [k]: v });
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-panel-alt p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="time"
          value={item.time}
          onChange={(e) => set("time", e.target.value)}
          aria-label="Time"
          className={`${input} w-[132px]`}
        />
        <select
          value={item.kind}
          onChange={(e) => set("kind", e.target.value as ItemKind)}
          aria-label="Type"
          className={input}
        >
          {(Object.keys(KIND_META) as ItemKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_META[k].icon} {KIND_META[k].label}
            </option>
          ))}
        </select>
        {item.kind === "transport" && (
          <select
            value={item.mode ?? ""}
            onChange={(e) =>
              set("mode", (e.target.value || undefined) as PlanItem["mode"])
            }
            aria-label="Mode"
            className={input}
          >
            <option value="">Mode…</option>
            {TRANSPORT_MODES.map((m) => (
              <option key={m.mode} value={m.mode}>
                {m.icon} {m.label}
              </option>
            ))}
          </select>
        )}
        <input
          value={item.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder={
            item.kind === "transport"
              ? "e.g. IndiGo 6E-512 / Rajdhani"
              : item.kind === "food"
                ? "e.g. Lunch at Fishermen's Wharf"
                : "What will you do?"
          }
          className={`${input} min-w-[180px] flex-1`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.kind === "transport" && (
          <>
            <input
              value={item.from ?? ""}
              onChange={(e) => set("from", e.target.value || undefined)}
              placeholder="From"
              className={`${input} w-32`}
            />
            <span className="text-muted">→</span>
            <input
              value={item.to ?? ""}
              onChange={(e) => set("to", e.target.value || undefined)}
              placeholder="To"
              className={`${input} w-32`}
            />
          </>
        )}
        <label className="flex items-center gap-1.5 text-xs text-muted">
          {item.kind === "transport" ? "Fare" : "Cost"} ₹
          <input
            type="number"
            min="0"
            value={item.cost || ""}
            onChange={(e) =>
              set("cost", Math.max(0, Number(e.target.value) || 0))
            }
            className={`${input} w-28`}
          />
        </label>
        <LinkInput value={item.link} onChange={(v) => set("link", v)} />
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input
            type="checkbox"
            checked={Boolean(item.booked)}
            onChange={(e) => set("booked", e.target.checked)}
          />
          Booked
        </label>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove this line"
          className="ml-auto rounded-md px-2 py-1 text-xs text-muted hover:text-neg"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function DayEditor({
  day,
  index,
  start,
  total,
  simple,
  onChange,
  onRemove,
}: {
  simple: boolean;
  day: PlanDay;
  index: number;
  start: string | null;
  total: number;
  onChange: (next: PlanDay) => void;
  onRemove: () => void;
}) {
  function addItem(kind: ItemKind) {
    onChange({
      ...day,
      items: [
        ...day.items,
        {
          id: uid(),
          kind,
          time: "",
          title: "",
          cost: 0,
          mode: kind === "transport" ? undefined : undefined,
        },
      ],
    });
  }
  return (
    <section className="rounded-2xl border border-border bg-panel p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-gold px-3 py-1 text-xs font-bold text-bg">
          {dayLabel(start, index)}
        </span>
        <input
          value={day.title}
          onChange={(e) => onChange({ ...day, title: e.target.value })}
          placeholder="Theme of the day, e.g. Arrive & explore Fort Kochi"
          className={`${input} min-w-[200px] flex-1 font-medium`}
        />
        <span className="text-sm font-semibold">{rupees(total)}</span>
        <button
          type="button"
          onClick={onRemove}
          className="rounded-md px-2 py-1 text-xs text-muted hover:text-neg"
        >
          Remove day
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {day.items.map((it) => {
          const Row = simple ? SimpleItemRow : ItemRow;
          return (
            <Row
              key={it.id}
              item={it}
              onChange={(next) =>
                onChange({
                  ...day,
                  items: day.items.map((x) => (x.id === it.id ? next : x)),
                })
              }
              onRemove={() =>
                onChange({
                  ...day,
                  items: day.items.filter((x) => x.id !== it.id),
                })
              }
            />
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {(simple
          ? (["activity"] as ItemKind[])
          : (Object.keys(KIND_META) as ItemKind[])
        ).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => addItem(k)}
            className="rounded-full border border-border-strong px-3 py-1 text-xs text-muted hover:border-gold-border hover:text-text"
          >
            {simple
              ? "+ Add to this day"
              : `+ ${KIND_META[k].icon} ${KIND_META[k].label}`}
          </button>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-dashed border-border-strong p-2.5">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={day.stay !== null}
            onChange={(e) =>
              onChange({
                ...day,
                stay: e.target.checked ? { name: "", cost: 0 } : null,
              })
            }
          />
          🏨 Stay needed tonight
        </label>
        {day.stay && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={day.stay.name}
              onChange={(e) =>
                onChange({
                  ...day,
                  stay: { ...day.stay!, name: e.target.value },
                })
              }
              placeholder="Where? Hotel / homestay / area"
              className={`${input} min-w-[180px] flex-1`}
            />
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Night ₹
              <input
                type="number"
                min="0"
                value={day.stay.cost || ""}
                onChange={(e) =>
                  onChange({
                    ...day,
                    stay: {
                      ...day.stay!,
                      cost: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className={`${input} w-28`}
              />
            </label>
            {!simple && (
              <>
                <LinkInput
                  value={day.stay.link}
                  onChange={(v) =>
                    onChange({ ...day, stay: { ...day.stay!, link: v } })
                  }
                />
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={Boolean(day.stay.booked)}
                    onChange={(e) =>
                      onChange({
                        ...day,
                        stay: { ...day.stay!, booked: e.target.checked },
                      })
                    }
                  />
                  Booked
                </label>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const KIND_COLORS: Record<ItemKind | "stay", string> = {
  transport: "#5aa9e6",
  stay: "#b388eb",
  activity: "#3dbe7a",
  food: "#f6bd60",
  other: "#a3a39e",
};
const BUDGET_LABEL: Record<ItemKind | "stay", string> = {
  transport: "✈️ Transport",
  stay: "🏨 Stays",
  activity: "📍 Activities",
  food: "🍽️ Food",
  other: "🧾 Other",
};

export function BudgetSummary({
  plan,
  start,
  sticky = false,
}: {
  plan: TripPlan;
  start: string | null;
  sticky?: boolean;
}) {
  const b = planBudget(plan);
  const kinds = (Object.keys(b.byKind) as Array<ItemKind | "stay">).filter(
    (k) => b.byKind[k] > 0,
  );
  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-border bg-panel p-4 ${sticky ? "xl:sticky xl:top-4" : ""}`}
    >
      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] text-muted">
          Trip budget
        </p>
        <p className="font-serif text-3xl font-semibold">{rupees(b.total)}</p>
        <p className="text-xs text-muted">
          {rupees(b.perPerson)} per person · {plan.travellers} traveller
          {plan.travellers === 1 ? "" : "s"}
        </p>
      </div>
      {b.total > 0 && (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-chip-neutral">
            {kinds.map((k) => (
              <div
                key={k}
                style={{
                  width: `${(b.byKind[k] / b.total) * 100}%`,
                  background: KIND_COLORS[k],
                }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {kinds.map((k) => (
              <li key={k} className="flex items-center justify-between">
                <span>
                  <span
                    className="mr-1.5 inline-block h-2 w-2 rounded-full"
                    style={{ background: KIND_COLORS[k] }}
                  />
                  {BUDGET_LABEL[k]}
                </span>
                <span className="font-medium">{rupees(b.byKind[k])}</span>
              </li>
            ))}
          </ul>
          <div className="rounded-xl bg-panel-alt px-3 py-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">🟢 Booked</span>
              <span>{rupees(b.booked)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">🟡 Still to book</span>
              <span>{rupees(b.total - b.booked)}</span>
            </div>
          </div>
          {plan.days.length > 1 && (
            <ul className="flex flex-col gap-0.5 border-t border-border pt-2 text-xs text-muted">
              {b.perDay.map((t, i) => (
                <li key={i} className="flex justify-between">
                  <span>{dayLabel(start, i)}</span>
                  <span className="text-text">{rupees(t)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export function TripPlanner({
  plan,
  onChange,
  start,
  end,
}: {
  plan: TripPlan;
  onChange: (p: TripPlan) => void;
  start: string | null;
  end: string | null;
}) {
  const b = planBudget(plan);
  const span = tripDayCount(start, end);
  const newDay = (): PlanDay => ({
    id: uid(),
    title: "",
    stay: null,
    items: [],
  });

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex gap-1 rounded-full border border-border-strong bg-panel p-1"
            role="group"
            aria-label="Planning style"
          >
            {(
              [
                ["simple", "☰ Simple plan"],
                ["detailed", "🧭 Detailed plan"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={plan.detail === k}
                onClick={() => onChange({ ...plan, detail: k })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${plan.detail === k ? "bg-gold text-bg" : "text-muted hover:text-text"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">
            Travellers
            <input
              type="number"
              min="1"
              value={plan.travellers}
              onChange={(e) =>
                onChange({
                  ...plan,
                  travellers: Math.max(
                    1,
                    Math.round(Number(e.target.value) || 1),
                  ),
                })
              }
              className={`${input} w-20`}
            />
          </label>
          {span > 0 && plan.days.length < span && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...plan,
                  days: [
                    ...plan.days,
                    ...Array.from({ length: span - plan.days.length }, newDay),
                  ],
                })
              }
              className="rounded-full border border-gold-border px-3 py-1.5 text-xs font-medium text-gold-light hover:bg-gold-wash"
            >
              Fill in all {span} days from your dates
            </button>
          )}
        </div>
        {plan.days.length === 0 && (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
            Add your first day, then the trains, flights, places and stays. The
            budget adds itself up.
          </p>
        )}
        {plan.days.map((d, i) => (
          <DayEditor
            key={d.id}
            simple={plan.detail === "simple"}
            day={d}
            index={i}
            start={start}
            total={b.perDay[i] ?? 0}
            onChange={(next) =>
              onChange({
                ...plan,
                days: plan.days.map((x) => (x.id === d.id ? next : x)),
              })
            }
            onRemove={() =>
              onChange({
                ...plan,
                days: plan.days.filter((x) => x.id !== d.id),
              })
            }
          />
        ))}
        <button
          type="button"
          onClick={() => onChange({ ...plan, days: [...plan.days, newDay()] })}
          className="self-start rounded-full border border-gold bg-gold-wash px-4 py-2 text-sm font-semibold text-gold-light hover:bg-gold-wash-strong"
        >
          + Add day {plan.days.length + 1}
        </button>
      </div>
      <BudgetSummary plan={plan} start={start} sticky />
    </div>
  );
}

/** Read-only, timeline view of a saved plan (trip drawer). */
export function TripPlanTimeline({
  plan,
  start,
}: {
  plan: TripPlan;
  start: string | null;
}) {
  const b = planBudget(plan);
  return (
    <div className="flex flex-col gap-4">
      <BudgetSummary plan={plan} start={start} />
      <ol className="relative ml-3 border-l-2 border-dashed border-gold-border">
        {plan.days.map((d, i) => (
          <li key={d.id} className="relative mb-6 pl-6 last:mb-0">
            <span className="absolute -left-[11px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[10px] font-bold text-bg">
              {i + 1}
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-semibold">
                {dayLabel(start, i)}
                {d.title ? (
                  <span className="font-normal text-muted"> · {d.title}</span>
                ) : null}
              </p>
              <span className="text-xs text-muted">
                {rupees(b.perDay[i] ?? 0)}
              </span>
            </div>
            <ul className="mt-2 flex flex-col gap-1.5">
              {sortedItems(d.items).map((it) => (
                <li
                  key={it.id}
                  className="flex items-start gap-3 rounded-xl bg-panel px-3 py-2 text-sm"
                >
                  <span className="w-11 shrink-0 pt-0.5 text-xs font-semibold text-muted">
                    {it.time || "—"}
                  </span>
                  <span className="text-base leading-none">
                    {it.kind === "transport"
                      ? modeIcon(it.mode)
                      : KIND_META[it.kind].icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {it.title || KIND_META[it.kind].label}
                    </span>
                    {(it.from || it.to) && (
                      <span className="block text-xs text-muted">
                        {it.from ?? "?"} → {it.to ?? "?"}
                      </span>
                    )}
                    {it.link && isSafeUrl(it.link) && (
                      <a
                        href={it.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-gold-light underline"
                      >
                        🔗 {hostOf(it.link)}
                      </a>
                    )}
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    {it.cost > 0 && (
                      <span className="block font-semibold">
                        {rupees(it.cost)}
                      </span>
                    )}
                    {it.booked && <span className="text-pos">✓ booked</span>}
                  </span>
                </li>
              ))}
              {d.stay && (
                <li className="flex items-start gap-3 rounded-xl border border-[#b388eb55] bg-panel px-3 py-2 text-sm">
                  <span className="w-11 shrink-0 pt-0.5 text-xs font-semibold text-muted">
                    Night
                  </span>
                  <span className="text-base leading-none">🏨</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {d.stay.name || "Stay (to decide)"}
                    </span>
                    {d.stay.link && isSafeUrl(d.stay.link) && (
                      <a
                        href={d.stay.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-gold-light underline"
                      >
                        🔗 {hostOf(d.stay.link)}
                      </a>
                    )}
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    {d.stay.cost > 0 && (
                      <span className="block font-semibold">
                        {rupees(d.stay.cost)}
                      </span>
                    )}
                    {d.stay.booked ? (
                      <span className="text-pos">✓ booked</span>
                    ) : (
                      <span className="text-warn">to book</span>
                    )}
                  </span>
                </li>
              )}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
