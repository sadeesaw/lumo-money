export function generateTemplateFromSms(message, type) {
  if (typeof message !== "string" || !message.trim()) return "";

  const text = message.trim();
  const replacements = [];

  function addMatch(start, end, field) {
    if (start >= 0 && end > start) {
      replacements.push({ start, end, field });
    }
  }

  // Amount: preserve the currency label, replace only the numeric value.
  const amountMatch = text.match(/\b(?:LKR|Rs\.?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i);
  if (amountMatch) {
    const valueStart = amountMatch.index + amountMatch[0].lastIndexOf(amountMatch[1]);
    addMatch(valueStart, valueStart + amountMatch[1].length, "amount");
  }

  // Date formats such as 24/12/2026, 24-12-2026, or 2026-12-24.
  const dateMatch = text.match(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/);
  if (dateMatch) {
    addMatch(dateMatch.index, dateMatch.index + dateMatch[0].length, "date");
  }

  // Times such as 10:35, 10:35 AM, or 22:35.
  const timeMatch = text.match(/\b\d{1,2}:\d{2}(?:\s?(?:AM|PM))?\b/i);
  if (timeMatch) {
    addMatch(timeMatch.index, timeMatch.index + timeMatch[0].length, "time");
  }

  // Account number after common labels such as "ending", "account", or "to".
  const accountMatch = text.match(/\b(?:ending|account(?:\s+number)?|to)\s+(?:no\.?\s*)?([0-9]{3,16})\b/i);
  if (accountMatch) {
    const valueStart = accountMatch.index + accountMatch[0].lastIndexOf(accountMatch[1]);
    addMatch(valueStart, valueStart + accountMatch[1].length, "account");
  }

  // Debit merchant: the text after "purchase at" up to the amount/date clause.
  if (type === "Debit") {
    const merchantMatch = text.match(
      /\b(?:purchase|payment|transaction)\s+at\s+(.+?)(?=\s+(?:for|on|using|with|has|was)\b)/i
    );
    if (merchantMatch) {
      const valueStart = merchantMatch.index + merchantMatch[0].indexOf(merchantMatch[1]);
      addMatch(valueStart, valueStart + merchantMatch[1].length, "merchant");
    }
  }

  // Credit merchant: text after the time's following "at".
  if (type === "Credit" && timeMatch) {
    const afterTime = timeMatch.index + timeMatch[0].length;
    const marker = text.toLowerCase().indexOf(" at ", afterTime);
    if (marker >= 0) {
      const valueStart = marker + 4;
      addMatch(valueStart, text.length, "merchant");
    }
  }

  // Discard overlapping guesses and replace from right to left to preserve offsets.
  const accepted = [];
  for (const item of replacements.sort((a, b) => a.start - b.start)) {
    const overlaps = accepted.some(
      (existing) => item.start < existing.end && item.end > existing.start
    );
    if (!overlaps) accepted.push(item);
  }

  let result = text;
  for (const item of accepted.sort((a, b) => b.start - a.start)) {
    result =
      result.slice(0, item.start) +
      `{${item.field}}` +
      result.slice(item.end);
  }

  return result;
}