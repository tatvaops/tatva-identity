/**
 * Badge URLs end in ".svg" (/badge/person/asha-rao.svg): hosts that go by the
 * file extension treat them as images, and the session proxy skips image
 * paths, so a badge is never redirected or tied to a visitor's session. The
 * bare form keeps working for badges placed before the suffix existed.
 */
export function stripBadgeExtension(key: string): string {
  return key.length > 4 && key.toLowerCase().endsWith(".svg") ? key.slice(0, -4) : key;
}
