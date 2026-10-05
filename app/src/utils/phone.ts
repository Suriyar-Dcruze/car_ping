export type Country = { code: string; name: string; flag: string; digits: number; pattern: RegExp };

// Add countries here (and in server/src/utils/phone.js) to support more.
export const COUNTRIES: Country[] = [
  { code: '+91', name: 'India', flag: '🇮🇳', digits: 10, pattern: /^[6-9]\d{9}$/ },
];

/** Strip everything except digits (handles spaces, symbols, letters, pasted +91 prefix). */
export function sanitizeNational(input: string, country: Country): string {
  let d = input.replace(/\D/g, '');
  const cc = country.code.slice(1);
  if (d.length > country.digits && d.startsWith(cc)) d = d.slice(cc.length);
  return d.slice(0, country.digits);
}

export const isValidNational = (national: string, country: Country) => country.pattern.test(national);

export const toE164 = (country: Country, national: string) => country.code + national;

/** "+919876543210" -> "+91 XXXXXX3210" (country code + last 4 digits only). */
export function maskMobile(e164: string): string {
  const cc = COUNTRIES.find((c) => e164.startsWith(c.code))?.code ?? '';
  const n = e164.slice(cc.length);
  return `${cc} ${'X'.repeat(Math.max(n.length - 4, 0))}${n.slice(-4)}`;
}
