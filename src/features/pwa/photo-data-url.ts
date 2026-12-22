/**
 * A small square JPEG of the passport photo, as a data URL to keep with the
 * saved card (about 10 KB). The photo is read through this site's own image
 * optimiser first, which keeps the canvas readable whatever the storage
 * host's CORS rules are, then straight from its public URL. If neither works
 * the card is saved without a photo and shows the monogram.
 */

const PHOTO_SIZE = 160;
/** Widths the image optimiser serves by default; 256 is the smallest at or above twice the drawn size. */
const OPTIMISED_WIDTH = 256;
const LOAD_TIMEOUT_MS = 8000;

function optimisedUrl(src: string): string {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${OPTIMISED_WIDTH}&q=75`;
}

function drawSquare(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    const timer = window.setTimeout(() => finish(null), LOAD_TIMEOUT_MS);
    function finish(value: string | null) {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(value);
    }
    image.onload = () => {
      try {
        const side = Math.min(image.naturalWidth, image.naturalHeight);
        if (!side) return finish(null);
        const canvas = document.createElement("canvas");
        canvas.width = PHOTO_SIZE;
        canvas.height = PHOTO_SIZE;
        const context = canvas.getContext("2d");
        if (!context) return finish(null);
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
        // Centre crop to a square, like the avatar frames on the site.
        const sx = (image.naturalWidth - side) / 2;
        const sy = (image.naturalHeight - side) / 2;
        context.drawImage(image, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
        finish(canvas.toDataURL("image/jpeg", 0.8));
      } catch {
        // A canvas tainted by a photo without CORS headers cannot be read.
        finish(null);
      }
    };
    image.onerror = () => finish(null);
    image.src = url;
  });
}

export async function photoDataUrl(src: string | null): Promise<string | null> {
  if (!src) return null;
  return (await drawSquare(optimisedUrl(src))) ?? (await drawSquare(src));
}
