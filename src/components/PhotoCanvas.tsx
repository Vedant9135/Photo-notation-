"use client";

import { useEffect, useRef, useState } from "react";
import { InfoLabel, REFERENCE_WIDTH } from "@/types/annotation";

interface PhotoCanvasProps {
  imageSrc: string | null;
  labels: InfoLabel[];
  selectedLabelId: string | null;
  onRequestPlaceAt: (xPercent: number, yPercent: number) => void;
  onSelectLabel: (id: string | null) => void;
  onEditLabel: (id: string) => void;
  onMoveLabel: (id: string, xPercent: number, yPercent: number) => void;
  onResizeLabel: (id: string, fontSize: number) => void;
  onDeleteLabel: (id: string) => void;
  onSelectFiles: (files: FileList | File[]) => void;
  onOpenCamera: () => void;
  onClearImage: () => void;
  preferNativeCamera?: boolean;
  onSwipeNext?: () => void;
  onSwipePrev?: () => void;
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function clampFontSize(value: number): number {
  return Math.round(Math.min(120, Math.max(12, value)));
}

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

export function PhotoCanvas({
  imageSrc,
  labels,
  selectedLabelId,
  onRequestPlaceAt,
  onSelectLabel,
  onEditLabel,
  onMoveLabel,
  onResizeLabel,
  onDeleteLabel,
  onSelectFiles,
  onOpenCamera,
  onClearImage,
  preferNativeCamera,
  onSwipeNext,
  onSwipePrev,
}: PhotoCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const binRef = useRef<HTMLDivElement | null>(null);
  const suppressCanvasClickRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const [renderedWidth, setRenderedWidth] = useState<number>(800);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [draggingLabelId, setDraggingLabelId] = useState<string | null>(null);
  const [isOverBin, setIsOverBin] = useState(false);

  const dragStateRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origXPercent: number;
    origYPercent: number;
    hasMoved: boolean;
    wasAlreadySelected: boolean;
  } | null>(null);

