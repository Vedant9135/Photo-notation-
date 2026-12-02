"use client";

import { useState } from "react";
import { FieldDefinition, FieldEntry } from "@/types/annotation";

interface PlaceInfoModalProps {
  isEditing: boolean;
  fields: FieldDefinition[];
  initialEntries?: FieldEntry[];
  showFieldNames: boolean;
  onToggleShowFieldNames: (show: boolean) => void;
  onAddField: (name: string) => FieldDefinition | null;
  onRemoveField: (fieldId: string) => void;
  onClose: () => void;
  onSubmit: (entries: FieldEntry[]) => void;
}

export function PlaceInfoModal({
  isEditing,
  fields,
  initialEntries,
  showFieldNames,
  onToggleShowFieldNames,
  onAddField,
  onRemoveField,
  onClose,
  onSubmit,
}: PlaceInfoModalProps) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (initialEntries) {
      for (const entry of initialEntries) {
        initial[entry.fieldId] = entry.value;
      }
    }
    return initial;
  });

  const [newFieldName, setNewFieldName] = useState("");
  const [showAddField, setShowAddField] = useState(false);

  const handleAddNewField = () => {
    const trimmed = newFieldName.trim();
    if (!trimmed) return;
    const created = onAddField(trimmed);
    if (created) {
      setNewFieldName("");
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const entries: FieldEntry[] = fields.map((field) => ({
      fieldId: field.id,
      name: field.name,
      value: values[field.id] ?? "",
    }));

    const hasAnyValue = entries.some((entry) => entry.value.trim().length > 0);
    if (!hasAnyValue) return;

    onSubmit(entries);
  };

  const hasAnyValue = fields.some(
    (field) => (values[field.id] ?? "").trim().length > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Edit info fields" : "Enter info fields"}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold">
              {isEditing ? "Edit Info" : "Add Info at This Spot"}
            </h2>
            <p className="text-xs text-zinc-400">
              Fill in the fields below. Fields are saved for next time.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddField((prev) => !prev)}
              aria-label="Add a new saved field"
              title="Add a new saved field"
              className={`flex h-8 w-8 items-center justify-center rounded-lg border text-base font-semibold transition ${
                showAddField
                  ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                  : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
              }`}
            >
              +
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              ✕
            </button>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="p-5">
          <div className="flex max-h-[48vh] flex-col gap-3 overflow-y-auto pr-1">
            {fields.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-400">
                No fields yet. Tap <span className="font-semibold text-zinc-200">+</span> above to add a field.
              </p>
            ) : (
              fields.map((field, index) => (
                <div key={field.id}>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-300">
                      {field.name}
                    </label>
                    <button
                      type="button"
                      onClick={() => onRemoveField(field.id)}
                      aria-label={`Remove ${field.name} field`}
                      className="text-[11px] text-zinc-500 transition hover:text-red-400"
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    type="text"
                    autoFocus={index === 0}
                    value={values[field.id] ?? ""}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        [field.id]: e.target.value,
                      }))
                    }
                    placeholder={`Enter ${field.name}...`}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
                  />
                </div>
              ))
            )}
          </div>

          {/* Quick Add New Field */}
          {showAddField && (
            <div className="mt-4 border-t border-zinc-800 pt-3.5">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                Add a new saved field
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddNewField();
                    }
                  }}
                  placeholder="e.g. Location, Price, Date..."
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleAddNewField}
                  disabled={!newFieldName.trim()}
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  + Add Field
                </button>
              </div>
            </div>
          )}

          {/* Show Field Names Toggle */}
          <label className="mt-3.5 flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={showFieldNames}
              onChange={(e) => onToggleShowFieldNames(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-600 accent-indigo-500"
            />
            <span>Include field names on image (e.g. &ldquo;Title: ...&rdquo;)</span>
          </label>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!hasAnyValue}
              className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isEditing ? "Save Changes" : "Place on Photo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
