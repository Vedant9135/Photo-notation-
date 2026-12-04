"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeStyle,
  DEFAULT_LABEL_STYLE,
  FieldDefinition,
  FieldEntry,
  InfoLabel,
  LabelStyleDraft,
  PhotoItem,
  SavedBoxPlacement,
  TextAlign,
  formatEntriesToText,
  getCornerPlacement,
  resolveCornerPlacement,
} from "@/types/annotation";
import { renderAnnotatedImage, triggerBlobDownload } from "@/lib/exportImage";
import { CameraModal } from "@/components/CameraModal";
import { ColorWheelPicker } from "@/components/ColorWheelPicker";
import { FileInputOverlay, PhotoCanvas } from "@/components/PhotoCanvas";
import { PlaceInfoModal } from "@/components/PlaceInfoModal";

const LS_KEYS = {
  fields: "photo-info-placer:fields:v1",
  showNames: "photo-info-placer:showFieldNames:v1",
  style: "photo-info-placer:style:v1",
  placement: "photo-info-placer:placement:v1",
} as const;

const TEXT_COLORS = ["#000000", "#ffffff", "#fde047", "#38bdf8", "#4ade80", "#fb7185"];
const BG_COLORS = ["#0f172a", "#ffffff", "#4f46e5", "#dc2626", "#059669", "#d97706"];

const ALIGN_PATHS: Record<TextAlign, string> = {
  left: "M4 6h16M4 12h10M4 18h14",
  center: "M4 6h16M7 12h10M5 18h14",
  right: "M4 6h16M10 12h10M6 18h14",
};

const createId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

type ModalState =
  | { key: number; mode: "create"; xPercent: number; yPercent: number }
  | { key: number; mode: "edit"; labelId: string }
  | null;

