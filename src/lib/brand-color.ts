/*
 * The loyalty card's colour, taken from the restaurant's logo.
 * Shared by the browser (reads the logo's pixels) and the server (validates
 * and darkens the colour so white text on the card stays readable).
 */

export const DEFAULT_BRAND_COLOR = "#0B8A5E";
const HEX = /^#[0-9a-f]{6}$/i;

type Rgb = [number, number, number];

const toHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const fromHex = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

function luminance([r, g, b]: Rgb) {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Contrast of white text on this colour (WCAG ratio). */
const whiteContrast = (rgb: Rgb) => 1.05 / (luminance(rgb) + 0.05);

/**
 * A valid brand colour that white text reads on (contrast ≥ 4.5): light logo
 * colours (yellow, sky blue) are darkened step by step, keeping their hue.
 * Returns null for anything that isn't `#RRGGBB`.
 */
export function readableBrandColor(hex: string): string | null {
  if (!HEX.test(hex)) return null;
  let rgb = fromHex(hex);
  for (let i = 0; i < 20 && whiteContrast(rgb) < 4.5; i++) rgb = rgb.map((v) => v * 0.9) as Rgb;
  return toHex(rgb);
}

/**
 * Most common colourful pixel group in RGBA data. Skips transparent, near-white,
 * near-black and grey pixels (backgrounds and outlines), so a black-and-white
 * logo returns null and keeps the default colour.
 */
export function dominantColor(data: Uint8ClampedArray): string | null {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    if (a < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 30 || min > 230 || max - min < 40) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n++;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const b of buckets.values()) if (!best || b.n > best.n) best = b;
  // Ignore a few stray pixels: the colour has to cover a real part of the logo.
  if (!best || best.n < data.length / 4 / 50) return null;
  return toHex([best.r / best.n, best.g / best.n, best.b / best.n]);
}

/** Browser only: the logo's main colour, or null if it has none (or can't be read). */
export async function logoColor(image: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(image);
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, 64, 64);
    bitmap.close();
    return dominantColor(ctx.getImageData(0, 0, 64, 64).data);
  } catch {
    return null;
  }
}
