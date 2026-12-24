import {
  extractSmsAccountEnding,
  extractSmsAccountReference,
  extractSmsAmount,
  extractSmsDate,
  extractSmsMerchant,
} from "./sms-extract";

export function transactionDate(item) {
  return item?.tx_date || extractSmsDate(item?.raw_sms || "");
}

export function transactionAmount(item) {
  if (item?.amount != null && Number.isFinite(Number(item.amount))) return Number(item.amount);
  return extractSmsAmount(item?.raw_sms || "", null);
}

export function transactionDescription(item) {
  const rawSms = String(item?.raw_sms || "").trim();
  const merchant = String(item?.merchant || "").trim();
  if (merchant && merchant !== rawSms && !merchant.startsWith("Manual entry:")) return merchant;

  const inferredMerchant = extractSmsMerchant(rawSms);
  if (inferredMerchant) return inferredMerchant;

  switch (item?.type) {
    case "Review": return "Bank message needs review";
    case "Credit": return "Credit received";
    case "Debit": return "Card purchase";
    case "Withdrawal": return "ATM withdrawal";
    case "Transfer": return "Account transfer";
    default: return "Transaction";
  }
}

export function transactionAccountLabel(item) {
  const rawSms = item?.raw_sms || "";
  const digits = String(item?.account || extractSmsAccountEnding(rawSms) || "").replace(/\D/g, "");
  if (!digits) return "";
  const referenceKind = extractSmsAccountReference(rawSms)?.kind;
  const kind = referenceKind === "account" || (!referenceKind && item?.type === "Credit") ? "Account" : "Card";
  return `${kind} ending ${digits.slice(-4)}`;
}

export function hasOriginalBankSms(item) {
  const rawSms = String(item?.raw_sms || "").trim();
  return Boolean(rawSms && !rawSms.startsWith("Manual entry:"));
}
