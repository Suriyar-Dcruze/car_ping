// Practical email check: one @, a dotted domain, no spaces; stored lower-cased.
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/** Returns the normalised (trimmed, lower-case) email, or null when it isn't a valid address. */
export function parseEmail(input) {
  if (typeof input !== 'string') return null;
  const e = input.trim().toLowerCase();
  if (e.length > 254 || !EMAIL.test(e) || e.includes('..')) return null;
  return e;
}
