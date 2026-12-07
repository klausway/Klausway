import { NextResponse } from "next/server";
import { buildVCardFile, vCardFilename } from "@/lib/qr";
import { getActiveVCard } from "@/lib/qr-data";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const card = await getActiveVCard(slug);
  if (!card) return NextResponse.redirect(new URL("/", request.url), 302);

  return new NextResponse(buildVCardFile(card), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${vCardFilename(card)}"`,
      "Cache-Control": "no-store",
    },
  });
}
