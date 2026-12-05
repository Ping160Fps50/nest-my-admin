import { useEffect, useRef } from 'react';
import type { InlineErrors, InlineRow } from '@/lib/inline-changes';

type Errors = Record<string, string[]>;

/** How long typing must pause before a touched field is checked. */
export const LIVE_CHECK_DELAY = 400;

/**
 * The errors to show after a live check: every field someone has typed in gets exactly what the check found for it now
 * (`address.city` belongs to `address`), so a fixed value loses its message and a server error goes once the value
 * changes; the other fields keep what they show, so an untouched empty field never says «required» before a save.
 */
export function mergeLiveErrors(previous: Errors, found: Errors, touched: ReadonlySet<string>): Errors {
  const owned = (path: string) => touched.has(path.split('.')[0]!);
  return Object.fromEntries([...Object.entries(previous).filter(([path]) => !owned(path)), ...Object.entries(found).filter(([path]) => owned(path))]);
}

function sameErrors(a: Errors, b: Errors): boolean {
  return JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
}

/** Runs `run` once `values` have stopped changing for `LIVE_CHECK_DELAY` (not on the first render). */
export function useAfterTyping(values: unknown, run: () => void) {
  const latest = useRef(run);
  latest.current = run;
  const key = JSON.stringify(values);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => latest.current(), LIVE_CHECK_DELAY);
    return () => clearTimeout(timer);
  }, [key]);
}

/**
 * Checks a form while it is filled in. Call `touch(name)` from the form's change handler; once typing pauses, `check()`
 * (the same rules a save runs) is applied to the touched fields through `setErrors`. A save still checks everything.
 */
export function useLiveErrors(values: unknown, check: () => Errors, setErrors: (update: (previous: Errors) => Errors) => void) {
  const touched = useRef(new Set<string>());
  useAfterTyping(values, () => {
    if (touched.current.size === 0) return;
    const found = check();
    setErrors((previous) => {
      const next = mergeLiveErrors(previous, found, touched.current);
      return sameErrors(previous, next) ? previous : next;
    });
  });
  return {
    touch: (name: string) => touched.current.add(name),
    /** After a save: nothing is "being typed" any more. */
    reset: () => touched.current.clear(),
  };
}

/** What someone has changed in an inline: cells (`<row key>` → field names), and whether rows were added, removed or moved. */
export interface TouchedInline {
  cells: Map<string, Set<string>>;
  rows: boolean;
}

/** Records what changed between two versions of an inline's rows into `touched`. */
export function touchInline(touched: TouchedInline, previous: InlineRow[], next: InlineRow[]): void {
  const before = new Map(previous.map((row) => [row.key, row]));
  if (previous.length !== next.length || previous.some((row, index) => row.key !== next[index]?.key)) touched.rows = true;
  for (const row of next) {
    const old = before.get(row.key);
    // A row that was just added starts with its defaults: nothing in it was typed yet.
    if (!old) continue;
    for (const [name, value] of Object.entries(row.values)) {
      if (JSON.stringify(old.values[name]) === JSON.stringify(value)) continue;
      const cells = touched.cells.get(row.key) ?? new Set<string>();
      cells.add(name);
      touched.cells.set(row.key, cells);
    }
  }
}

/**
 * The inline errors to show after a live check: a touched cell gets what the check found for it now, the inline's own
 * messages (row count) follow the check once rows were added or removed; everything else keeps what it shows.
 */
export function mergeLiveInlineErrors(
  previous: Record<string, InlineErrors>,
  found: Record<string, InlineErrors>,
  touched: Record<string, TouchedInline>,
): Record<string, InlineErrors> {
  const next: Record<string, InlineErrors> = {};
  for (const inline of new Set([...Object.keys(previous), ...Object.keys(found)])) {
    const was = previous[inline] ?? { rows: {}, inline: [] };
    const now = found[inline] ?? { rows: {}, inline: [] };
    const mark = touched[inline];
    const rows: Record<string, Record<string, string[]>> = {};
    for (const key of new Set([...Object.keys(was.rows), ...Object.keys(now.rows)])) {
      const cells = mark?.cells.get(key);
      const own = cells ? new Set(cells) : new Set<string>();
      const merged = mergeLiveErrors(was.rows[key] ?? {}, now.rows[key] ?? {}, own);
      if (Object.keys(merged).length > 0) rows[key] = merged;
    }
    const messages = mark?.rows ? now.inline : was.inline;
    if (Object.keys(rows).length > 0 || messages.length > 0) next[inline] = { rows, inline: messages };
  }
  return next;
}
