const SUPPRESSED_MARKETING_EMAILS = new Set(["ronnytoledo33@gmail.com"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeMarketingEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function isSuppressedMarketingEmail(value) {
  return SUPPRESSED_MARKETING_EMAILS.has(normalizeMarketingEmail(value));
}

export function filterConfirmedMarketingEmails(emails) {
  const unique = new Set();
  for (const value of emails ?? []) {
    const email = normalizeMarketingEmail(value);
    if (
      email &&
      EMAIL_PATTERN.test(email) &&
      !isSuppressedMarketingEmail(email)
    ) {
      unique.add(email);
    }
  }
  return [...unique];
}

export function filterConfirmedBuyerEmails(confirmedEmails, buyerEmails) {
  const buyers = new Set(filterConfirmedMarketingEmails(buyerEmails));
  return filterConfirmedMarketingEmails(confirmedEmails).filter((email) =>
    buyers.has(email),
  );
}
