import QRCode from "qrcode";
import { PassportQrDownload } from "@/components/identity/passport-qr-download";

export async function PassportQr({ url }: { url: string }) {
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 1,
    width: 176,
    color: { dark: "#111827", light: "#ffffff" },
    errorCorrectionLevel: "M",
  });
  const labelled = svg.replace("<svg", '<svg aria-hidden="true"');
  return (
    <div>
      <div
        className="size-40 overflow-hidden rounded-lg border border-border bg-white p-1.5 sm:size-44 sm:p-2 [&_svg]:h-full [&_svg]:w-full"
        aria-label="QR code for this professional passport"
      >
        <div aria-hidden dangerouslySetInnerHTML={{ __html: labelled }} />
      </div>
      <PassportQrDownload svg={labelled} />
    </div>
  );
}
