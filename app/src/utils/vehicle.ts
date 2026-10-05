export const normalizeVehicleNumber = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

// Mirrors server/src/utils/vehicle.js
const STANDARD = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;
const BH = /^\d{2}BH\d{4}[A-Z]{1,2}$/;
export const isValidVehicleNumber = (n: string) => n.length >= 6 && n.length <= 12 && (STANDARD.test(n) || BH.test(n));
