"use client";

import { useEffect, useRef, useState } from "react";
import { hexToRgba, InfoLabel, REFERENCE_WIDTH } from "@/types/annotation";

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

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function FileInputOverlay({
  onSelectFiles,
  ariaLabel,
  multiple,
  capture,
}: {
  onSelectFiles: (files: FileList | File[]) => void;
  ariaLabel: string;
  multiple?: boolean;
  capture?: "environment" | "user";
}) {
  return (
    <input
      type="file"
      accept="image/*"
      multiple={multiple}
      capture={capture}
      aria-label={ariaLabel}
      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      onClick={(e) => {
        e.currentTarget.value = "";
      }}
      onChange={(e) => {
        if (e.target.files?.length) onSelectFiles(e.target.files);
      }}
    />
  );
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
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const [renderedWidth, setRenderedWidth] = useState(800);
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
      const w = el.getBoundingClientRect().width;
      if (w > 0) setRenderedWidth(w);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [imageSrc]);

  const clearSuppress = () => {
    setTimeout(() => {
      suppressCanvasClickRef.current = false;
    }, 350);
  };

  const isPointerOverBin = (cx: number, cy: number) => {
    const r = binRef.current?.getBoundingClientRect();
    return Boolean(r && cx >= r.left - 12 && cx <= r.right + 12 && cy >= r.top - 12 && cy <= r.bottom + 12);
  };

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (suppressCanvasClickRef.current) return;
    if (selectedLabelId) return onSelectLabel(null);
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    onRequestPlaceAt(
      clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100),
      clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100)
    );
  };

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLDivElement>, label: InfoLabel) => {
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

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!drag || !rect || !rect.width || !rect.height) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.hasMoved) {
      if (Math.hypot(dx, dy) < 3) return;
      drag.hasMoved = true;
      setDraggingLabelId(drag.id);
    }
    onMoveLabel(
      drag.id,
      clamp(drag.origXPercent + (dx / rect.width) * 100, 0, 100),
      clamp(drag.origYPercent + (dy / rect.height) * 100, 0, 100)
    );
    setIsOverBin(isPointerOverBin(e.clientX, e.clientY));
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
    const drag = dragStateRef.current;
    if (drag) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      if (commit) {
        if (drag.hasMoved && isPointerOverBin(e.clientX, e.clientY)) onDeleteLabel(drag.id);
        else if (!drag.hasMoved && drag.wasAlreadySelected) onEditLabel(drag.id);
      }
      dragStateRef.current = null;
    }
    setDraggingLabelId(null);
    setIsOverBin(false);
    clearSuppress();
  };

  const scale = renderedWidth / REFERENCE_WIDTH;

  if (!imageSrc) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          const imgs = Array.from(e.dataTransfer.files ?? []).filter((f) => f.type.startsWith("image/"));
          if (imgs.length) onSelectFiles(imgs);
        }}
        className={`flex h-full min-h-[320px] w-full flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition sm:p-8 ${
          isDraggingFile ? "border-indigo-400 bg-indigo-500/10" : "border-zinc-700 bg-zinc-900/50"
        }`}
      >
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-zinc-100">Select or take a photo to get started</h2>
        <p className="mt-1.5 max-w-md text-sm text-zinc-400">
          Drop an image here, pick one from your device, or capture one with your camera — then tap anywhere on the photo to place your info.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <div className="relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-400">
            <span>Select Photos</span>
            <FileInputOverlay onSelectFiles={onSelectFiles} ariaLabel="Select Photos" multiple />
          </div>
          {preferNativeCamera ? (
            <div className="relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700">
              <span>Take Photo</span>
              <FileInputOverlay onSelectFiles={onSelectFiles} ariaLabel="Take Photo" capture="environment" />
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

  return (
    <div
      onClick={() => !suppressCanvasClickRef.current && selectedLabelId && onSelectLabel(null)}
      onTouchStart={(e) => {
        swipeStartRef.current =
          e.touches.length === 1 && !dragStateRef.current && !resizeStateRef.current && !pinchStateRef.current
            ? { x: e.touches[0].clientX, y: e.touches[0].clientY, time: e.timeStamp }
            : null;
      }}
      onTouchEnd={(e) => {
        const start = swipeStartRef.current;
        swipeStartRef.current = null;
        if (!start || e.changedTouches.length !== 1 || dragStateRef.current || resizeStateRef.current || pinchStateRef.current) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.x;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(t.clientY - start.y) * 1.4 && e.timeStamp - start.time < 600) {
          suppressCanvasClickRef.current = true;
          clearSuppress();
          (dx < 0 ? onSwipeNext : onSwipePrev)?.();
        }
      }}
      className="flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3 sm:p-5"
    >
      <div className="mb-3 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-1 text-xs font-medium text-indigo-300">
        Click anywhere on the photo to enter &amp; place info · Drag labels to move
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
                isOverBin ? "scale-125 bg-red-500 text-white ring-2 ring-red-300" : "bg-black/75 text-red-400 ring-1 ring-red-400/50"
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
          )}
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt="Uploaded photo for annotation"
          draggable={false}
          onLoad={() => wrapperRef.current && setRenderedWidth(wrapperRef.current.getBoundingClientRect().width)}
          onError={() => onSelectLabel(null)}
          className="block max-h-[72vh] w-auto max-w-full object-contain"
        />

        {labels.map((label) => {
          const fs = Math.max(10, label.fontSize * scale);
          const isSelected = label.id === selectedLabelId;
          const padX = label.badgeStyle === "none" ? 0 : fs * 0.65;
          const padY = label.badgeStyle === "none" ? 0 : fs * 0.38;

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
              onPointerUp={(e) => finishDrag(e, true)}
              onPointerCancel={(e) => finishDrag(e, false)}
              onTouchStart={(e) => {
                if (e.touches.length !== 2) return;
                e.stopPropagation();
                dragStateRef.current = null;
                setDraggingLabelId(null);
                setIsOverBin(false);
                const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
                if (dist > 0) pinchStateRef.current = { id: label.id, startDistance: dist, origFontSize: label.fontSize };
              }}
              onTouchMove={(e) => {
                const pinch = pinchStateRef.current;
                if (!pinch || e.touches.length !== 2) return;
                e.stopPropagation();
                const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
                onResizeLabel(pinch.id, Math.round(clamp(pinch.origFontSize * (dist / pinch.startDistance), 12, 120)));
              }}
              onTouchEnd={(e) => {
                if (e.touches.length < 2) pinchStateRef.current = null;
              }}
              style={{
                left: `${label.xPercent}%`,
                top: `${label.yPercent}%`,
                transform: "translate(-50%, -50%)",
                fontSize: `${fs}px`,
                lineHeight: 1.28,
                fontWeight: label.isBold ? 700 : 500,
                textAlign: label.textAlign ?? "left",
                color: label.textColor,
                backgroundColor:
                  label.badgeStyle === "none" || label.bgOpacity <= 0 ? "transparent" : hexToRgba(label.bgColor, label.bgOpacity),
                padding: `${padY}px ${padX}px`,
                borderRadius:
                  label.badgeStyle === "pill" ? "9999px" : label.badgeStyle === "card" ? `${Math.max(6, fs * 0.35)}px` : "0px",
                textShadow: label.badgeStyle === "none" ? "0 1px 4px rgba(0,0,0,0.65)" : "none",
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
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    suppressCanvasClickRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    resizeStateRef.current = { id: label.id, startClientX: e.clientX, startClientY: e.clientY, origFontSize: label.fontSize };
                  }}
                  onPointerMove={(e) => {
                    const r = resizeStateRef.current;
                    if (!r) return;
                    e.stopPropagation();
                    const delta = (e.clientX - r.startClientX + (e.clientY - r.startClientY)) / 2;
                    onResizeLabel(r.id, Math.round(clamp(r.origFontSize + delta / Math.max(0.35, scale), 12, 120)));
                  }}
                  onPointerUp={(e) => {
                    if (!resizeStateRef.current) return;
                    e.stopPropagation();
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                    resizeStateRef.current = null;
                    clearSuppress();
                  }}
                  onPointerCancel={(e) => {
                    if (!resizeStateRef.current) return;
                    e.stopPropagation();
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                    resizeStateRef.current = null;
                    clearSuppress();
                  }}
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
