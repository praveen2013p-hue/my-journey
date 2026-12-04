/**
 * Shared field parsing for the life_entries routes - the category-specific
 * "tools" fields (direct ask) are the same set across POST and PATCH, just
 * with different null-vs-"leave unchanged" semantics (see the two
 * functions below), so the per-field validation lives here once.
 */

export interface LifeEntryFields {
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  cost: number | null;
  photo_url: string | null;
  price: number | null;
  link: string | null;
  priority: "low" | "medium" | "high" | null;
  category_tag: string | null;
  target_date: string | null;
}

const VALID_PRIORITIES = ["low", "medium", "high"];

/** yyyy-mm-dd only - matches the shape a native `<input type="date">` sends. */
function isDateString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/** A data URL only - this app has no object storage, so a photo is a resized/compressed data URL (see components/personal-space/LifeCategoryView.tsx). Capped well above what a resized photo should need, to reject anything that slipped past client-side compression. */
function isPhotoDataUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("data:image/") && value.length < 2_000_000;
}

/** For POST - every field defaults to null when absent, never "invalid" for being missing. */
export function parseLifeEntryFields(body: Record<string, unknown> | null): LifeEntryFields | "invalid" {
  if (body?.priority !== undefined && body.priority !== null && !VALID_PRIORITIES.includes(body.priority as string)) {
    return "invalid";
  }
  if (body?.photo_url !== undefined && body.photo_url !== null && !isPhotoDataUrl(body.photo_url)) {
    return "invalid";
  }
  if (body?.start_date !== undefined && body.start_date !== null && !isDateString(body.start_date)) return "invalid";
  if (body?.end_date !== undefined && body.end_date !== null && !isDateString(body.end_date)) return "invalid";
  if (body?.target_date !== undefined && body.target_date !== null && !isDateString(body.target_date)) {
    return "invalid";
  }

  return {
    location: parseString(body?.location),
    start_date: isDateString(body?.start_date) ? body.start_date : null,
    end_date: isDateString(body?.end_date) ? body.end_date : null,
    cost: parseNumber(body?.cost),
    photo_url: isPhotoDataUrl(body?.photo_url) ? body.photo_url : null,
    price: parseNumber(body?.price),
    link: parseString(body?.link),
    priority: (body?.priority as LifeEntryFields["priority"]) ?? null,
    category_tag: parseString(body?.category_tag),
    target_date: isDateString(body?.target_date) ? body.target_date : null,
  };
}

/** For PATCH - only fields actually present in the body are included, so an omitted field is left unchanged rather than reset to null. */
export function parsePartialLifeEntryFields(
  body: Record<string, unknown> | null,
): Partial<LifeEntryFields> | "invalid" {
  const full = parseLifeEntryFields(body);
  if (full === "invalid") return "invalid";

  const partial: Partial<LifeEntryFields> = {};
  for (const key of Object.keys(full) as Array<keyof LifeEntryFields>) {
    if (body?.[key] !== undefined) {
      (partial as Record<string, unknown>)[key] = full[key];
    }
  }
  return partial;
}
