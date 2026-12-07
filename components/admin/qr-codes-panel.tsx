"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Contact, Copy, Download, Link2, Pencil, Plus, Trash2, WifiOff } from "lucide-react";
import { AdminButton, AdminField, AdminTextarea, EmptyState } from "@/components/admin/admin-ui";
import { apiUrl } from "@/lib/api-path";
import {
  buildVCardFile,
  emptyVCard,
  qrShortUrl,
  readVCard,
  vCardDisplayName,
  type QrType,
  type VCard,
} from "@/lib/qr";
import { cn } from "@/lib/utils";

type QrRecord = {
  id: string;
  slug: string;
  name: string;
  destination: string;
  active: boolean;
  scanCount: number;
  lastScannedAt: string | null;
  createdAt: string;
};

type QrDraft = {
  id?: string;
  type: QrType;
  slug: string;
  name: string;
  destination: string;
  vcard: VCard;
  active: boolean;
};

const DEFAULT_LINK_DESTINATION = "/contact/?utm_source=qr&utm_medium=print&utm_campaign=";

const emptyDraft = (): QrDraft => ({
  type: "link",
  slug: "",
  name: "",
  destination: DEFAULT_LINK_DESTINATION,
  vcard: emptyVCard(),
  active: true,
});

function draftFromRecord(code: QrRecord): QrDraft {
  const vcard = readVCard(code.destination);
  return {
    id: code.id,
    type: vcard ? "vcard" : "link",
    slug: code.slug,
    name: code.name,
    destination: vcard ? DEFAULT_LINK_DESTINATION : code.destination,
    vcard: vcard ?? emptyVCard(),
    active: code.active,
  };
}

function destinationLabel(code: QrRecord) {
  const card = readVCard(code.destination);
  if (!card) return `→ ${code.destination}`;
  const summary = [vCardDisplayName(card), card.mobile || card.phone, card.email].filter(Boolean);
  return `vCard → ${summary.join(" · ")}`;
}

const VCARD_FORM: { field: keyof VCard; label: string; type?: string; placeholder?: string }[] = [
  { field: "firstName", label: "First name" },
  { field: "lastName", label: "Last name" },
  { field: "title", label: "Job title", placeholder: "Co-Founder & CEO" },
  { field: "organization", label: "Company" },
  { field: "mobile", label: "Mobile", type: "tel", placeholder: "+1 860 555 0123" },
  { field: "phone", label: "Office phone", type: "tel", placeholder: "(860) 400-0758" },
  { field: "email", label: "Email", type: "email" },
  { field: "website", label: "Website", type: "url" },
];

const QR_OPTIONS = { margin: 2, errorCorrectionLevel: "M" as const };

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

function triggerDownload(href: string, filename: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
}

async function downloadPng(content: string, filename: string) {
  const dataUrl = await QRCode.toDataURL(content, { ...QR_OPTIONS, width: 1024 });
  triggerDownload(dataUrl, `${filename}.png`);
}

async function downloadSvg(content: string, filename: string) {
  const svg = await QRCode.toString(content, { ...QR_OPTIONS, type: "svg" });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  triggerDownload(url, `${filename}.svg`);
  URL.revokeObjectURL(url);
}

function QrPreview({ slug, className }: { slug: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setSrc(null);
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(qrShortUrl(slug), { ...QR_OPTIONS, width: 320 }).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div
      className={cn(
        "flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-black/10 bg-white",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`QR code for ${qrShortUrl(slug)}`} className="h-full w-full" />
      ) : (
        <span className="px-3 text-center text-xs text-muted-foreground">
          QR code appears after you save
        </span>
      )}
    </div>
  );
}

