import { db } from "@/lib/db";
import { readVCard, type VCard } from "@/lib/qr";

export async function getActiveVCard(slug: string): Promise<VCard | null> {
  try {
    const code = await db.qrCode.findUnique({ where: { slug } });
    if (!code?.active) return null;
    return readVCard(code.destination);
  } catch (error) {
    console.error("[qr vcard]", error);
    return null;
  }
}
