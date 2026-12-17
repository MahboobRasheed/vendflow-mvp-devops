// Maps a workflow status code to a colour family used by the badges (see .badge.tone-* in styles.css).
const TONES = {
  ok: ["VERIFIED", "ACCEPTED", "ORDERED", "DELIVERED", "INVOICED", "PAID", "RECEIVED", "SUBMITTED"],
  warn: ["ANALYZED", "PENDING_APPROVAL", "OPEN", "PARTIALLY_PAID", "NOT_SUBMITTED"],
  bad: ["REJECTED", "CUSTOMER_REJECTED"],
  info: ["QUOTED", "APPROVED", "ISSUED"],
};

export function statusTone(status) {
  const code = String(status || "").toUpperCase();
  return Object.keys(TONES).find((tone) => TONES[tone].includes(code)) || "neutral";
}
