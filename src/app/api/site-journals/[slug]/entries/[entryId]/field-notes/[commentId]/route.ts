import { NextResponse } from "next/server";
import { deleteFieldNoteAction } from "@/lib/actions/site-journals";
import { requireSignedInResponse } from "@/app/api/site-journals/guard";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ slug: string; entryId: string; commentId: string }> },
) {
  const { slug, entryId, commentId } = await params;
  const denied = await requireSignedInResponse(request);
  if (denied) return denied;
  const result = await deleteFieldNoteAction(slug, entryId, commentId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
