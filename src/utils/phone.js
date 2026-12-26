// "+91 98765 43210", "09876543210", "9876543210" -> "9876543210". Returns null if not valid.
export function normalizeMobile(input) {
  let d = String(input || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

// "9876543210" -> "+91 98765 •••••"
export const maskMobile = (m) => `+91 ${m.slice(0, 5)} •••••`;