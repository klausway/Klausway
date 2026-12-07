import { getSiteUrl } from "@/lib/seo";

export const QR_PATH_PREFIX = "/q";

/** Codes that must keep resolving even if the DB row is missing — they may already be printed. */
export const defaultQrCodes = [
  {
    slug: "contact",
    name: "Contact page",
    destination:
      "/contact/?utm_source=qr&utm_medium=print&utm_campaign=contact",
  },
] as const;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Public short URL encoded in the QR image. */
export function qrShortUrl(slug: string) {
  return `${getSiteUrl()}${QR_PATH_PREFIX}/${slug}/`;
}

export function qrCardPath(slug: string) {
  return `${QR_PATH_PREFIX}/${slug}/card/`;
}

export function qrVCardPath(slug: string) {
  return `${QR_PATH_PREFIX}/${slug}/vcf/`;
}

export type QrType = "link" | "vcard";

export type VCard = {
  firstName: string;
  lastName: string;
  organization: string;
  title: string;
  mobile: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  note: string;
};

export const VCARD_FIELDS = [
  "firstName",
  "lastName",
  "organization",
  "title",
  "mobile",
  "phone",
  "email",
  "website",
  "address",
  "note",
] as const satisfies readonly (keyof VCard)[];

export function emptyVCard(): VCard {
  return {
    firstName: "",
    lastName: "",
    organization: "Klaus Way Technology",
    title: "",
    mobile: "",
    phone: "",
    email: "",
    website: getSiteUrl(),
    address: "",
    note: "",
  };
}

/** vCard codes live in the `destination` column as `vcard:` + JSON, so no schema change is needed. */
const VCARD_PREFIX = "vcard:";

export function isVCardDestination(destination: string) {
  return destination.startsWith(VCARD_PREFIX);
}

export function readVCard(destination: string): VCard | null {
  if (!isVCardDestination(destination)) return null;
  try {
    const raw = JSON.parse(destination.slice(VCARD_PREFIX.length)) as Record<string, unknown>;
    return normalizeVCard(raw);
  } catch {
    return null;
  }
}

function normalizeVCard(raw: Record<string, unknown>): VCard {
  const card = emptyVCard();
  for (const field of VCARD_FIELDS) {
    card[field] = String(raw[field] ?? "").trim();
  }
  return card;
}

export function vCardDisplayName(card: VCard) {
  return [card.firstName, card.lastName].filter(Boolean).join(" ") || card.organization;
}

function escapeVCardText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

/** vCard 3.0 — the version both iOS and Android Contacts import reliably. */
export function buildVCardFile(card: VCard) {
  const e = escapeVCardText;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${e(card.lastName)};${e(card.firstName)};;;`,
    `FN:${e(vCardDisplayName(card))}`,
  ];
  if (card.organization) lines.push(`ORG:${e(card.organization)}`);
  if (card.title) lines.push(`TITLE:${e(card.title)}`);
  if (card.mobile) lines.push(`TEL;TYPE=CELL:${e(card.mobile)}`);
  if (card.phone) lines.push(`TEL;TYPE=WORK,VOICE:${e(card.phone)}`);
  if (card.email) lines.push(`EMAIL;TYPE=INTERNET,WORK:${e(card.email)}`);
  if (card.website) lines.push(`URL:${e(card.website)}`);
  if (card.address) lines.push(`ADR;TYPE=WORK:;;${e(card.address)};;;;`);
  if (card.note) lines.push(`NOTE:${e(card.note)}`);
  lines.push("END:VCARD");
  return `${lines.join("\r\n")}\r\n`;
}

export function vCardFilename(card: VCard) {
  const base = vCardDisplayName(card)
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return `${base || "contact"}.vcf`;
}

export type QrInput = {
  slug: string;
  name: string;
  destination: string;
  active: boolean;
};

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
}

/** An empty `slug` in the result means "generate one" — only allowed when `slugOptional` is set. */
export function parseQrInput(
  body: Record<string, unknown>,
  { slugOptional = false } = {},
): { data: QrInput } | { error: string } {
  const slug = String(body.slug ?? "").trim().toLowerCase();
  let name = String(body.name ?? "").trim();

  if (slug || !slugOptional) {
    if (!SLUG_PATTERN.test(slug) || slug.length > 64) {
      return { error: "Slug may only contain lowercase letters, numbers, and dashes." };
    }
  }

  let destination: string;
  if (body.type === "vcard") {
    const card = normalizeVCard((body.vcard ?? {}) as Record<string, unknown>);
    name ||= vCardDisplayName(card);
    if (!card.firstName && !card.lastName && !card.organization) {
      return { error: "A contact needs a first name, last name, or company." };
    }
    if (!card.mobile && !card.phone && !card.email) {
      return { error: "Add at least a phone number or email so the contact is useful." };
    }
    if (card.website && !isValidUrl(card.website)) {
      return { error: "Website must be a full https:// URL." };
    }
    destination = `${VCARD_PREFIX}${JSON.stringify(card)}`;
  } else {
    destination = String(body.destination ?? "").trim();
    if (!isValidDestination(destination)) {
      return { error: "Destination must be a site path like /contact/ or a full https:// URL." };
    }
  }
  if (!name) return { error: "Name is required." };

  return {
    data: { slug, name, destination, active: body.active !== false },
  };
}

function isValidUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function isValidDestination(value: string) {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  return isValidUrl(value);
}