export function QrCodesPanel({
  token,
  notify,
}: {
  token: string;
  notify: (message: string, type?: "info" | "error") => void;
}) {
  const [codes, setCodes] = useState<QrRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<QrDraft | null>(null);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl("/api/admin/qr"), { headers: authHeaders(token) });
      if (!res.ok) throw new Error("Failed to load QR codes.");
      setCodes((await res.json()) as QrRecord[]);
    } catch (error) {
      notifyRef.current(
        error instanceof Error ? error.message : "Failed to load QR codes.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const res = await fetch(
      apiUrl(draft.id ? `/api/admin/qr/${draft.id}` : "/api/admin/qr"),
      {
        method: draft.id ? "PUT" : "POST",
        headers: authHeaders(token),
        body: JSON.stringify(draft),
      },
    );
    const payload = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(payload.error ?? "Failed to save QR code.", "error");
      return;
    }
    setDraft(null);
    notify("QR code saved.");
    await load();
  }

  async function remove(code: QrRecord) {
    if (!confirm(`Delete QR code "${code.slug}"? Printed copies will send people to the home page.`)) {
      return;
    }
    const res = await fetch(apiUrl(`/api/admin/qr/${code.id}`), {
      method: "DELETE",
      headers: authHeaders(token),
    });
    if (!res.ok) {
      notify("Failed to delete QR code.", "error");
      return;
    }
    notify("QR code deleted.");
    await load();
  }

  async function copyLink(slug: string) {
    await navigator.clipboard.writeText(qrShortUrl(slug));
    notify("Short link copied.");
  }

  const editingExisting = Boolean(draft?.id);
  const originalSlug = codes.find((c) => c.id === draft?.id)?.slug;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">QR Codes</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Dynamic QR codes for links and vCard contacts — the printed code stays the same,
            change where it goes or the contact details any time.
          </p>
        </div>
        {!draft ? (
          <AdminButton onClick={() => setDraft(emptyDraft())}>
            <Plus className="h-4 w-4" />
            New QR code
          </AdminButton>
        ) : null}
      </div>

      {draft ? (
        <form
          onSubmit={save}
          className="grid gap-6 rounded-2xl border border-black/10 bg-black/[0.02] p-5 md:grid-cols-[minmax(0,1fr)_220px]"
        >
          <div className="space-y-4">
            <div className="inline-flex rounded-xl border border-black/10 bg-background p-1">
              {(
                [
                  { type: "link", label: "Link", icon: Link2 },
                  { type: "vcard", label: "vCard contact", icon: Contact },
                ] as const
              ).map((option) => (
                <button
                  key={option.type}
                  type="button"
                  onClick={() => setDraft({ ...draft, type: option.type })}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    draft.type === option.type
                      ? "bg-brand-600 text-white"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <option.icon className="h-4 w-4" />
                  {option.label}
                </button>
              ))}
            </div>
            <AdminField
              label={draft.type === "vcard" ? "Name (optional)" : "Name"}
              hint={
                draft.type === "vcard"
                  ? "Internal label — leave blank to use the contact’s name"
                  : "Internal label, e.g. Trade show flyer"
              }
              required={draft.type !== "vcard"}
              value={draft.name}
              onChange={(v) => setDraft({ ...draft, name: v })}
            />
            <AdminField
              label={editingExisting ? "Slug" : "Slug (optional)"}
              hint={
                draft.slug
                  ? `Short link: ${qrShortUrl(draft.slug)}`
                  : "Leave blank and we’ll create one from the name when you save"
              }
              required={editingExisting}
              value={draft.slug}
              onChange={(v) => setDraft({ ...draft, slug: v.toLowerCase() })}
              placeholder={editingExisting ? "contact" : "auto"}
            />
            {editingExisting && originalSlug && draft.slug !== originalSlug ? (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
                Changing the slug changes the QR image. Codes already printed with
                “{originalSlug}” will stop working.
              </p>
            ) : null}
            {draft.type === "vcard" ? (
              <div className="space-y-4 rounded-xl border border-black/10 bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">
                  Scanning opens the phone’s Add to Contacts screen with these details. Edit them
                  any time — printed codes pick up the change.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {VCARD_FORM.map((input) => (
                    <AdminField
                      key={input.field}
                      label={input.label}
                      type={input.type}
                      required={false}
                      placeholder={input.placeholder}
                      value={draft.vcard[input.field]}
                      onChange={(v) =>
                        setDraft({ ...draft, vcard: { ...draft.vcard, [input.field]: v } })
                      }
                    />
                  ))}
                </div>
                <AdminField
                  label="Address"
                  required={false}
                  placeholder="29 Northridge Drive, North Windham, CT 06256"
                  value={draft.vcard.address}
                  onChange={(v) => setDraft({ ...draft, vcard: { ...draft.vcard, address: v } })}
                />
                <AdminTextarea
                  label="Note"
                  rows={2}
                  value={draft.vcard.note}
                  onChange={(v) => setDraft({ ...draft, vcard: { ...draft.vcard, note: v } })}
                />
              </div>
            ) : (
              <AdminField
                label="Destination"
                hint="Site path like /contact/?utm_source=qr… or a full https:// URL"
                value={draft.destination}
                onChange={(v) => setDraft({ ...draft, destination: v })}
              />
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                className="accent-brand-600"
              />
              Active — when off, scans go to the home page
            </label>
            <div className="flex gap-3">
              <AdminButton type="submit">Save QR code</AdminButton>
              <AdminButton type="button" variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </AdminButton>
            </div>
          </div>
          <QrPreview slug={draft.slug} />
        </form>
      ) : null}

      {loading && codes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Loading QR codes…</p>
      ) : null}

      {!loading && codes.length === 0 && !draft ? (
        <EmptyState
          title="No QR codes yet"
          description="Create a QR code, download it for print, and change its destination later without reprinting."
          action={
            <AdminButton onClick={() => setDraft(emptyDraft())}>
              <Plus className="h-4 w-4" />
              New QR code
            </AdminButton>
          }
        />
      ) : null}

      <ul className="space-y-3">
        {codes.map((code) => {
          const card = readVCard(code.destination);
          return (
            <li
              key={code.id}
              className="flex flex-col gap-4 rounded-2xl border border-black/10 bg-card/40 p-4 sm:flex-row sm:items-center"
            >
              <QrPreview slug={code.slug} className="w-28 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{code.name}</p>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                      code.active
                        ? "bg-lime-500/15 text-lime-700"
                        : "bg-black/[0.05] text-muted-foreground",
                    )}
                  >
                    {code.active ? "Active" : "Paused"}
                  </span>
                </div>
                <p className="truncate font-mono text-xs text-brand-700">{qrShortUrl(code.slug)}</p>
                <p className="truncate text-xs text-muted-foreground">{destinationLabel(code)}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold tabular-nums text-foreground">{code.scanCount}</span>{" "}
                  scans
                  {code.lastScannedAt
                    ? ` · last ${new Date(code.lastScannedAt).toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                <AdminButton
                  variant="secondary"
                  className="px-3 py-2 text-xs"
                  onClick={() => void downloadPng(qrShortUrl(code.slug), `klausway-qr-${code.slug}`)}
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </AdminButton>
                <AdminButton
                  variant="secondary"
                  className="px-3 py-2 text-xs"
                  onClick={() => void downloadSvg(qrShortUrl(code.slug), `klausway-qr-${code.slug}`)}
                >
                  <Download className="h-3.5 w-3.5" />
                  SVG
                </AdminButton>
                {card ? (
                  <>
                    <AdminButton
                      variant="secondary"
                      className="px-3 py-2 text-xs"
                      title="Contact details inside the QR — no website. Can't be edited after printing."
                      onClick={() => void downloadPng(buildVCardFile(card), `klausway-vcard-${code.slug}-offline`)}
                    >
                      <WifiOff className="h-3.5 w-3.5" />
                      Offline PNG
                    </AdminButton>
                    <AdminButton
                      variant="secondary"
                      className="px-3 py-2 text-xs"
                      title="Contact details inside the QR — no website. Can't be edited after printing."
                      onClick={() => void downloadSvg(buildVCardFile(card), `klausway-vcard-${code.slug}-offline`)}
                    >
                      <WifiOff className="h-3.5 w-3.5" />
                      Offline SVG
                    </AdminButton>
                  </>
                ) : null}
                <AdminButton variant="secondary" className="px-3 py-2 text-xs" onClick={() => void copyLink(code.slug)}>
                  <Copy className="h-3.5 w-3.5" />
                  Link
                </AdminButton>
                <AdminButton
                  variant="secondary"
                  className="px-3 py-2 text-xs"
                  onClick={() => setDraft(draftFromRecord(code))}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </AdminButton>
                <AdminButton variant="danger" className="px-2 py-2" onClick={() => void remove(code)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </AdminButton>
              </div>
            </li>
            );
        })}
      </ul>
    </div>
  );
}
