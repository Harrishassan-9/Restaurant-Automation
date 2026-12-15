import "server-only";
import QRCode from "qrcode";
import { publicEnv } from "@/lib/env";

/** Public guest URL printed in a branch's QR code. */
export function guestUrl(publicCode: string): string {
  return new URL(`/r/${publicCode}`, publicEnv().NEXT_PUBLIC_APP_URL).toString();
}

/** Crisp, scalable SVG QR (high error correction so it survives a logo or a coffee stain). */
export async function qrSvg(text: string, color = "#17140f"): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 0,
    color: { dark: color, light: "#00000000" },
  });
}

/** Table QR: the branch's guest page, pinned to a table so orders know where to go. */
export function tableUrl(branchCode: string, tableCode: string): string {
  const url = new URL(guestUrl(branchCode));
  url.searchParams.set("t", tableCode);
  return url.toString();
}
