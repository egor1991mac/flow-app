"use client";

import { useEffect, useRef, useState } from "react";

import type { ChangeEvent, FC } from "react";

const FIT_OPTIONS = ["inside", "cover", "contain", "fill", "outside"] as const;

type Fit = (typeof FIT_OPTIONS)[number];

interface Preset {
  id: string;
  label: string;
  quality: number;
  width: number | null;
  height: number | null;
  fit: Fit;
  effort: number;
}

interface PresetDraft {
  label: string;
  quality: string;
  width: string;
  height: string;
  fit: Fit;
  effort: string;
}

const DEFAULT_PRESET_ID = "web";

const DEFAULT_PRESETS: Preset[] = [
  { id: "max", label: "Максимум 90", quality: 90, width: null, height: null, fit: "inside", effort: 4 },
  { id: DEFAULT_PRESET_ID, label: "Веб 80", quality: 80, width: null, height: null, fit: "inside", effort: 4 },
  { id: "light", label: "Лёгкий 65", quality: 65, width: null, height: null, fit: "inside", effort: 4 },
  { id: "thumb", label: "Миниатюра 45", quality: 45, width: null, height: null, fit: "inside", effort: 4 },
];

const PRESETS_KEY = "flow.images.presets";

const isPreset = (value: unknown): value is Preset => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.label === "string" &&
    typeof item.quality === "number" &&
    typeof item.effort === "number" &&
    (item.width === null || typeof item.width === "number") &&
    (item.height === null || typeof item.height === "number") &&
    FIT_OPTIONS.some((fit) => fit === item.fit)
  );
};

const readCustomPresets = (): Preset[] => {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isPreset) : [];
  } catch {
    return [];
  }
};

const draftFrom = (preset: Preset): PresetDraft => ({
  label: preset.label,
  quality: String(preset.quality),
  width: preset.width ? String(preset.width) : "",
  height: preset.height ? String(preset.height) : "",
  fit: preset.fit,
  effort: String(preset.effort),
});

