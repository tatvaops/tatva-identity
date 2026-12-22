export type GalleryItem = {
  id: string;
  src: string;
  caption: string | null;
  kind: "photo" | "before" | "after";
};

/** Cover first, then project media, without showing the same file twice. */
export function buildProjectGallery(
  cover: string | null,
  media: { id: string; storagePath: string; caption: string | null; kind: GalleryItem["kind"] }[],
): GalleryItem[] {
  const items: GalleryItem[] = [];
  const seen = new Set<string>();
  if (cover && cover.trim()) {
    items.push({ id: "cover", src: cover, caption: null, kind: "photo" });
    seen.add(cover);
  }
  for (const item of media) {
    if (!item.storagePath || seen.has(item.storagePath)) continue;
    seen.add(item.storagePath);
    items.push({ id: item.id, src: item.storagePath, caption: item.caption, kind: item.kind });
  }
  return items;
}

/** Wrap an index into [0, length). */
export function wrapIndex(index: number, length: number) {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}
