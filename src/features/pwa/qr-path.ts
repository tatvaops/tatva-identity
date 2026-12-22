import QRCode from "qrcode";

/** Modules of white space around the code: the standard quiet zone, so a gate phone finds it at a distance. */
export const QR_QUIET_ZONE = 4;

export type QrModel = {
  /** Width and height in modules, quiet zone included: the SVG viewBox. */
  size: number;
  /** One SVG path for every dark module, each row's runs merged into rectangles. */
  path: string;
};

/**
 * SVG path data for a square matrix of modules. Pure, so it can be tested
 * without a QR encoder: `isDark(row, column)` says which modules are dark.
 */
export function qrPathData(count: number, isDark: (row: number, column: number) => boolean, margin: number = QR_QUIET_ZONE): string {
  const parts: string[] = [];
  for (let row = 0; row < count; row += 1) {
    let column = 0;
    while (column < count) {
      if (!isDark(row, column)) {
        column += 1;
        continue;
      }
      const start = column;
      while (column < count && isDark(row, column)) column += 1;
      parts.push(`M${start + margin} ${row + margin}h${column - start}v1h-${column - start}z`);
    }
  }
  return parts.join("");
}

/**
 * The QR code for `text` with the same encoder the passport and job share
 * sheets use (the qrcode package), drawn as React SVG rather than injected
 * markup. Error correction M, like the printed passport QR. Null if the text
 * cannot be encoded.
 */
export function qrModel(text: string): QrModel | null {
  try {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
    return {
      size: modules.size + QR_QUIET_ZONE * 2,
      path: qrPathData(modules.size, (row, column) => modules.get(row, column) === 1),
    };
  } catch {
    return null;
  }
}
