import { NextResponse } from "next/server";
import { listFieldNotes } from "@/lib/data/site-journals";
import { addFieldNoteAction } from "@/lib/actions/site-journals";
import { isUuid } from "@/lib/domain/messaging-rules";
import { requireSignedInResponse } from "@/app/api/site-journals/guard";
import { readJsonBody } from "@/app/api/site-journals/http";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; entryId: string }> }) {
  const { entryId } = await params;
  if (!isUuid(entryId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const notes = await listFieldNotes(entryId);
  if (notes.meta.error) return NextResponse.json({ error: notes.meta.error }, { status: 503 });
  return NextResponse.json({ notes: notes.data });
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string; entryId: string }> }) {
  const { slug, entryId } = await params;
  const denied = await requireSignedInResponse(request, { json: true });
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const result = await addFieldNoteAction(slug, entryId, body.body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const notes = await listFieldNotes(entryId);
  if (notes.meta.error) return NextResponse.json({ error: notes.meta.error }, { status: 503 });
  return NextResponse.json({ notes: notes.data }, { status: 201 });
}
