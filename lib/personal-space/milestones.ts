/**
 * Milestones for a Dream, kept as a checklist inside the entry's note
 * ("- [ ] step" / "- [x] step") so no migration is needed. Other lines of
 * the note are the dream's description ("why it matters").
 */

export interface Milestone {
  text: string;
  done: boolean;
}

const RE = /^\s*[-*]\s*\[( |x|X)\]\s*(.*)$/;

export function parseDreamNote(note: string | null | undefined): { why: string; milestones: Milestone[] } {
  const why: string[] = [];
  const milestones: Milestone[] = [];
  for (const line of (note ?? "").split(/\r?\n/)) {
    const m = RE.exec(line);
    if (m) {
      if (m[2].trim()) milestones.push({ text: m[2].trim(), done: m[1] !== " " });
    } else {
      why.push(line);
    }
  }
  return { why: why.join("\n").trim(), milestones };
}

export function buildDreamNote(why: string, milestones: Milestone[]): string | null {
  const parts: string[] = [];
  if (why.trim()) parts.push(why.trim());
  if (milestones.length) parts.push(milestones.map((m) => `- [${m.done ? "x" : " "}] ${m.text.replace(/\r?\n/g, " ")}`).join("\n"));
  return parts.length ? parts.join("\n\n") : null;
}

/** 0..1; a dream marked achieved is always 1, one with no milestones is 0 until achieved. */
export function dreamProgress(milestones: Milestone[], achieved: boolean): number {
  if (achieved) return 1;
  if (!milestones.length) return 0;
  return milestones.filter((m) => m.done).length / milestones.length;
}
