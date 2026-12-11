/**
 * Detects common Nigerian/global email domain typos (e.g. `gmail.con`, `gamil.com`, `yahoo.con`)
 * before submitting so users do not miss their free migration report due to a mistyped email address.
 */
const DOMAIN_CORRECTIONS: Record<string, string> = {
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gmail.cmo": "gmail.com",
  "gmail.cpm": "gmail.com",
  "gmail.comm": "gmail.com",
  "gmail.com.ng": "gmail.com",
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmaol.com": "gmail.com",
  "googlemail.con": "gmail.com",
  "yahoo.con": "yahoo.com",
  "yahoo.cm": "yahoo.com",
  "yahoo.cmo": "yahoo.com",
  "yahoo.cpm": "yahoo.com",
  "yaho.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "yahho.com": "yahoo.com",
  "hotmail.con": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "outlook.con": "outlook.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "icloud.con": "icloud.com",
  "iclould.com": "icloud.com",
  "icoud.com": "icloud.com",
  "live.con": "live.com",
  "protonmail.con": "protonmail.com",
};

const TYPO_TLD_RE = /\.(con|cpm|cmo|comm|ocm)$/i;

export function suggestEmailCorrection(rawEmail: string): string | null {
  const trimmed = rawEmail.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (!domain) return null;

  if (DOMAIN_CORRECTIONS[domain]) {
    return `${local}@${DOMAIN_CORRECTIONS[domain]}`;
  }
  if (TYPO_TLD_RE.test(domain)) {
    return `${local}@${domain.replace(TYPO_TLD_RE, ".com")}`;
  }
  return null;
}

export function hasBlockedTypoTld(rawEmail: string): boolean {
  const trimmed = rawEmail.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return false;
  return TYPO_TLD_RE.test(trimmed.slice(at + 1));
}
