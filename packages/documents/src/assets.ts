const signature = [137, 80, 78, 71, 13, 10, 26, 10];
export function pngDimensions(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.length < 33 || !signature.every((value, index) => bytes[index] === value) || String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR") throw new Error("Chart asset must contain valid PNG bytes");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16), height = view.getUint32(20); validateDimensions(width, height);
  return { width, height };
}
export function validateDimensions(width: number, height: number): void {
  if (![width, height].every(value => Number.isFinite(value) && value > 0 && value <= 16384)) throw new Error("Chart dimensions must be positive and at most 16384 pixels");
}
export function checkSvg(svg: string): void {
  if (!/<svg[\s>]/i.test(svg) || /<!DOCTYPE|<!ENTITY|<script|<foreignObject|\bon\w+\s*=|(?:href|src)\s*=|url\s*\(/i.test(svg)) throw new Error("SVG must be self-contained with no scripts, event handlers, external resources or foreignObject");
}
/** Rasterize a self-contained SVG without network requests. Inject your own rasterizer for edge runtimes. */
export async function svgToPng(svg: string, width = 960, height = 540): Promise<Uint8Array> {
  checkSvg(svg); validateDimensions(width, height);
  if (typeof document !== "undefined" && typeof Image !== "undefined") {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("SVG could not be decoded")); image.src = url; });
      const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d"); if (!context) throw new Error("Canvas 2D is unavailable; supply rasterizeSvg");
      context.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("PNG encoding failed")), "image/png"));
      return new Uint8Array(await blob.arrayBuffer());
    } finally { URL.revokeObjectURL(url); }
  }
  const { Resvg } = await import("@resvg/resvg-js");
  return new Uint8Array(new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: true } }).render().asPng());
}
