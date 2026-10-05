// Currently supports India (+91). Add entries to COUNTRIES to support more.
const COUNTRIES = {
  '+91': { national: /^[6-9]\d{9}$/ },
};

/** Returns { countryCode, national, e164 } or null when invalid. Rejects letters/symbols other than space/dash. */
export function parseMobile(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  if (!/^\+?[\d\s-]+$/.test(s)) return null;
  const digits = s.replace(/[\s-]/g, '');
  for (const [countryCode, { national }] of Object.entries(COUNTRIES)) {
    const cc = countryCode.slice(1);
    if (digits.startsWith('+' + cc) || (!digits.startsWith('+') && digits.length === cc.length + 10 && digits.startsWith(cc))) {
      const rest = digits.replace(/^\+/, '').slice(cc.length);
      if (national.test(rest)) return { countryCode, national: rest, e164: countryCode + rest };
    }
  }
  return null;
}
