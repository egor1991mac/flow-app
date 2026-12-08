"use client";

import { useEffect, useRef, useState } from "react";

import type { ChangeEvent, CSSProperties, FC, PointerEvent } from "react";

const FIT_OPTIONS = ["inside", "cover", "contain", "fill", "outside"] as const;
const MODES = ["lossy", "lossless", "near"] as const;
const WEBP_PRESETS = ["default", "photo", "picture", "drawing", "icon", "text"] as const;
const CHROMAS = ["4:2:0", "4:4:4"] as const;
const FORMATS = ["webp", "avif"] as const;
const ROTATES = ["0", "90", "180", "270"] as const;
const KERNELS = [
  "nearest",
  "linear",
  "cubic",
  "mitchell",
  "lanczos2",
  "lanczos3",
  "mks2013",
  "mks2021",
] as const;
const POSITIONS = [
  "centre",
  "north",
  "east",
  "south",
  "west",
  "northeast",
  "southeast",
  "southwest",
  "northwest",
  "entropy",
  "attention",
] as const;

type Fit = (typeof FIT_OPTIONS)[number];
type Mode = (typeof MODES)[number];
type WebpPreset = (typeof WEBP_PRESETS)[number];
type Chroma = (typeof CHROMAS)[number];
type Format = (typeof FORMATS)[number];
type Kernel = (typeof KERNELS)[number];
type Position = (typeof POSITIONS)[number];

interface Preset {
  id: string;
  label: string;
  quality: number;
  width: number | null;
  height: number | null;
  fit: Fit;
  effort: number;
}

interface BaseSettings {
  quality: string;
  width: string;
  height: string;
  fit: Fit;
  effort: string;
}

interface Settings extends BaseSettings {
  mode: Mode;
  alphaQuality: string;
  preset: WebpPreset;
  chroma: Chroma;
  progressive: boolean;
  metadata: boolean;
  smartSubsample: boolean;
  withoutEnlargement: boolean;
  autoOrient: boolean;
  kernel: Kernel;
  position: Position;
  format: Format;
  rotate: string;
  sharpen: string;
  blur: string;
}

interface PresetDraft extends BaseSettings {
  label: string;
}


const DEFAULT_PRESET_ID = "web";

const DEFAULT_PRESETS: Preset[] = [
  { id: "max", label: "Максимум 90", quality: 90, width: null, height: null, fit: "inside", effort: 4 },
  { id: DEFAULT_PRESET_ID, label: "Веб 80", quality: 80, width: null, height: null, fit: "inside", effort: 4 },
  { id: "light", label: "Лёгкий 65", quality: 65, width: null, height: null, fit: "inside", effort: 4 },
  { id: "thumb", label: "Миниатюра 45", quality: 45, width: null, height: null, fit: "inside", effort: 4 },
];

const PRESETS_KEY = "flow.images.presets";

const SCREEN_WIDTHS = [360, 768, 1024, 1440, 1920] as const;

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

const settingsFrom = (preset: Preset): Settings => ({
  quality: String(preset.quality),
  width: preset.width ? String(preset.width) : "",
  height: preset.height ? String(preset.height) : "",
  fit: preset.fit,
  effort: String(preset.effort),
  mode: "lossy",
  alphaQuality: "80",
  preset: "default",
  chroma: "4:2:0",
  progressive: false,
  metadata: false,
  smartSubsample: false,
  withoutEnlargement: false,
  autoOrient: false,
  kernel: "lanczos3",
  position: "centre",
  format: "webp",
  rotate: "0",
  sharpen: "0",
  blur: "0",
});

const draftFrom = (preset: Preset): PresetDraft => ({
  label: preset.label,
  ...settingsFrom(preset),
});

const int = (value: string, min: number, max: number, fallback: number) => {
  const parsed = Math.round(Number(value));
  if (!value.trim() || !Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
};

const pickOption = <T extends string>(options: readonly T[], value: string, fallback: T): T =>
  options.find((item) => item === value) ?? fallback;

interface ConvertedFile {
  id: string;
  name: string;
  before: number;
  after: number;
  beforeUrl: string;
  url: string | null;
  error: string | null;
  compare: number;
  size: { width: number; height: number } | null;
  file: File;
  settings: Settings;
}

const kb = (bytes: number) => `${Math.round(bytes / 1024)} КБ`;

const safeFileName = (name: string, fallback: string): string => {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .trim()
    .replace(/^\.+$/, "")
    .replace(/[. ]+$/, "");
  return cleaned || fallback;
};

interface RangeFieldProps {
  label: string;
  hint: string;
  value: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: string) => void;
}

