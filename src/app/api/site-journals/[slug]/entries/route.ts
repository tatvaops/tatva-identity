import { NextResponse } from "next/server";
import { addSiteJournalEntryAction } from "@/lib/actions/site-journals";
import { getSiteJournalBySlug } from "@/lib/data/site-journals";
import { requireSignedInResponse } from "@/app/api/site-journals/guard";
import { readJsonBody } from "@/app/api/site-journals/http";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const denied = await requireSignedInResponse(request, { json: true });
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const result = await addSiteJournalEntryAction(slug, body.body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const journal = await getSiteJournalBySlug(slug, true);
  if (journal.meta.error) return NextResponse.json({ error: journal.meta.error }, { status: 503 });
  if (!journal.data) return NextResponse.json({ error: "Journal could not be loaded after adding the entry." }, { status: 500 });
  return NextResponse.json({ journal: journal.data }, { status: 201 });
}
