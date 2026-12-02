"use client";

import { useCallback, useEffect, useRef } from "react";

interface ColorWheelPickerProps {
  color: string;
  onChange: (hex: string) => void;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { h: 0, s: 0, l: 100 };

  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const WHEEL_SIZE = 160;
const RADIUS = WHEEL_SIZE / 2;

export function ColorWheelPicker({ color, onChange }: ColorWheelPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);

  const { h, s, l } = hexToHsl(color);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const imageData = ctx.createImageData(WHEEL_SIZE, WHEEL_SIZE);
    const data = imageData.data;

    for (let y = 0; y < WHEEL_SIZE; y++) {
      for (let x = 0; x < WHEEL_SIZE; x++) {
        const dx = x - RADIUS;
        const dy = y - RADIUS;
        const dist = Math.hypot(dx, dy);

        if (dist <= RADIUS) {
          const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          const sat = Math.min(1, dist / RADIUS);
          // Convert HSL(angle, sat, 0.5) to RGB
          const c = sat;
          const xVal = c * (1 - Math.abs(((angle / 60) % 2) - 1));
          const m = 0.5 - c / 2;
          let r = 0;
          let g = 0;
          let b = 0;
          if (angle < 60) {
            r = c;
            g = xVal;
          } else if (angle < 120) {
            r = xVal;
            g = c;
          } else if (angle < 180) {
            g = c;
            b = xVal;
          } else if (angle < 240) {
            g = xVal;
            b = c;
          } else if (angle < 300) {
            r = xVal;
            b = c;
          } else {
            r = c;
            b = xVal;
          }
          const idx = (y * WHEEL_SIZE + x) * 4;
          data[idx] = Math.round((r + m) * 255);
          data[idx + 1] = Math.round((g + m) * 255);
          data[idx + 2] = Math.round((b + m) * 255);
          data[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }, []);

  const pickAt = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left - rect.width / 2;
      const y = clientY - rect.top - rect.height / 2;
      const maxR = rect.width / 2;
      const dist = Math.min(maxR, Math.hypot(x, y));
      const angle = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      const nextSat = (dist / maxR) * 100;
      // Keep lightness around 50% when picking from wheel if currently pure black/white
      const nextLightness = l <= 5 || l >= 95 ? 50 : l;
      onChange(hslToHex(angle, nextSat, nextLightness));
    },
    [l, onChange]
  );

  const markerAngle = (h * Math.PI) / 180;
  const markerDist = (s / 100) * RADIUS;
  const markerX = RADIUS + Math.cos(markerAngle) * markerDist;
  const markerY = RADIUS + Math.sin(markerAngle) * markerDist;

  return (
    <div className="mt-2.5 flex flex-col items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
      <div className="relative h-[160px] w-[160px] touch-none select-none">
        <canvas
          ref={canvasRef}
          width={WHEEL_SIZE}
          height={WHEEL_SIZE}
          onPointerDown={(e) => {
            isDraggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pickAt(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!isDraggingRef.current) return;
            pickAt(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            isDraggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          className="h-full w-full cursor-crosshair rounded-full"
        />
        <div
          style={{
            left: `${markerX}px`,
            top: `${markerY}px`,
            backgroundColor: color,
          }}
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
        />
      </div>

      <div className="w-full">
        <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
          <span>Brightness</span>
          <span className="font-mono uppercase">{color}</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(l)}
          onChange={(e) => onChange(hslToHex(h, s, Number(e.target.value)))}
          className="w-full accent-indigo-500"
        />
      </div>
    </div>
  );
}
