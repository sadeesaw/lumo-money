export function normalizeSmsDate(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();

  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) return validIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    const year = Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
    const monthFirst = first <= 12 && second > 12;
    const month = monthFirst ? first : second;
    const day = monthFirst ? second : first;
    return validIsoDate(year, month, day);
  }

  const timestamp = Date.parse(text);
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString().slice(0, 10);
}

function validIsoDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function extractSmsDate(message) {
  if (typeof message !== "string") return null;
  const match = message.match(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/);
  return match ? normalizeSmsDate(match[0]) : null;
}

export function normalizeSmsTime(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const match = value.trim().match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  const meridiem = match[4]?.toUpperCase();
  if (minutes > 59 || seconds > 59 || hours > 23) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem === "PM" ? 12 : 0);
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function extractSmsTime(message) {
  if (typeof message !== "string") return null;
  const match = message.match(/\b\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:AM|PM)?\b/i);
  return match ? normalizeSmsTime(match[0]) : null;
}

export function extractSmsAmount(message, templateAmount) {
  const candidates = [templateAmount];
  const contextual = typeof message === "string"
    ? message.match(/\b(?:for|of)\s+(?:LKR|Rs\.?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i)?.[1]
    : null;
  const anyCurrency = typeof message === "string"
    ? message.match(/\b(?:LKR|Rs\.?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i)?.[1]
    : null;
  candidates.push(contextual, anyCurrency);
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const amount = Number(candidate.replace(/[^\d.-]/g, ""));
    if (Number.isFinite(amount) && amount > 0) return amount;
  }
  return null;
}

export function extractSmsMerchant(message) {
  if (typeof message !== "string") return null;
  const match = message.match(/\b(?:purchase|payment|transaction)\s+at\s+(.+?)(?=\s+(?:for|of)\s+(?:LKR|Rs\.?)\s*[0-9])/i);
  const merchant = match?.[1]?.replace(/[\s,;:.]+$/, "").replace(/\s+/g, " ").trim();
  return merchant ? merchant.slice(0, 120) : null;
}

export function normalizeAccountEnding(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  const digits = text.replace(/\D/g, "");
  if (!digits) return text.slice(0, 80);
  return digits.length > 4 ? digits.slice(-4) : digits;
}

export function extractSmsAccountReference(message) {
  if (typeof message !== "string") return null;
  const card = message.match(/\bcard\b[^\n]{0,50}?\bending(?:\s+in)?\s*[:#-]?\s*[x*•-]*\s*(\d{4})(?!\d)/i);
  if (card) return { kind: "card", ending: card[1] };
  const account = message.match(/\baccount\b[^\n]{0,50}?\bending(?:\s+in)?\s*[:#-]?\s*[x*•-]*\s*(\d{4})(?!\d)/i);
  if (account) return { kind: "account", ending: account[1] };
  const creditAccount = message.match(/\bto\s+(?:account\s*)?(?:ending(?:\s+in)?\s*)?[x*•-]*(\d{4})(?!\d)/i);
  if (creditAccount) return { kind: "account", ending: creditAccount[1] };
  const ending = message.match(/\bending(?:\s+in)?\s*[x*•-]*\s*(\d{4})(?!\d)/i);
  return ending ? { kind: null, ending: ending[1] } : null;
}

export function extractSmsAccountEnding(message) {
  return extractSmsAccountReference(message)?.ending || null;
}
