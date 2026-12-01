// Form number parsing that rejects clearly invalid input instead of silently
// turning it into 0 (the old `Number(x) || 0` pattern let "-5" and "1,2,3"
// through). Thousands separators and spaces are tolerated: "1,200" -> 1200.

export type Parsed = { ok: true; value: number } | { ok: false; error: string };

type Options = {
  required?: boolean;
  // Value used when the field is left blank and not required.
  fallback?: number;
  integer?: boolean;
  min?: number;
};

function parse(raw: string, label: string, opts: Options): Parsed {
  const { required = false, fallback = 0, integer = false, min = 0 } = opts;
  const trimmed = raw.trim().replace(/[,\s]/g, "");

  if (trimmed === "") {
    return required ? { ok: false, error: `${label} is required.` } : { ok: true, value: fallback };
  }

  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { ok: false, error: `${label} must be a number.` };
  if (integer && !Number.isInteger(value)) {
    return { ok: false, error: `${label} must be a whole number.` };
  }
  if (value < 0) return { ok: false, error: `${label} can't be negative.` };
  if (value < min) {
    return { ok: false, error: `${label} must be at least ${min}.` };
  }
  return { ok: true, value };
}

// Money: prices, costs, fees, expense/payment amounts.
export function parseAmount(raw: string, label: string, opts: Omit<Options, "integer"> = {}) {
  return parse(raw, label, { ...opts, integer: false });
}

// Whole-number counts: stock, quantities, thresholds.
export function parseCount(raw: string, label: string, opts: Omit<Options, "integer"> = {}) {
  return parse(raw, label, { ...opts, integer: true });
}

// Runs several parses and returns the first error (in field order), or the
// values keyed as given.
export function collect<K extends string>(
  fields: Record<K, Parsed>
): { ok: true; values: Record<K, number> } | { ok: false; error: string } {
  const values = {} as Record<K, number>;
  for (const key of Object.keys(fields) as K[]) {
    const result = fields[key];
    if (!result.ok) return { ok: false, error: result.error };
    values[key] = result.value;
  }
  return { ok: true, values };
}

// Loose sanity check for an optional email field (blank is allowed).
export function emailError(raw: string): string | null {
  const email = raw.trim();
  if (!email) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : "Enter a valid email address.";
}
