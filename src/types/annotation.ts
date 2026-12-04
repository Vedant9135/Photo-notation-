export type BadgeStyle = "pill" | "card" | "none";
export type TextAlign = "left" | "center" | "right";

export interface FieldDefinition {
  id: string;
  name: string;
}

export interface FieldEntry {
  fieldId: string;
  name: string;
  value: string;
}

export interface InfoLabel {
  id: string;
  text: string;
  entries?: FieldEntry[];
  showFieldNames?: boolean;
  xPercent: number;
  yPercent: number;
  fontSize: number;
  textColor: string;
  bgColor: string;
  bgOpacity: number;
  badgeStyle: BadgeStyle;
  isBold: boolean;
  textAlign?: TextAlign;
}

export interface PhotoItem {
  id: string;
  src: string;
  originalFileSize: number | null;
  labels: InfoLabel[];
}

export interface SavedBoxPlacement {
  anchorX: "left" | "right";
  anchorY: "top" | "bottom";
  offsetXPercent: number;
  offsetYPercent: number;
}

export interface LabelStyleDraft {
  fontSize: number;
  textColor: string;
  bgColor: string;
  bgOpacity: number;
  badgeStyle: BadgeStyle;
  isBold: boolean;
  textAlign: TextAlign;
}

export const REFERENCE_WIDTH = 1000;

export const DEFAULT_LABEL_STYLE: LabelStyleDraft = {
  fontSize: 28,
  textColor: "#000000",
  bgColor: "#ffffff",
  bgOpacity: 0.6,
  badgeStyle: "card",
  isBold: true,
  textAlign: "left",
};

export function getCornerPlacement(xPercent: number, yPercent: number): SavedBoxPlacement {
  const anchorX = xPercent < 50 ? "left" : "right";
  const anchorY = yPercent < 50 ? "top" : "bottom";
  return {
    anchorX,
    anchorY,
    offsetXPercent: anchorX === "left" ? xPercent : 100 - xPercent,
    offsetYPercent: anchorY === "top" ? yPercent : 100 - yPercent,
  };
}

export function resolveCornerPlacement(p: SavedBoxPlacement) {
  return {
    xPercent: p.anchorX === "left" ? p.offsetXPercent : 100 - p.offsetXPercent,
    yPercent: p.anchorY === "top" ? p.offsetYPercent : 100 - p.offsetYPercent,
  };
}

export function formatEntriesToText(entries: FieldEntry[], showFieldNames: boolean): string {
  return entries
    .filter((e) => e.value.trim().length > 0)
    .map((e) => (showFieldNames ? `${e.name}: ${e.value.trim()}` : e.value.trim()))
    .join("\n");
}

export function hexToRgba(hex: string, alpha: number): string {
  const s = hex.replace("#", "");
  const n = parseInt(s.length === 3 ? s.replace(/./g, "$&$&") : s, 16);
  return Number.isNaN(n)
    ? `rgba(15, 23, 42, ${alpha})`
    : `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
