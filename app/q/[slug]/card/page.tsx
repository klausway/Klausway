import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Globe, Mail, MapPin, Phone, Smartphone, UserPlus } from "lucide-react";
import { Logo } from "@/components/logo";
import { qrVCardPath, vCardDisplayName, type VCard } from "@/lib/qr";
import { getActiveVCard } from "@/lib/qr-data";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const card = await getActiveVCard((await params).slug);
  return {
    title: card ? vCardDisplayName(card) : "Contact",
    robots: { index: false, follow: false },
  };
}

function contactRows(card: VCard) {
  const rows: { icon: typeof Phone; label: string; value: string; href: string }[] = [];
  if (card.mobile) {
    rows.push({ icon: Smartphone, label: "Mobile", value: card.mobile, href: `tel:${card.mobile.replace(/[^\d+]/g, "")}` });
  }
  if (card.phone) {
    rows.push({ icon: Phone, label: "Office", value: card.phone, href: `tel:${card.phone.replace(/[^\d+]/g, "")}` });
  }
  if (card.email) {
    rows.push({ icon: Mail, label: "Email", value: card.email, href: `mailto:${card.email}` });
  }
  if (card.website) {
    rows.push({ icon: Globe, label: "Website", value: card.website.replace(/^https?:\/\//, "").replace(/\/$/, ""), href: card.website });
  }
  if (card.address) {
    rows.push({ icon: MapPin, label: "Address", value: card.address, href: `https://maps.google.com/?q=${encodeURIComponent(card.address)}` });
  }
  return rows;
}

export default async function VCardPage({ params }: PageProps) {
  const { slug } = await params;
  const card = await getActiveVCard(slug);
  if (!card) notFound();

  const name = vCardDisplayName(card);
  const subtitle = [card.title, card.organization].filter(Boolean).join(" · ");
  const firstLetter = (value: string) => value.match(/\p{L}/u)?.[0] ?? "";
  const initials = (
    card.firstName || card.lastName
      ? firstLetter(card.firstName) + firstLetter(card.lastName)
      : firstLetter(card.organization)
  ).toUpperCase();

  return (
    <div className="flex min-h-screen items-start justify-center bg-background px-5 py-10 sm:items-center">
      <div className="w-full max-w-sm">
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-xl shadow-black/5">
          <div className="bg-ink px-6 pb-14 pt-6">
            <Logo height={32} showText textClassName="font-display text-base font-bold text-ink-foreground" />
          </div>
          <div className="-mt-10 px-6 pb-6">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-card bg-gradient-to-br from-brand-500 to-indigo-600 font-display text-2xl font-bold text-white">
              {initials}
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight">{name}</h1>
            {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}

            <a
              href={qrVCardPath(slug)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700"
            >
              <UserPlus className="h-4 w-4" />
              Save contact
            </a>

            <ul className="mt-6 divide-y divide-border">
              {contactRows(card).map((row) => (
                <li key={row.label}>
                  <a href={row.href} className="flex items-center gap-3 py-3 transition hover:text-brand-700">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-700">
                      <row.icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        {row.label}
                      </span>
                      <span className="block truncate text-sm font-medium">{row.value}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>

            {card.note ? (
              <p className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-sm text-muted-foreground">{card.note}</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
