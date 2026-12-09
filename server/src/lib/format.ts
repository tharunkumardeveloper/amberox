/** Formats a rupee amount the Indian way, e.g. 150000 → "₹1,50,000". */
export function inr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
