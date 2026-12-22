import { Suspense } from "react";
import { EmbedNotice } from "./embed-notice";
import { EmbedNotFoundNotice } from "./embed-not-found-notice";
import { EMBED_NOT_FOUND } from "./embed-theme";

/** Follows ?theme=dark like the card; neutral (fits light and dark pages) until the URL is read. */
export default function EmbedNotFound() {
  return (
    <Suspense fallback={<EmbedNotice {...EMBED_NOT_FOUND} theme="neutral" />}>
      <EmbedNotFoundNotice />
    </Suspense>
  );
}