  const resizeStateRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origFontSize: number;
  } | null>(null);

  const pinchStateRef = useRef<{
    id: string;
    startDistance: number;
    origFontSize: number;
  } | null>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const updateWidth = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setRenderedWidth(rect.width);
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [imageSrc]);

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (suppressCanvasClickRef.current) {
      return;
    }
    if (selectedLabelId) {
      onSelectLabel(null);
      return;
    }

    const el = wrapperRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const xPercent = clampPercent(((e.clientX - rect.left) / rect.width) * 100);
    const yPercent = clampPercent(((e.clientY - rect.top) / rect.height) * 100);

    onRequestPlaceAt(xPercent, yPercent);
  };

  const handleLabelPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    label: InfoLabel
  ) => {
    e.stopPropagation();
    suppressCanvasClickRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectLabel(label.id);

    dragStateRef.current = {
      id: label.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXPercent: label.xPercent,
      origYPercent: label.yPercent,
      hasMoved: false,
      wasAlreadySelected: label.id === selectedLabelId,
    };
  };

  const isPointerOverBin = (clientX: number, clientY: number): boolean => {
    const binEl = binRef.current;
    if (!binEl) return false;
    const rect = binEl.getBoundingClientRect();
    const pad = 12;
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
  };

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const el = wrapperRef.current;
    if (!drag || !el) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;

    if (!drag.hasMoved && Math.hypot(dx, dy) < 3) {
      return;
    }
    if (!drag.hasMoved) {
      drag.hasMoved = true;
      setDraggingLabelId(drag.id);
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const nextX = clampPercent(drag.origXPercent + (dx / rect.width) * 100);
    const nextY = clampPercent(drag.origYPercent + (dy / rect.height) * 100);
    onMoveLabel(drag.id, nextX, nextY);
    setIsOverBin(isPointerOverBin(e.clientX, e.clientY));
  };

  const clearSuppressCanvasClick = () => {
    setTimeout(() => {
      suppressCanvasClickRef.current = false;
    }, 350);
  };

  const handleLabelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (drag) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (drag.hasMoved && isPointerOverBin(e.clientX, e.clientY)) {
        onDeleteLabel(drag.id);
      } else if (!drag.hasMoved && drag.wasAlreadySelected) {
        onEditLabel(drag.id);
      }
      dragStateRef.current = null;
    }
    setDraggingLabelId(null);
    setIsOverBin(false);
    clearSuppressCanvasClick();
  };

  const handleLabelPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragStateRef.current = null;
    }
    setDraggingLabelId(null);
    setIsOverBin(false);
    clearSuppressCanvasClick();
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    label: InfoLabel
  ) => {
    e.stopPropagation();
    suppressCanvasClickRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeStateRef.current = {
      id: label.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origFontSize: label.fontSize,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const resize = resizeStateRef.current;
    if (!resize) return;
    e.stopPropagation();
    const delta =
      (e.clientX - resize.startClientX + (e.clientY - resize.startClientY)) /
      2;
    const nextSize = clampFontSize(
      resize.origFontSize + delta / Math.max(0.35, scale)
    );
    onResizeLabel(resize.id, nextSize);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeStateRef.current) {
      e.stopPropagation();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      resizeStateRef.current = null;
      clearSuppressCanvasClick();
    }
  };

  const handleLabelTouchStart = (
    e: React.TouchEvent<HTMLDivElement>,
    label: InfoLabel
  ) => {
    if (e.touches.length === 2) {
      e.stopPropagation();
      dragStateRef.current = null;
      setDraggingLabelId(null);
      setIsOverBin(false);
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      if (dist > 0) {
        pinchStateRef.current = {
          id: label.id,
          startDistance: dist,
          origFontSize: label.fontSize,
        };
      }
    }
  };

  const handleLabelTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const pinch = pinchStateRef.current;
    if (!pinch || e.touches.length !== 2) return;
    e.stopPropagation();
    const [t1, t2] = [e.touches[0], e.touches[1]];
    const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
    const ratio = dist / pinch.startDistance;
    onResizeLabel(pinch.id, clampFontSize(pinch.origFontSize * ratio));
  };

  const handleLabelTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStateRef.current = null;
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const imageFiles = Array.from(e.dataTransfer.files ?? []).filter((f) =>
      f.type.startsWith("image/")
    );
    if (imageFiles.length > 0) {
      onSelectFiles(imageFiles);
    }
  };

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      e.touches.length === 1 &&
      !dragStateRef.current &&
      !resizeStateRef.current &&
      !pinchStateRef.current
    ) {
      swipeStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: e.timeStamp,
      };
    } else {
      swipeStartRef.current = null;
    }
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (
      !start ||
      e.changedTouches.length !== 1 ||
      dragStateRef.current ||
      resizeStateRef.current ||
      pinchStateRef.current
    ) {
      return;
    }

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const dt = e.timeStamp - start.time;

    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 600) {
      suppressCanvasClickRef.current = true;
      clearSuppressCanvasClick();
      if (dx < 0) {
        onSwipeNext?.();
      } else {
        onSwipePrev?.();
      }
    }
  };

  if (!imageSrc) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={handleDrop}
        className={`flex h-full min-h-[320px] w-full flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition sm:p-8 ${
          isDraggingFile
            ? "border-indigo-400 bg-indigo-500/10"
            : "border-zinc-700 bg-zinc-900/50"
        }`}
      >
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
          <svg
            className="h-7 w-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.8}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
            />
          </svg>
        </div>

        <h2 className="text-lg font-semibold text-zinc-100">
          Select or take a photo to get started
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-zinc-400">
          Drop an image here, pick one from your device, or capture one with
          your camera — then tap anywhere on the photo to place your info.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <div className="relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-400">
            <span>Select Photos</span>
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label="Select Photos"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onClick={(e) => {
                e.currentTarget.value = "";
              }}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onSelectFiles(e.target.files);
                }
              }}
            />
          </div>
          {preferNativeCamera ? (
            <div className="relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700">
              <span>Take Photo</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="Take Photo"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                onClick={(e) => {
                  e.currentTarget.value = "";
                }}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onSelectFiles(e.target.files);
                  }
                }}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenCamera}
              className="rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700"
            >
              Take Photo
            </button>
          )}
        </div>
      </div>
    );
  }

  const scale = renderedWidth / REFERENCE_WIDTH;

  return (
    <div
      onClick={() => {
        if (suppressCanvasClickRef.current) return;
        if (selectedLabelId) onSelectLabel(null);
      }}
      onTouchStart={handleCanvasTouchStart}
      onTouchEnd={handleCanvasTouchEnd}
      className="flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3 sm:p-5"
    >
      <div className="mb-3 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-1 text-xs font-medium text-indigo-300">
        Click anywhere on the photo to enter &amp; place info · Drag labels to
        move
      </div>

      <div
        ref={wrapperRef}
        onClick={handleImageClick}
        className="relative inline-block max-h-[72vh] max-w-full cursor-crosshair select-none overflow-hidden rounded-lg shadow-2xl"
      >
        <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClearImage();
            }}
            aria-label="Remove image"
            title="Remove image"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-red-500"
          >
            ✕
          </button>

          {draggingLabelId && (
            <div
              ref={binRef}
              aria-label="Drop here to delete label"
              className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-all ${
                isOverBin
                  ? "scale-125 bg-red-500 text-white ring-2 ring-red-300"
                  : "bg-black/75 text-red-400 ring-1 ring-red-400/50"
              }`}
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </div>
          )}
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt="Uploaded photo for annotation"
          draggable={false}
          onLoad={() => {
            if (wrapperRef.current) {
              setRenderedWidth(wrapperRef.current.getBoundingClientRect().width);
            }
          }}
          onError={() => {
            onSelectLabel(null);
          }}
          className="block max-h-[72vh] w-auto max-w-full object-contain"
        />

        {labels.map((label) => {
          const scaledFontSize = Math.max(10, label.fontSize * scale);
          const isSelected = label.id === selectedLabelId;
          const padX = label.badgeStyle === "none" ? 0 : scaledFontSize * 0.65;
          const padY = label.badgeStyle === "none" ? 0 : scaledFontSize * 0.38;

          const borderRadius =
            label.badgeStyle === "pill"
              ? "9999px"
              : label.badgeStyle === "card"
                ? `${Math.max(6, scaledFontSize * 0.35)}px`
                : "0px";

          return (
            <div
              key={label.id}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onEditLabel(label.id);
              }}
              onPointerDown={(e) => handleLabelPointerDown(e, label)}
              onPointerMove={handleLabelPointerMove}
              onPointerUp={handleLabelPointerUp}
              onPointerCancel={handleLabelPointerCancel}
              onTouchStart={(e) => handleLabelTouchStart(e, label)}
              onTouchMove={handleLabelTouchMove}
              onTouchEnd={handleLabelTouchEnd}
              style={{
                left: `${label.xPercent}%`,
                top: `${label.yPercent}%`,
                transform: "translate(-50%, -50%)",
                fontSize: `${scaledFontSize}px`,
                lineHeight: 1.28,
                fontWeight: label.isBold ? 700 : 500,
                textAlign: label.textAlign ?? "left",
                color: label.textColor,
                backgroundColor:
                  label.badgeStyle === "none" || label.bgOpacity <= 0
                    ? "transparent"
                    : hexToRgba(label.bgColor, label.bgOpacity),
                padding: `${padY}px ${padX}px`,
                borderRadius,
                textShadow:
                  label.badgeStyle === "none"
                    ? "0 1px 4px rgba(0,0,0,0.65)"
                    : "none",
              }}
              className={`absolute touch-none whitespace-pre-wrap transition-shadow ${
                isSelected
                  ? "cursor-grab ring-2 ring-indigo-400 ring-offset-2 ring-offset-black/40 active:cursor-grabbing"
                  : "cursor-grab hover:ring-1 hover:ring-white/60 active:cursor-grabbing"
              }`}
            >
              {label.text}
              {isSelected && (
                <div
                  role="slider"
                  aria-label="Stretch to resize label"
                  aria-valuenow={label.fontSize}
                  title="Drag to resize"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => handleResizePointerDown(e, label)}
                  onPointerMove={handleResizePointerMove}
                  onPointerUp={handleResizePointerUp}
                  onPointerCancel={handleResizePointerUp}
                  className="absolute -bottom-2 -right-2 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-full border-2 border-white bg-indigo-500 shadow-md"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