const RangeField: FC<RangeFieldProps> = ({ label, hint, value, min, max, step = 1, onChange }) => (
  <label className="images-field" title={hint}>
    <span>
      {label}
      <b>{value || "0"}</b>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value || "0"}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);

interface NumberFieldProps {
  label: string;
  hint: string;
  value: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: string) => void;
}

const NumberField: FC<NumberFieldProps> = ({ label, hint, value, min, max, step = 10, onChange }) => (
  <label className="images-field" title={hint}>
    <span>{label}</span>
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      placeholder="авто"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);

interface SelectFieldProps {
  label: string;
  hint: string;
  value: string;
  options: readonly string[];
  labels?: Record<string, string>;
  onChange: (value: string) => void;
}

const SelectField: FC<SelectFieldProps> = ({
  label,
  hint,
  value,
  options,
  labels,
  onChange,
}) => (
  <label className="images-field" title={hint}>
    <span>{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => (
        <option key={option} value={option}>
          {labels?.[option] ?? option}
        </option>
      ))}
    </select>
  </label>
);

interface CheckFieldProps {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const CheckField: FC<CheckFieldProps> = ({ label, hint, checked, onChange }) => (
  <label className="images-field images-check" title={hint}>
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    {label}
  </label>
);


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
  const [preview, setPreview] = useState<ConvertedFile | null>(null);
  const [screenWidth, setScreenWidth] = useState<number>(SCREEN_WIDTHS[SCREEN_WIDTHS.length - 1]);
  const [zoom, setZoom] = useState(100);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLDialogElement>(null);
  const urlsRef = useRef<string[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const versionRef = useRef<Record<string, number>>({});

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
      timersRef.current.forEach((timer) => clearTimeout(timer));
    },
    []
  );

  const queryFrom = (settings: Settings) => {
    const query = new URLSearchParams({
      quality: String(int(settings.quality, 1, 100, 80)),
      effort: String(int(settings.effort, 0, 6, 4)),
      fit: settings.fit,
      mode: settings.mode,
      alphaQuality: String(int(settings.alphaQuality, 0, 100, 80)),
      preset: settings.preset,
      chroma: settings.chroma,
      kernel: settings.kernel,
      position: settings.position,
      format: settings.format,
      rotate: settings.rotate,
      sharpen: String(int(settings.sharpen, 0, 10, 0)),
      blur: String(int(settings.blur, 0, 20, 0)),
    });
    if (settings.progressive) {
      query.set("progressive", "1");
    }
    if (settings.metadata) {
      query.set("metadata", "1");
    }
    if (settings.smartSubsample) {
      query.set("smartSubsample", "1");
    }
    if (settings.withoutEnlargement) {
      query.set("withoutEnlargement", "1");
    }
    if (settings.autoOrient) {
      query.set("autoOrient", "1");
    }
    const width = settings.width.trim() ? int(settings.width, 1, 20000, 0) : 0;
    if (width) {
      query.set("width", String(width));
      const height = settings.height.trim() ? int(settings.height, 1, 20000, 0) : 0;
      if (height) {
        query.set("height", String(height));
      }
    }
    return query;
  };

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
    const settings = settingsFrom(preset);
    const query = queryFrom(settings);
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
          compare: 50,
          size: null,
          file,
          settings,
        });
        continue;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      created.push(url);
      next.push({
        id: crypto.randomUUID(),
        name: `${file.name.replace(/\.[^.]+$/, "")}.${settings.format}`,
        before: file.size,
        after: blob.size,
        beforeUrl,
        url,
        error: null,
        compare: 50,
        size: null,
        file,
        settings,
      });
    }
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = created;
    setResults(next);
    setBusy(false);
  };

  const reconvert = async (id: string, file: File, settings: Settings, previousUrl: string | null) => {
    const version = (versionRef.current[id] ?? 0) + 1;
    versionRef.current[id] = version;
    const response = await fetch(`/api/convert?${queryFrom(settings).toString()}`, {
      method: "POST",
      headers: { "content-type": file.type || "application/octet-stream" },
      body: file,
    });
    if (versionRef.current[id] !== version) {
      return;
    }
    if (!response.ok) {
      const error = await response.text();
      if (versionRef.current[id] !== version) {
        return;
      }
      setResults((prev) =>
        prev.map((result) =>
          result.id === id ? { ...result, url: null, after: 0, error } : result
        )
      );
      return;
    }
    const blob = await response.blob();
    if (versionRef.current[id] !== version) {
      return;
    }
    const url = URL.createObjectURL(blob);
    if (previousUrl) {
      URL.revokeObjectURL(previousUrl);
      urlsRef.current = urlsRef.current.filter((item) => item !== previousUrl);
    }
    urlsRef.current = [...urlsRef.current, url];
    setResults((prev) =>
      prev.map((result) =>
        result.id === id ? { ...result, url, after: blob.size, error: null } : result
      )
    );
    setPreview((prev) => (prev && prev.id === id ? { ...prev, url, after: blob.size } : prev));
  };

  const updateSettings = (id: string, patch: Partial<Settings>) => {
    const target = results.find((result) => result.id === id);
    if (!target) {
      return;
    }
    const settings = { ...target.settings, ...patch };
    setResults((prev) => prev.map((result) => (result.id === id ? { ...result, settings } : result)));
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
    }
    timersRef.current.set(
      id,
      setTimeout(() => void reconvert(id, target.file, settings, target.url), 400)
    );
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
        const handle = await dir.getFileHandle(safeFileName(result.name, "image.webp"), { create: true });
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
    previewRef.current?.close();
    setPreview(null);
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = [];
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const removeResult = (id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    const target = results.find((result) => result.id === id);
    if (target) {
      const urls = [target.beforeUrl, target.url].filter((url): url is string => url !== null);
      urls.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = urlsRef.current.filter((url) => !urls.includes(url));
    }
    setResults((prev) => prev.filter((result) => result.id !== id));
  };

  const renameResult = (id: string, name: string) => {
    setResults((prev) => prev.map((result) => (result.id === id ? { ...result, name } : result)));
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

  const openPreview = (result: ConvertedFile) => {
    setPreview(result);
    previewRef.current?.showModal();
  };

  const dragCompare = (id: string) => (event: PointerEvent<HTMLSpanElement>) => {
    const element = event.currentTarget;
    if (event.type === "pointerdown") {
      element.setPointerCapture(event.pointerId);
    } else if (!element.hasPointerCapture(event.pointerId)) {
      return;
    }
    const rect = element.getBoundingClientRect();
    const value = ((event.clientX - rect.left) / rect.width) * 100;
    setResults((prev) =>
      prev.map((result) =>
        result.id === id
          ? { ...result, compare: Math.min(100, Math.max(0, Math.round(value))) }
          : result
      )
    );
  };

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
                  <span
                    className="images-pair"
                    style={{ "--split": `${result.compare}%` } as CSSProperties}
                    onPointerDown={dragCompare(result.id)}
                    onPointerMove={dragCompare(result.id)}
                  >
                    <img
                      className="images-thumb"
                      src={result.beforeUrl}
                      alt="до"
                      onLoad={(event) => {
                        const image = event.currentTarget;
                        const size = {
                          width: image.naturalWidth,
                          height: image.naturalHeight,
                        };
                        setResults((prev) =>
                          prev.map((item) =>
                            item.id === result.id && !item.size ? { ...item, size } : item
                          )
                        );
                      }}
                    />
                    {result.size ? (
                      <span className="images-size">
                        {result.size.width}×{result.size.height}
                      </span>
                    ) : null}
                    {result.url ? (
                      <>
                        <img
                          className="images-thumb images-after"
                          src={result.url}
                          alt="после"
                        />
                        <span className="images-divider" />
                        <button
                          type="button"
                          className="ghost images-expand"
                          aria-label="увеличить"
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={() => openPreview(result)}
                        >
                          ⤢
                        </button>
                      </>
                    ) : null}
                  </span>
                  <span className="images-meta">
                    <input
                      className="images-name-input"
                      value={result.name}
                      aria-label="имя файла"
                      onChange={(event) => renameResult(result.id, event.target.value)}
                    />
                    {result.url ? (
                      <a
                        className="images-download"
                        href={result.url}
                        download={result.name}
                        aria-label="скачать"
                      >
                        ↓
                      </a>
                    ) : null}
                    <span className={result.error ? "images-error" : undefined}>
                      {result.error ??
                        `${kb(result.before)} → ${kb(result.after)} (${Math.max(0, Math.round(100 - (result.after / result.before) * 100))}%)`}
                    </span>
                    <button className="ghost images-remove" onClick={() => removeResult(result.id)}>
                      ✕
                    </button>
                  </span>
                  <details className="images-settings">
                    <summary>настройки</summary>
                    <div className="images-settings-grid">
                      <RangeField
                        label="качество"
                        hint="Качество сжатия 1–100; в режимах lossless/near-lossless почти не влияет"
                        value={result.settings.quality}
                        min={1}
                        max={100}
                        onChange={(quality) => updateSettings(result.id, { quality })}
                      />
                      <RangeField
                        label="effort"
                        hint="Усилие кодека 0–6: больше — меньше файл и дольше обработка"
                        value={result.settings.effort}
                        min={0}
                        max={6}
                        onChange={(effort) => updateSettings(result.id, { effort })}
                      />
                      <NumberField
                        label="ширина"
                        hint="Ширина в px; 0 или пусто — без ресайза. Ресайз включается только вместе с шириной"
                        value={result.settings.width}
                        min={0}
                        max={20000}
                        step={1}
                        onChange={(width) => updateSettings(result.id, { width })}
                      />
                      <NumberField
                        label="высота"
                        hint="Высота в px; 0 или пусто — по пропорции. Работает только вместе с шириной"
                        value={result.settings.height}
                        min={0}
                        max={20000}
                        step={1}
                        onChange={(height) => updateSettings(result.id, { height })}
                      />
                      <RangeField
                        label="alphaQuality"
                        hint="Качество альфа-канала 0–100: влияет на прозрачные области"
                        value={result.settings.alphaQuality}
                        min={0}
                        max={100}
                        onChange={(alphaQuality) =>
                          updateSettings(result.id, { alphaQuality })
                        }
                      />
                      <RangeField
                        label="sharpen"
                        hint="Резкость (sigma) 0–10; 0 — выключено"
                        value={result.settings.sharpen}
                        min={0}
                        max={10}
                        onChange={(sharpen) => updateSettings(result.id, { sharpen })}
                      />
                      <RangeField
                        label="blur"
                        hint="Размытие (sigma) 0–20; 0 — выключено"
                        value={result.settings.blur}
                        min={0}
                        max={20}
                        onChange={(blur) => updateSettings(result.id, { blur })}
                      />
                      <SelectField
                        label="режим"
                        hint="lossy — с потерями, lossless — без потерь, near — почти без потерь"
                        value={result.settings.mode}
                        options={MODES}
                        labels={{ lossless: "lossless", lossy: "lossy", near: "near-lossless" }}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            mode: pickOption(MODES, value, result.settings.mode),
                          })
                        }
                      />
                      <SelectField
                        label="fit"
                        hint="Как вписывать в width/height: inside — вписать, cover — заполнить с обрезкой, contain — с подложкой, fill — растянуть"
                        value={result.settings.fit}
                        options={FIT_OPTIONS}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            fit: pickOption(FIT_OPTIONS, value, result.settings.fit),
                          })
                        }
                      />
                      <SelectField
                        label="пресет"
                        hint="Пресет фильтрации webp: default, photo, picture, drawing, icon, text"
                        value={result.settings.preset}
                        options={WEBP_PRESETS}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            preset: pickOption(WEBP_PRESETS, value, result.settings.preset),
                          })
                        }
                      />
                      <SelectField
                        label="хром"
                        hint="Хрома-субдискретизация: 4:2:0 — меньше файл, 4:4:4 — чётче цветные края и мелкий текст"
                        value={result.settings.chroma}
                        options={CHROMAS}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            chroma: pickOption(CHROMAS, value, result.settings.chroma),
                          })
                        }
                      />
                      <SelectField
                        label="ядро"
                        hint="Kernel интерполяции при ресайзе: lanczos3 резче, mitchell мягче, nearest без сглаживания"
                        value={result.settings.kernel}
                        options={KERNELS}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            kernel: pickOption(KERNELS, value, result.settings.kernel),
                          })
                        }
                      />
                      <SelectField
                        label="позиция"
                        hint="Точка привязки при cover/contain; entropy и attention выбирают область по содержимому"
                        value={result.settings.position}
                        options={POSITIONS}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            position: pickOption(POSITIONS, value, result.settings.position),
                          })
                        }
                      />
                      <SelectField
                        label="поворот"
                        hint="Поворот изображения по часовой стрелке; 0 — без поворота"
                        value={result.settings.rotate}
                        options={ROTATES}
                        labels={{ "0": "0°", "90": "90°", "180": "180°", "270": "270°" }}
                        onChange={(value) => updateSettings(result.id, { rotate: value })}
                      />
                      <SelectField
                        label="формат"
                        hint="Формат вывода: webp или avif (avif обычно легче при том же качестве)"
                        value={result.settings.format}
                        options={FORMATS}
                        onChange={(value) =>
                          updateSettings(result.id, {
                            format: pickOption(FORMATS, value, result.settings.format),
                          })
                        }
                      />
                      <CheckField
                        label="progressive"
                        hint="Прогрессивная (interlaced) загрузка — картинка проявляется постепенно"
                        checked={result.settings.progressive}
                        onChange={(progressive) =>
                          updateSettings(result.id, { progressive })
                        }
                      />
                      <CheckField
                        label="smartSubsample"
                        hint="Улучшенная цветовая субдискретизация 4:2:0 без потери резкости краёв"
                        checked={result.settings.smartSubsample}
                        onChange={(smartSubsample) =>
                          updateSettings(result.id, { smartSubsample })
                        }
                      />
                      <CheckField
                        label="metadata"
                        hint="Сохранить EXIF/XMP/IPTC из исходника; по умолчанию sharp их вырезает"
                        checked={result.settings.metadata}
                        onChange={(metadata) => updateSettings(result.id, { metadata })}
                      />
                      <CheckField
                        label="без увеличения"
                        hint="Не растягивать картинку, если она меньше заданных ширины и высоты"
                        checked={result.settings.withoutEnlargement}
                        onChange={(withoutEnlargement) =>
                          updateSettings(result.id, { withoutEnlargement })
                        }
                      />
                      <CheckField
                        label="по EXIF"
                        hint="Развернуть фото по EXIF-ориентации — снимки с телефона не будут лежать на боку"
                        checked={result.settings.autoOrient}
                        onChange={(autoOrient) => updateSettings(result.id, { autoOrient })}
                      />
                    </div>
                  </details>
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
      <dialog
        ref={previewRef}
        className="modal images-preview"
        onClose={() => setPreview(null)}
      >
        <div className="modal-head">
          <h2>{preview?.name}</h2>
          <button className="ghost" onClick={() => previewRef.current?.close()}>
            ✕
          </button>
        </div>
        <div className="images-preview-controls">
          {SCREEN_WIDTHS.map((width) => (
            <button
              key={width}
              className={width === screenWidth ? "primary" : undefined}
              onClick={() => setScreenWidth(width)}
            >
              {width}
            </button>
          ))}
          <label className="images-zoom-range">
            зум
            <input
              type="range"
              min={25}
              max={200}
              step={25}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
            <span className="sub">{zoom}%</span>
          </label>
        </div>
        <div className="images-preview-stage">
          {preview?.url ? (
            <img
              src={preview.url}
              alt=""
              style={{ width: `${Math.round((screenWidth * zoom) / 100)}px` }}
            />
          ) : null}
        </div>
        <div className="modal-actions">
          <span className="sub">
            {screenWidth} px · {zoom}%
          </span>
          <button onClick={() => previewRef.current?.close()}>Закрыть</button>
        </div>
      </dialog>
    </div>
  );
};