export function PhotoInfoStudio() {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [draftStyle, setDraftStyle] = useState<LabelStyleDraft>(DEFAULT_LABEL_STYLE);
  const [fields, setFields] = useState<FieldDefinition[]>([]);
  const [showFieldNames, setShowFieldNames] = useState(true);
  const [savedPlacement, setSavedPlacement] = useState<SavedBoxPlacement | null>(null);
  const [hasLoadedStorage, setHasLoadedStorage] = useState(false);
  const [preferNativeCamera, setPreferNativeCamera] = useState(false);
  const [isStyleOpen, setIsStyleOpen] = useState(false);
  const [openColorWheel, setOpenColorWheel] = useState<"text" | "bg" | null>(null);
  const [modalState, setModalState] = useState<ModalState>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"png" | "jpeg">("jpeg");
  const [isExporting, setIsExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const isMobile =
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
          window.matchMedia("(pointer: coarse)").matches ||
          navigator.maxTouchPoints > 0;
        setPreferNativeCamera(isMobile || !navigator.mediaDevices?.getUserMedia);

        const rawFields = localStorage.getItem(LS_KEYS.fields);
        if (rawFields) {
          const parsed = JSON.parse(rawFields);
          if (Array.isArray(parsed)) setFields(parsed);
        }
        const rawShow = localStorage.getItem(LS_KEYS.showNames);
        if (rawShow !== null) setShowFieldNames(rawShow === "true");
        const rawStyle = localStorage.getItem(LS_KEYS.style);
        if (rawStyle) {
          const parsed = JSON.parse(rawStyle);
          if (parsed && typeof parsed === "object") setDraftStyle((p) => ({ ...p, ...parsed }));
        }
        const rawPlace = localStorage.getItem(LS_KEYS.placement);
        if (rawPlace) {
          const p = JSON.parse(rawPlace) as SavedBoxPlacement;
          if (p && (p.anchorX === "left" || p.anchorX === "right") && (p.anchorY === "top" || p.anchorY === "bottom")) {
            setSavedPlacement(p);
          }
        }
      } catch {
        // Ignore storage errors
      } finally {
        setHasLoadedStorage(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!hasLoadedStorage) return;
    try {
      localStorage.setItem(LS_KEYS.fields, JSON.stringify(fields));
      localStorage.setItem(LS_KEYS.showNames, String(showFieldNames));
      localStorage.setItem(LS_KEYS.style, JSON.stringify(draftStyle));
      if (savedPlacement) localStorage.setItem(LS_KEYS.placement, JSON.stringify(savedPlacement));
    } catch {
      // Ignore storage errors
    }
  }, [fields, showFieldNames, draftStyle, savedPlacement, hasLoadedStorage]);

  const activePhoto = photos.find((p) => p.id === activePhotoId) ?? null;
  const imageSrc = activePhoto?.src ?? null;
  const labels = activePhoto?.labels ?? [];
  const selectedLabel = labels.find((l) => l.id === selectedLabelId) ?? null;
  const activeStyle: LabelStyleDraft = selectedLabel
    ? {
        fontSize: selectedLabel.fontSize,
        textColor: selectedLabel.textColor,
        bgColor: selectedLabel.bgColor,
        bgOpacity: selectedLabel.bgOpacity,
        badgeStyle: selectedLabel.badgeStyle,
        isBold: selectedLabel.isBold,
        textAlign: selectedLabel.textAlign ?? "left",
      }
    : draftStyle;

  const updateLabels = useCallback(
    (updater: (prev: InfoLabel[]) => InfoLabel[]) => {
      if (!activePhotoId) return;
      setPhotos((prev) => prev.map((p) => (p.id === activePhotoId ? { ...p, labels: updater(p.labels) } : p)));
    },
    [activePhotoId]
  );

  const handleSelectFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    setStatusMessage(files.length > 1 ? `Loading ${files.length} photos...` : "Loading photo...");

    const loaded = (
      await Promise.all(
        files.map(
          (file) =>
            new Promise<PhotoItem | null>((resolve) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve(
                  typeof reader.result === "string"
                    ? { id: createId(), src: reader.result, originalFileSize: file.size, labels: [] }
                    : null
                );
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            })
        )
      )
    ).filter((x): x is PhotoItem => x !== null);

    if (!loaded.length) return setStatusMessage("Failed to load the selected image(s).");
    setPhotos((prev) => [...prev, ...loaded]);
    setActivePhotoId(loaded[0].id);
    setSelectedLabelId(null);
    setModalState(null);
    setStatusMessage(null);
  }, []);

  const handleCameraCapture = useCallback((src: string) => {
    const item: PhotoItem = { id: createId(), src, originalFileSize: null, labels: [] };
    setPhotos((prev) => [...prev, item]);
    setActivePhotoId(item.id);
    setSelectedLabelId(null);
    setModalState(null);
    setStatusMessage(null);
  }, []);

  const handleRemovePhoto = useCallback(
    (photoId: string) => {
      setPhotos((prev) => {
        const idx = prev.findIndex((p) => p.id === photoId);
        const next = prev.filter((p) => p.id !== photoId);
        if (activePhotoId === photoId) {
          setActivePhotoId((next[idx] ?? next[idx - 1] ?? null)?.id ?? null);
          setSelectedLabelId(null);
          setModalState(null);
        }
        return next;
      });
      setStatusMessage(null);
    },
    [activePhotoId]
  );

  const stepPhoto = useCallback(
    (delta: 1 | -1) => {
      if (photos.length <= 1 || !activePhotoId) return;
      const next = photos[photos.findIndex((p) => p.id === activePhotoId) + delta];
      if (next) {
        setActivePhotoId(next.id);
        setSelectedLabelId(null);
      }
    },
    [photos, activePhotoId]
  );

  const handleAddField = useCallback(
    (name: string): FieldDefinition | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const dup = fields.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
      if (dup) return dup;
      const created = { id: createId(), name: trimmed };
      setFields((prev) => [...prev, created]);
      return created;
    },
    [fields]
  );

  const handleModalSubmit = useCallback(
    (entries: FieldEntry[]) => {
      const text = formatEntriesToText(entries, showFieldNames);
      if (!text || !modalState) return;
      if (modalState.mode === "create") {
        const coords =
          labels.length === 0 && savedPlacement
            ? resolveCornerPlacement(savedPlacement)
            : { xPercent: modalState.xPercent, yPercent: modalState.yPercent };
        const newLabel: InfoLabel = { id: createId(), text, entries, showFieldNames, ...coords, ...draftStyle };
        updateLabels((prev) => [...prev, newLabel]);
        setSelectedLabelId(newLabel.id);
        setSavedPlacement(getCornerPlacement(coords.xPercent, coords.yPercent));
      } else {
        updateLabels((prev) =>
          prev.map((l) => (l.id === modalState.labelId ? { ...l, text, entries, showFieldNames } : l))
        );
      }
      setModalState(null);
    },
    [modalState, showFieldNames, draftStyle, labels.length, savedPlacement, updateLabels]
  );

  const handleMoveLabel = useCallback(
    (id: string, xPercent: number, yPercent: number) => {
      updateLabels((prev) => prev.map((l) => (l.id === id ? { ...l, xPercent, yPercent } : l)));
      setSavedPlacement(getCornerPlacement(xPercent, yPercent));
    },
    [updateLabels]
  );

  const handleResizeLabel = useCallback(
    (id: string, fontSize: number) => {
      updateLabels((prev) => prev.map((l) => (l.id === id ? { ...l, fontSize } : l)));
      setDraftStyle((prev) => ({ ...prev, fontSize }));
    },
    [updateLabels]
  );

  const updateStyle = useCallback(
    (patch: Partial<LabelStyleDraft>) => {
      setDraftStyle((prev) => ({ ...prev, ...patch }));
      if (selectedLabelId) {
        updateLabels((prev) => prev.map((l) => (l.id === selectedLabelId ? { ...l, ...patch } : l)));
      }
    },
    [selectedLabelId, updateLabels]
  );

  const handleDeleteLabel = useCallback(
    (id: string) => {
      updateLabels((prev) => prev.filter((l) => l.id !== id));
      setSelectedLabelId((prev) => (prev === id ? null : prev));
    },
    [updateLabels]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!selectedLabelId || modalState) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDeleteLabel(selectedLabelId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedLabelId, modalState, handleDeleteLabel]);

  const handleDownload = async () => {
    if (!activePhoto) return;
    setIsExporting(true);
    setStatusMessage(null);
    try {
      const blob = await renderAnnotatedImage(activePhoto.src, activePhoto.labels, {
        format: exportFormat,
        targetMaxBytes: activePhoto.originalFileSize,
      });
      triggerBlobDownload(blob, `photo-info-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.${exportFormat}`);
      setStatusMessage("Image downloaded.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to export image.");
    } finally {
      setIsExporting(false);
    }
  };

  const editingLabel = modalState?.mode === "edit" ? labels.find((l) => l.id === modalState.labelId) : undefined;
  const showStylePanel = isStyleOpen && Boolean(selectedLabel);

  const renderColorSection = (kind: "text" | "bg", title: string, presets: string[], value: string) => (
    <div className="shrink-0 lg:mb-3.5">
      <label className="mb-1.5 block text-[11px] font-medium text-zinc-400 lg:text-xs">{title}</label>
      <div className="flex items-center gap-2 lg:flex-wrap">
        {presets.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`${kind === "text" ? "Text" : "Background"} color ${color}`}
            onClick={() => updateStyle(kind === "text" ? { textColor: color } : { bgColor: color })}
            style={{ backgroundColor: color }}
            className={`h-6 w-6 shrink-0 rounded-full border transition ${
              value.toLowerCase() === color ? "scale-110 border-indigo-400 ring-2 ring-indigo-400/50" : "border-zinc-600"
            }`}
          />
        ))}
        <button
          type="button"
          aria-label={`Open ${kind === "text" ? "text" : "badge"} color wheel`}
          title="Color wheel"
          onClick={() => setOpenColorWheel((p) => (p === kind ? null : kind))}
          style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
          className={`h-6 w-6 shrink-0 rounded-full border transition ${
            openColorWheel === kind ? "scale-110 border-white ring-2 ring-indigo-400" : "border-zinc-500"
          }`}
        />
      </div>
      {openColorWheel === kind && (
        <div className="hidden lg:block">
          <ColorWheelPicker
            color={value}
            onChange={(c) => updateStyle(kind === "text" ? { textColor: c } : { bgColor: c })}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 px-4 py-3.5 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-bold tracking-tight text-white">Photo Info Placer</h1>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedLabel && (
              <button
                type="button"
                onClick={() => setIsStyleOpen((p) => !p)}
                aria-label="Label Style"
                title="Label Style"
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                  isStyleOpen
                    ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                    : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                }`}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            )}

            <div className="flex items-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900">
              <select
                aria-label="Export format"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as "png" | "jpeg")}
                disabled={!imageSrc}
                className="bg-transparent px-2.5 py-2 text-xs font-semibold text-zinc-200 outline-none disabled:opacity-40 sm:text-sm"
              >
                <option value="png" className="bg-zinc-900">PNG</option>
                <option value="jpeg" className="bg-zinc-900">JPEG</option>
              </select>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!imageSrc || isExporting}
                aria-label={isExporting ? "Exporting" : "Download"}
                title={isExporting ? "Exporting..." : "Download"}
                className="flex h-9 w-10 items-center justify-center bg-indigo-500 text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isExporting ? (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <circle cx="12" cy="12" r="9" className="opacity-25" />
                    <path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className={`mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 sm:gap-6 sm:p-6 ${showStylePanel ? "lg:grid-cols-[1fr_360px]" : ""}`}>
        <section className="flex min-h-0 flex-col">
          <PhotoCanvas
            imageSrc={imageSrc}
            labels={labels}
            selectedLabelId={selectedLabelId}
            onRequestPlaceAt={(xPercent, yPercent) => setModalState({ key: Date.now(), mode: "create", xPercent, yPercent })}
            onSelectLabel={setSelectedLabelId}
            onEditLabel={(labelId) => {
              setSelectedLabelId(labelId);
              setModalState({ key: Date.now(), mode: "edit", labelId });
            }}
            onMoveLabel={handleMoveLabel}
            onResizeLabel={handleResizeLabel}
            onDeleteLabel={handleDeleteLabel}
            onSelectFiles={handleSelectFiles}
            onOpenCamera={() => setIsCameraOpen(true)}
            onClearImage={() => activePhotoId && handleRemovePhoto(activePhotoId)}
            preferNativeCamera={preferNativeCamera}
            onSwipeNext={() => stepPhoto(1)}
            onSwipePrev={() => stepPhoto(-1)}
          />

          {photos.length > 0 && (
            <div className="no-scrollbar mt-3 flex items-center gap-2.5 overflow-x-auto overflow-y-hidden px-1 py-1">
              {photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    photo.id === activePhotoId ? "border-indigo-500 ring-2 ring-indigo-500/40" : "border-zinc-800 opacity-75 hover:opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActivePhotoId(photo.id);
                      setSelectedLabelId(null);
                    }}
                    aria-label={`Select photo ${index + 1}`}
                    className="h-full w-full"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.src} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
                  </button>
                  {photo.labels.length > 0 && (
                    <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-indigo-500 px-1.5 text-[10px] font-bold text-white">
                      {photo.labels.length}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemovePhoto(photo.id);
                    }}
                    aria-label={`Remove photo ${index + 1}`}
                    className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-[10px] text-white transition hover:bg-red-500"
                  >
                    ✕
                  </button>
                </div>
              ))}

              <div className="relative flex h-14 w-14 shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-zinc-700 bg-zinc-900/70 text-[10px] font-semibold text-zinc-300 transition hover:border-indigo-500 hover:text-white">
                <span className="text-base leading-none">+</span>
                <span>Photo</span>
                <FileInputOverlay onSelectFiles={handleSelectFiles} ariaLabel="Add more photos" multiple />
              </div>

              {preferNativeCamera ? (
                <div className="relative flex h-14 w-14 shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-zinc-700 bg-zinc-900/70 text-[10px] font-semibold text-zinc-300 transition hover:border-indigo-500 hover:text-white">
                  <span className="text-base leading-none">+</span>
                  <span>Cam</span>
                  <FileInputOverlay onSelectFiles={handleSelectFiles} ariaLabel="Take another photo" capture="environment" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-900/70 text-[10px] font-semibold text-zinc-300 transition hover:border-indigo-500 hover:text-white"
                >
                  <span className="text-base leading-none">+</span>
                  <span>Cam</span>
                </button>
              )}
            </div>
          )}
          {statusMessage && <p className="mt-2 text-center text-xs text-zinc-400">{statusMessage}</p>}
        </section>

        {showStylePanel && selectedLabel && (
          <aside className="order-first flex flex-col gap-3 lg:order-none lg:gap-5">
            <div className="no-scrollbar flex items-start gap-5 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-3 lg:block lg:overflow-visible lg:p-4">
              <h2 className="hidden text-sm font-semibold text-zinc-100 lg:mb-3 lg:block">Edit Selected Info</h2>

              <div className="flex shrink-0 flex-col gap-1.5 lg:mb-3.5 lg:flex-row lg:items-center lg:justify-between">
                <span className="text-[11px] font-medium text-zinc-400 lg:text-xs">Text Weight</span>
                <button
                  type="button"
                  aria-label="Toggle Bold"
                  title="Bold"
                  onClick={() => updateStyle({ isBold: !activeStyle.isBold })}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-bold transition lg:py-1 ${
                    activeStyle.isBold ? "border-indigo-500 bg-indigo-500/20 text-indigo-300" : "border-zinc-700 bg-zinc-800 text-zinc-400"
                  }`}
                >
                  Bold
                </button>
              </div>

              <div className="shrink-0 lg:mb-3.5">
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400 lg:text-xs">Text Align</label>
                <div className="flex items-center gap-1.5 lg:grid lg:grid-cols-3">
                  {(["left", "center", "right"] as TextAlign[]).map((align) => (
                    <button
                      key={align}
                      type="button"
                      aria-label={`Align ${align}`}
                      title={`Align ${align}`}
                      onClick={() => updateStyle({ textAlign: align })}
                      className={`flex items-center justify-center rounded-lg border px-2.5 py-2 transition lg:px-0 ${
                        activeStyle.textAlign === align
                          ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                          : "border-zinc-700 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                        <path d={ALIGN_PATHS[align]} />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>

              {renderColorSection("text", "Text Color", TEXT_COLORS, activeStyle.textColor)}

              <div className="shrink-0 lg:mb-3.5">
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400 lg:text-xs">Background Badge</label>
                <div className="flex items-center gap-1.5 lg:grid lg:grid-cols-3">
                  {(["pill", "card", "none"] as BadgeStyle[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      aria-label={`Badge style ${style}`}
                      title={`Badge: ${style}`}
                      onClick={() => updateStyle({ badgeStyle: style })}
                      className={`flex items-center justify-center rounded-lg border px-2.5 py-2 transition lg:px-0 ${
                        activeStyle.badgeStyle === style
                          ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                          : "border-zinc-700 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      {style === "none" ? (
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                          <circle cx="12" cy="12" r="8" />
                          <path d="M6.5 17.5L17.5 6.5" />
                        </svg>
                      ) : (
                        <svg className="h-4 w-5" viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth={2}>
                          <rect x="2" y="4" width="20" height="12" rx={style === "pill" ? 6 : 2.5} />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {activeStyle.badgeStyle !== "none" && (
                <>
                  {renderColorSection("bg", "Badge Color", BG_COLORS, activeStyle.bgColor)}
                  <div className="flex shrink-0 flex-col gap-2 lg:block">
                    <label className="whitespace-nowrap text-[11px] font-medium text-zinc-400 lg:mb-1 lg:block lg:text-xs">
                      Badge Opacity ({Math.round(activeStyle.bgOpacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(activeStyle.bgOpacity * 100)}
                      onChange={(e) => updateStyle({ bgOpacity: Number(e.target.value) / 100 })}
                      className="w-28 accent-indigo-500 lg:w-full"
                    />
                  </div>
                </>
              )}
            </div>

            {openColorWheel && (
              <div className="lg:hidden">
                <ColorWheelPicker
                  color={openColorWheel === "text" ? activeStyle.textColor : activeStyle.bgColor}
                  onChange={(c) => updateStyle(openColorWheel === "text" ? { textColor: c } : { bgColor: c })}
                />
              </div>
            )}
          </aside>
        )}
      </main>

      <CameraModal isOpen={isCameraOpen} onClose={() => setIsCameraOpen(false)} onCapture={handleCameraCapture} />

      {modalState && (
        <PlaceInfoModal
          key={modalState.key}
          isEditing={modalState.mode === "edit"}
          fields={fields}
          initialEntries={editingLabel?.entries}
          showFieldNames={showFieldNames}
          onToggleShowFieldNames={setShowFieldNames}
          onAddField={handleAddField}
          onRemoveField={(id) => setFields((prev) => prev.filter((f) => f.id !== id))}
          onClose={() => setModalState(null)}
          onSubmit={handleModalSubmit}
        />
      )}
    </div>
  );
}
