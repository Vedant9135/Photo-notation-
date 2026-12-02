import { InfoLabel, REFERENCE_WIDTH } from "@/types/annotation";

function hexToRgba(hex: string, alpha: number): string {
  const sanitized = hex.replace("#", "");
  const fullHex =
    sanitized.length === 3
      ? sanitized
          .split("")
          .map((c) => c + c)
          .join("")
      : sanitized;

  const num = parseInt(fullHex, 16);
  if (Number.isNaN(num)) {
    return `rgba(15, 23, 42, ${alpha})`;
  }
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for export."));
    img.src = src;
  });
}

export interface ExportOptions {
  format?: "png" | "jpeg";
  quality?: number;
  targetMaxBytes?: number | null;
}

const MAX_EXPORT_DIM = 4096;
const MAX_EXPORT_PIXELS = 16_000_000;

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to encode image."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Renders the base photo and all placed InfoLabel items onto an offscreen
 * canvas at full natural resolution (capped safely for mobile canvas limits)
 * and returns the resulting image Blob.
 */
export async function renderAnnotatedImage(
  imageSrc: string,
  labels: InfoLabel[],
  options: ExportOptions = {}
): Promise<Blob> {
  const { format = "jpeg", quality = 0.85, targetMaxBytes } = options;
  const img = await loadImage(imageSrc);

  let targetWidth = img.naturalWidth;
  let targetHeight = img.naturalHeight;

  const maxDim = Math.max(targetWidth, targetHeight);
  if (maxDim > MAX_EXPORT_DIM) {
    const ratio = MAX_EXPORT_DIM / maxDim;
    targetWidth = Math.round(targetWidth * ratio);
    targetHeight = Math.round(targetHeight * ratio);
  }

  const totalPixels = targetWidth * targetHeight;
  if (totalPixels > MAX_EXPORT_PIXELS) {
    const ratio = Math.sqrt(MAX_EXPORT_PIXELS / totalPixels);
    targetWidth = Math.round(targetWidth * ratio);
    targetHeight = Math.round(targetHeight * ratio);
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context.");
  }

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const scale = canvas.width / REFERENCE_WIDTH;

  for (const label of labels) {
    const trimmed = label.text.trim();
    if (!trimmed) continue;

    const scaledFontSize = Math.max(10, label.fontSize * scale);
    const lineHeight = scaledFontSize * 1.28;
    const fontWeight = label.isBold ? "700" : "500";
    const align = label.textAlign ?? "left";
    ctx.font = `${fontWeight} ${scaledFontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";

    const lines = label.text.split("\n");
    const maxLineWidth = Math.max(
      ...lines.map((line) => ctx.measureText(line || " ").width)
    );

    const padX = label.badgeStyle === "none" ? 0 : scaledFontSize * 0.65;
    const padY = label.badgeStyle === "none" ? 0 : scaledFontSize * 0.38;

    const boxWidth = maxLineWidth + padX * 2;
    const boxHeight = lines.length * lineHeight + padY * 2;

    const centerX = (label.xPercent / 100) * canvas.width;
    const centerY = (label.yPercent / 100) * canvas.height;

    const boxX = centerX - boxWidth / 2;
    const boxY = centerY - boxHeight / 2;

    if (label.badgeStyle !== "none" && label.bgOpacity > 0) {
      const radius =
        label.badgeStyle === "pill"
          ? Math.min(boxWidth, boxHeight) / 2
          : Math.max(6, scaledFontSize * 0.35);

      ctx.save();
      ctx.fillStyle = hexToRgba(label.bgColor, label.bgOpacity);
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxWidth, boxHeight, radius);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = label.textColor;
    if (label.badgeStyle === "none") {
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = Math.max(4, scaledFontSize * 0.18);
      ctx.shadowOffsetY = Math.max(1, scaledFontSize * 0.06);
    }

    const textX =
      align === "left"
        ? boxX + padX
        : align === "right"
          ? boxX + boxWidth - padX
          : centerX;

    const firstLineY = centerY - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      ctx.fillText(line, textX, firstLineY + index * lineHeight);
    });
    ctx.restore();
  }

  const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";

  let blob = await canvasToBlob(canvas, mimeType, quality);

  if (
    format === "jpeg" &&
    targetMaxBytes &&
    targetMaxBytes > 0 &&
    blob.size > targetMaxBytes
  ) {
    for (const fallbackQuality of [0.78, 0.72]) {
      const smaller = await canvasToBlob(canvas, mimeType, fallbackQuality);
      blob = smaller;
      if (smaller.size <= targetMaxBytes) {
        break;
      }
    }
  }

  return blob;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