const int = (value: string, min: number, max: number, fallback: number) => {
  const parsed = Math.round(Number(value));
  if (!value.trim() || !Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
};

interface ConvertedFile {
  id: string;
  name: string;
  before: number;
  after: number;
  beforeUrl: string;
  url: string | null;
  error: string | null;
}

const kb = (bytes: number) => `${Math.round(bytes / 1024)} КБ`;

export const ImageBatch: FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [customPresets, setCustomPresets] = useState<Preset[]>([]);
  const [presetId, setPresetId] = useState(DEFAULT_PRESET_ID);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PresetDraft>(() =>
    draftFrom(DEFAULT_PRESETS.find((preset) => preset.id === DEFAULT_PRESET_ID) ?? DEFAULT_PRESETS[0])
  );
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ConvertedFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const urlsRef = useRef<string[]>([]);

  const presets = [...DEFAULT_PRESETS, ...customPresets];
  const selected = presets.find((preset) => preset.id === presetId) ?? DEFAULT_PRESETS[0];

  useEffect(() => {
    setCustomPresets(readCustomPresets());
  }, []);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  useEffect(
    () => () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    },
    []
  );

  const add = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    if (picked.length) {
      setFiles((prev) => [...prev, ...picked]);
    }
    event.target.value = "";
  };

  const convert = async (preset = selected) => {
    if (busy) {
      return;
    }
    setBusy(true);
    setNote("");
    const query = new URLSearchParams({
      quality: String(preset.quality),
      effort: String(preset.effort),
      fit: preset.fit,
    });
    if (preset.width) {
      query.set("width", String(preset.width));
      if (preset.height) {
        query.set("height", String(preset.height));
      }
    }
    const next: ConvertedFile[] = [];
    const created: string[] = [];
    for (const file of files) {
      const beforeUrl = URL.createObjectURL(file);
      created.push(beforeUrl);
      const response = await fetch(`/api/convert?${query.toString()}`, {
        method: "POST",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!response.ok) {
        next.push({
          id: crypto.randomUUID(),
          name: file.name,
          before: file.size,
          after: 0,
          beforeUrl,
          url: null,
          error: await response.text(),
        });
        continue;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      created.push(url);
      next.push({
        id: crypto.randomUUID(),
        name: `${file.name.replace(/\.[^.]+$/, "")}.webp`,
        before: file.size,
        after: blob.size,
        beforeUrl,
        url,
        error: null,
      });
    }
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = created;
    setResults(next);
    setBusy(false);
  };

  const save = async () => {
    const ready = results.filter((result) => result.url !== null);
    if (!ready.length) {
      return;
    }
    if (typeof window.showDirectoryPicker !== "function") {
      setNote("браузер не умеет выбирать папку, скачивайте по ссылкам");
      return;
    }
    setSaving(true);
    setNote("");
    try {
      const dir = await window.showDirectoryPicker({ mode: "readwrite" });
      for (const result of ready) {
        const handle = await dir.getFileHandle(result.name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(await (await fetch(result.url as string)).blob());
        await writable.close();
      }
      setNote(`сохранено ${ready.length} в «${dir.name}»`);
    } catch (error) {
      setNote(error instanceof DOMException && error.name === "AbortError" ? "" : String(error));
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setFiles([]);
    setResults([]);
    setNote("");
    setEditing(false);
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = [];
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const removeResult = (id: string) => {
    const target = results.find((result) => result.id === id);
    if (target) {
      const urls = [target.beforeUrl, target.url].filter((url): url is string => url !== null);
      urls.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = urlsRef.current.filter((url) => !urls.includes(url));
    }
    setResults((prev) => prev.filter((result) => result.id !== id));
  };

  const storePresets = (next: Preset[]) => {
    setCustomPresets(next);
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
    } catch {
      setNote("не удалось сохранить пресеты в браузере");
    }
  };

  const toggleEditor = () => {
    if (!editing) {
      setDraft(draftFrom(selected));
    }
    setEditing((value) => !value);
  };

  const createPreset = () => {
    const preset: Preset = {
      id: crypto.randomUUID(),
      label: draft.label.trim() || `Пресет ${DEFAULT_PRESETS.length + customPresets.length + 1}`,
      quality: int(draft.quality, 1, 100, 80),
      width: draft.width.trim() ? int(draft.width, 1, 20000, 0) || null : null,
      height:
        draft.width.trim() && draft.height.trim()
          ? int(draft.height, 1, 20000, 0) || null
          : null,
      fit: draft.fit,
      effort: int(draft.effort, 0, 6, 4),
    };
    storePresets([...customPresets, preset]);
    setPresetId(preset.id);
    setEditing(false);
    if (results.length) {
      void convert(preset);
    }
  };

  const deletePreset = () => {
    const fallback =
      DEFAULT_PRESETS.find((preset) => preset.id === DEFAULT_PRESET_ID) ?? DEFAULT_PRESETS[0];
    storePresets(customPresets.filter((preset) => preset.id !== presetId));
    setPresetId(fallback.id);
    if (results.length) {
      void convert(fallback);
    }
  };

  const close = () => dialogRef.current?.close();

  return (
    <div className="images">
      <button className="nav-link" onClick={() => dialogRef.current?.showModal()}>
        картинки
      </button>
      <dialog ref={dialogRef} className="modal images-modal" onClose={reset}>
        <div className="modal-head">
          <h2>картинки</h2>
          <button className="ghost" onClick={close}>
            ✕
          </button>
        </div>
        <div className="images-body">
          <div className="images-row">
            <button onClick={() => inputRef.current?.click()}>+ добавить</button>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/tiff,image/svg+xml"
              multiple
              hidden
              onChange={add}
            />
            <select
              value={presetId}
              disabled={busy}
              onChange={(event) => {
                const next = event.target.value;
                setPresetId(next);
                const preset = presets.find((item) => item.id === next);
                if (preset && results.length) {
                  void convert(preset);
                }
              }}
            >
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
            <button onClick={toggleEditor}>+ пресет</button>
            {customPresets.some((preset) => preset.id === presetId) ? (
              <button className="ghost" onClick={deletePreset}>
                удалить пресет
              </button>
            ) : null}
            <button
              className="primary"
              disabled={!files.length || busy}
              onClick={() => void convert()}
            >
              {busy ? "обработка…" : `обработать (${files.length})`}
            </button>
            {files.length > 0 || results.length > 0 ? (
              <button className="images-clear" onClick={reset}>
                очистить
              </button>
            ) : null}
          </div>
          {editing && (
            <div className="images-preset-editor">
              <label>
                название
                <input
                  value={draft.label}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, label: event.target.value }))
                  }
                />
              </label>
              <label>
                quality
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.quality}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, quality: event.target.value }))
                  }
                />
              </label>
              <label>
                width
                <input
                  type="number"
                  min={1}
                  placeholder="авто"
                  value={draft.width}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, width: event.target.value }))
                  }
                />
              </label>
              <label>
                height
                <input
                  type="number"
                  min={1}
                  placeholder="авто"
                  value={draft.height}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, height: event.target.value }))
                  }
                />
              </label>
              <label>
                fit
                <select
                  value={draft.fit}
                  onChange={(event) => {
                    const next = FIT_OPTIONS.find((fit) => fit === event.target.value) ?? draft.fit;
                    setDraft((prev) => ({ ...prev, fit: next }));
                  }}
                >
                  {FIT_OPTIONS.map((fit) => (
                    <option key={fit} value={fit}>
                      {fit}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                effort
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={draft.effort}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, effort: event.target.value }))
                  }
                />
              </label>
              <button className="primary" onClick={createPreset}>
                сохранить пресет
              </button>
              <button onClick={() => setEditing(false)}>отмена</button>
              <span className="sub">
                параметры sharp-cli; height работает только вместе с width
              </span>
            </div>
          )}
          {files.length > 0 && (
            <ul className="images-files">
              {files.map((file, index) => (
                <li key={`${file.name}:${file.size}:${file.lastModified}`}>
                  <span className="images-file">
                    {previews[index] && (
                      <img className="images-thumb" src={previews[index]} alt="" />
                    )}
                    <span className="images-name">{file.name}</span>
                  </span>
                  <span className="images-file-actions">
                    <span>{kb(file.size)}</span>
                    <button className="ghost images-remove" onClick={() => removeFile(index)}>
                      ✕
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {results.length > 0 && (
            <ul className="images-results">
              {results.map((result) => (
                <li key={result.id}>
                  <span className="images-pair">
                    <img className="images-thumb" src={result.beforeUrl} alt="до" />
                    {result.url && <img className="images-thumb" src={result.url} alt="после" />}
                  </span>
                  <span className="images-meta">
                    {result.url ? (
                      <a href={result.url} download={result.name}>
                        {result.name}
                      </a>
                    ) : (
                      <span className="images-name">{result.name}</span>
                    )}
                    <span className={result.error ? "images-error" : undefined}>
                      {result.error ??
                        `${kb(result.before)} → ${kb(result.after)} (${Math.max(0, Math.round(100 - (result.after / result.before) * 100))}%)`}
                    </span>
                    <button className="ghost images-remove" onClick={() => removeResult(result.id)}>
                      ✕
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="modal-actions">
          <span className="sub">{note}</span>
          <button onClick={close}>Закрыть</button>
          <button
            className="primary"
            disabled={saving || !results.some((result) => Boolean(result.url))}
            onClick={() => void save()}
          >
            {saving ? "сохранение…" : "сохранить в папку"}
          </button>
        </div>
      </dialog>
    </div>
  );
};
