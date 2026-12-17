// Mirrors server/src/utils/email.js
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export const normalizeEmail = (s: string) => s.trim().toLowerCase();
export const isValidEmail = (s: string) => {
  const e = normalizeEmail(s);
  return e.length <= 254 && EMAIL.test(e) && !e.includes('..');
};

/** "arjun.mehta@example.com" -> "ar•••••a@example.com": enough to recognise your own address on shared screens. */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [user, domain] = email.split('@');
  if (!domain) return email;
  if (user.length <= 2) return `${user[0]}•@${domain}`;
  return `${user.slice(0, 2)}${'•'.repeat(Math.min(5, user.length - 3) || 1)}${user.slice(-1)}@${domain}`;
}
