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
  /** Horizontal position as a percentage (0-100) of image width */
  xPercent: number;
  /** Vertical position as a percentage (0-100) of image height */
  yPercent: number;
  /** Font size scaled relative to a 1000px-wide reference image */
  fontSize: number;
  textColor: string;
  bgColor: string;
  /** Background opacity between 0 and 1 */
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
  /** Percentage distance from the anchored horizontal edge (0-50) */
  offsetXPercent: number;
  /** Percentage distance from the anchored vertical edge (0-50) */
  offsetYPercent: number;
}

export function getCornerPlacement(
  xPercent: number,
  yPercent: number
): SavedBoxPlacement {
  const anchorX = xPercent < 50 ? "left" : "right";
  const anchorY = yPercent < 50 ? "top" : "bottom";
  return {
    anchorX,
    anchorY,
    offsetXPercent: anchorX === "left" ? xPercent : 100 - xPercent,
    offsetYPercent: anchorY === "top" ? yPercent : 100 - yPercent,
  };
}

export function resolveCornerPlacement(placement: SavedBoxPlacement): {
  xPercent: number;
  yPercent: number;
} {
  return {
    xPercent:
      placement.anchorX === "left"
        ? placement.offsetXPercent
        : 100 - placement.offsetXPercent,
    yPercent:
      placement.anchorY === "top"
        ? placement.offsetYPercent
        : 100 - placement.offsetYPercent,
  };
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

export const DEFAULT_LABEL_STYLE: LabelStyleDraft = {
  fontSize: 28,
  textColor: "#000000",
  bgColor: "#ffffff",
  bgOpacity: 0.6,
  badgeStyle: "card",
  isBold: true,
  textAlign: "left",
};

export const DEFAULT_FIELDS: FieldDefinition[] = [];

export const REFERENCE_WIDTH = 1000;

export function formatEntriesToText(
  entries: FieldEntry[],
  showFieldNames: boolean
): string {
  return entries
    .filter((entry) => entry.value.trim().length > 0)
    .map((entry) =>
      showFieldNames ? `${entry.name}: ${entry.value.trim()}` : entry.value.trim()
    )
    .join("\n");
}
