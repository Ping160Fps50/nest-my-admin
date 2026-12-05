import { useEffect, useRef } from 'react';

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

/**
 * Checks a form while it is filled in. Call `touch(name)` from the form's change handler; once typing pauses, `check()`
 * (the same rules a save runs) is applied to the touched fields through `setErrors`. A save still checks everything.
 */
export function useLiveErrors(values: unknown, check: () => Errors, setErrors: (update: (previous: Errors) => Errors) => void) {
  const touched = useRef(new Set<string>());
  const latest = useRef(check);
  latest.current = check;
  const key = JSON.stringify(values);
  useEffect(() => {
    if (touched.current.size === 0) return;
    const timer = setTimeout(() => {
      const found = latest.current();
      setErrors((previous) => {
        const next = mergeLiveErrors(previous, found, touched.current);
        return sameErrors(previous, next) ? previous : next;
      });
    }, LIVE_CHECK_DELAY);
    return () => clearTimeout(timer);
  }, [key]);
  return {
    touch: (name: string) => touched.current.add(name),
    /** After a save: nothing is "being typed" any more. */
    reset: () => touched.current.clear(),
  };
}
