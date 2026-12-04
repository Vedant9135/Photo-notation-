"use client";

import { useCallback, useEffect, useRef } from "react";

interface ColorWheelPickerProps {
  color: string;
  onChange: (hex: string) => void;
}

function hexToHsl(hex: string) {
  const s = hex.replace("#", "");
  const n = parseInt(s.length === 3 ? s.replace(/./g, "$&$&") : s, 16);
  if (Number.isNaN(n)) return { h: 0, s: 0, l: 100 };
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: sat * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = ln - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const WHEEL_SIZE = 160;
const RADIUS = WHEEL_SIZE / 2;

export function ColorWheelPicker({ color, onChange }: ColorWheelPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);
  const { h, s, l } = hexToHsl(color);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(RADIUS, RADIUS, RADIUS, 0, Math.PI * 2);
    ctx.clip();
    const conic = ctx.createConicGradient(0, RADIUS, RADIUS);
    ["#f00", "#ff0", "#0f0", "#0ff", "#00f", "#f0f", "#f00"].forEach((c, i) => conic.addColorStop(i / 6, c));
    ctx.fillStyle = conic;
    ctx.fillRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
    const radial = ctx.createRadialGradient(RADIUS, RADIUS, 0, RADIUS, RADIUS, RADIUS);
    radial.addColorStop(0, "rgba(128,128,128,1)");
    radial.addColorStop(1, "rgba(128,128,128,0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
    ctx.restore();
  }, []);

  const pickAt = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const maxR = rect.width / 2;
      const x = clientX - rect.left - maxR;
      const y = clientY - rect.top - rect.height / 2;
      const angle = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      const nextSat = (Math.min(maxR, Math.hypot(x, y)) / maxR) * 100;
      onChange(hslToHex(angle, nextSat, l <= 5 || l >= 95 ? 50 : l));
    },
    [l, onChange]
  );

  const markerAngle = (h * Math.PI) / 180;
  const markerDist = (s / 100) * RADIUS;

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
          onPointerMove={(e) => isDraggingRef.current && pickAt(e.clientX, e.clientY)}
          onPointerUp={(e) => {
            isDraggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          className="h-full w-full cursor-crosshair rounded-full"
        />
        <div
          style={{
            left: `${RADIUS + Math.cos(markerAngle) * markerDist}px`,
            top: `${RADIUS + Math.sin(markerAngle) * markerDist}px`,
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
