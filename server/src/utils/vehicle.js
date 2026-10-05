/** Uppercase and strip everything but letters/digits. */
export const normalizeVehicleNumber = (input) =>
  typeof input === 'string' ? input.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';

// Standard: TN01AB1234, TN011234, DL1CAB1234; Bharat series: 22BH1234AA
const STANDARD = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;
const BH = /^\d{2}BH\d{4}[A-Z]{1,2}$/;
export const isValidVehicleNumber = (n) => n.length >= 6 && n.length <= 12 && (STANDARD.test(n) || BH.test(n));
