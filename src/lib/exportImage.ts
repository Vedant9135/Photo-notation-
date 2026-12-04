import { hexToRgba, InfoLabel, REFERENCE_WIDTH } from "@/types/annotation";

export interface ExportOptions {
  format?: "png" | "jpeg";
  quality?: number;
  targetMaxBytes?: number | null;
}

const MAX_EXPORT_DIM = 4096;
const MAX_EXPORT_PIXELS = 16_000_000;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for export."));
    img.src = src;
  });

const canvasToBlob = (canvas: HTMLCanvasElement, mimeType: string, quality: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to encode image."))),
      mimeType,
      quality
    );
  });

/** Renders the base photo and placed InfoLabel items onto an offscreen canvas. */
export async function renderAnnotatedImage(
  imageSrc: string,
  labels: InfoLabel[],
  { format = "jpeg", quality = 0.85, targetMaxBytes }: ExportOptions = {}
): Promise<Blob> {
  const img = await loadImage(imageSrc);
  let w = img.naturalWidth;
  let h = img.naturalHeight;

  const maxDim = Math.max(w, h);
  if (maxDim > MAX_EXPORT_DIM) {
    const r = MAX_EXPORT_DIM / maxDim;
    w = Math.round(w * r);
    h = Math.round(h * r);
  }
  if (w * h > MAX_EXPORT_PIXELS) {
    const r = Math.sqrt(MAX_EXPORT_PIXELS / (w * h));
    w = Math.round(w * r);
    h = Math.round(h * r);
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize 2D canvas context.");

  ctx.drawImage(img, 0, 0, w, h);
  const scale = w / REFERENCE_WIDTH;

  for (const label of labels) {
    if (!label.text.trim()) continue;

    const fs = Math.max(10, label.fontSize * scale);
    const lh = fs * 1.28;
    const align = label.textAlign ?? "left";
    ctx.font = `${label.isBold ? "700" : "500"} ${fs}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";

    const lines = label.text.split("\n");
    const maxLineW = Math.max(...lines.map((line) => ctx.measureText(line || " ").width));
    const padX = label.badgeStyle === "none" ? 0 : fs * 0.65;
    const padY = label.badgeStyle === "none" ? 0 : fs * 0.38;
    const boxW = maxLineW + padX * 2;
    const boxH = lines.length * lh + padY * 2;
    const cx = (label.xPercent / 100) * w;
    const cy = (label.yPercent / 100) * h;
    const boxX = cx - boxW / 2;
    const boxY = cy - boxH / 2;

    if (label.badgeStyle !== "none" && label.bgOpacity > 0) {
      const radius = label.badgeStyle === "pill" ? Math.min(boxW, boxH) / 2 : Math.max(6, fs * 0.35);
      ctx.save();
      ctx.fillStyle = hexToRgba(label.bgColor, label.bgOpacity);
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, radius);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = label.textColor;
    if (label.badgeStyle === "none") {
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = Math.max(4, fs * 0.18);
      ctx.shadowOffsetY = Math.max(1, fs * 0.06);
    }

    const textX = align === "left" ? boxX + padX : align === "right" ? boxX + boxW - padX : cx;
    const firstY = cy - ((lines.length - 1) * lh) / 2;
    lines.forEach((line, i) => ctx.fillText(line, textX, firstY + i * lh));
    ctx.restore();
  }

  const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
  let blob = await canvasToBlob(canvas, mimeType, quality);

  if (format === "jpeg" && targetMaxBytes && targetMaxBytes > 0 && blob.size > targetMaxBytes) {
    for (const q of [0.78, 0.72]) {
      blob = await canvasToBlob(canvas, mimeType, q);
      if (blob.size <= targetMaxBytes) break;
    }
  }
  return blob;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
