import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { META } from "./flow-api.ts";
import type { InvokeResult } from "./flow-api.ts";
import { writeJsonAtomic } from "../../../flow-core/src/store.ts";

const SETTINGS_FILE = path.join(META, "ragflow.json");
const KEY_FILE = path.join(META, "ragflow.key");
const KEY_LEN = 32;
const IV_LEN = 12;
const TAG_LEN = 16;
const PAGE_SIZE = 100;
const MAX_PAGES = 100;
const TIMEOUT_MS = 15000;
const NOT_CONFIGURED = "RAGFlow не настроен: укажи url и api key";
const BROKEN_KEY = "ключ повреждён, введи заново";

interface StoredSettings {
  url: string;
  apiKeyEnc: string;
  datasetIds: string[];
}

export interface RagflowSettings {
  url: string;
  hasKey: boolean;
  datasetIds: string[];
}

export interface RagflowDataset {
  id: string;
  name: string;
  documentCount: number;
  chunkCount: number;
}

export interface RagflowDatasetsResult {
  ok: boolean;
  error?: string;
  datasets: RagflowDataset[];
}

export interface SaveRagflowSettingsInput {
  url: string;
  apiKey?: string | null;
  datasetIds: string[];
}

interface RagflowOk {
  ok: true;
  data: unknown;
  total: number | null;
}

interface RagflowFail {
  ok: false;
  error: string;
}

type RagflowResponse = RagflowOk | RagflowFail;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const describe = (value: unknown): string => (value instanceof Error ? value.message : String(value));

function readMasterKey(): Buffer | null {
  if (!fs.existsSync(KEY_FILE)) return null;
  try {
    const raw = Buffer.from(fs.readFileSync(KEY_FILE, "utf8").trim(), "base64");
    return raw.length === KEY_LEN ? raw : null;
  } catch {
    return null;
  }
}

function ensureMasterKey(): Buffer {
  const existing = readMasterKey();
  if (existing) return existing;
  const key = crypto.randomBytes(KEY_LEN);
  fs.mkdirSync(META, { recursive: true });
  fs.writeFileSync(KEY_FILE, key.toString("base64"), { mode: 0o600 });
  fs.chmodSync(KEY_FILE, 0o600);
  return key;
}

function encryptSecret(secret: string, key: Buffer): string {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return `v1:${iv.toString("base64")}:${body.toString("base64")}`;
}

function decryptSecret(enc: string, key: Buffer): string | null {
  const parts = enc.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const iv = Buffer.from(parts[1], "base64");
  const body = Buffer.from(parts[2], "base64");
  if (iv.length !== IV_LEN || body.length <= TAG_LEN) return null;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(body.subarray(body.length - TAG_LEN));
    const plain = Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_LEN)),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
}

function readStoredSettings(): StoredSettings | null {
  if (!fs.existsSync(SETTINGS_FILE)) return null;
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
    if (!isRecord(raw)) return null;
    return {
      url: typeof raw.url === "string" ? raw.url : "",
      apiKeyEnc: typeof raw.apiKeyEnc === "string" ? raw.apiKeyEnc : "",
      datasetIds: Array.isArray(raw.datasetIds)
        ? raw.datasetIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return null;
  }
}

function resolveApiKey(
  stored: StoredSettings | null
): { ok: true; apiKey: string } | { ok: false; error: string } {
  if (!stored || !stored.url || !stored.apiKeyEnc) return { ok: false, error: NOT_CONFIGURED };
  const key = readMasterKey();
  if (!key) return { ok: false, error: BROKEN_KEY };
  const apiKey = decryptSecret(stored.apiKeyEnc, key);
  if (!apiKey) return { ok: false, error: BROKEN_KEY };
  return { ok: true, apiKey };
}

function normalizeBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return trimmed;
  } catch {
    return "";
  }
}

async function send(
  base: string,
  apiKey: string,
  method: string,
  endpoint: string,
  body?: unknown
): Promise<RagflowResponse> {
  let status = 0;
  let text = "";
  try {
    const res = await fetch(`${base}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "error",
    });
    status = res.status;
    text = await res.text();
  } catch (error) {
    return { ok: false, error: `RAGFlow недоступен: ${describe(error)}` };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, error: `RAGFlow: ответ не JSON (${status})` };
  }
  if (!isRecord(payload)) return { ok: false, error: `RAGFlow: неожиданный ответ (${status})` };

  const code = typeof payload.code === "number" ? payload.code : Number(payload.code);
  if (!Number.isFinite(code)) {
    return { ok: false, error: `RAGFlow ${status}: ${text.slice(0, 200)}` };
  }
  if (code !== 0) {
    const message = typeof payload.message === "string" ? payload.message : `HTTP ${status}`;
    return { ok: false, error: `RAGFlow ${code}: ${message}` };
  }

  const total = typeof payload.total === "number" ? payload.total : null;
  return { ok: true, data: payload.data, total };
}

export async function ragflowRequest(
  method: string,
  endpoint: string,
  body?: unknown
): Promise<RagflowResponse> {
  const stored = readStoredSettings();
  const resolved = resolveApiKey(stored);
  if (!resolved.ok) return resolved;
  const base = normalizeBase(stored?.url ?? "");
  if (!base) return { ok: false, error: NOT_CONFIGURED };
  return send(base, resolved.apiKey, method, endpoint, body);
}

function toDataset(value: unknown): RagflowDataset | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id) return null;
  return {
    id: value.id,
    name: typeof value.name === "string" && value.name ? value.name : value.id,
    documentCount: typeof value.document_count === "number" ? value.document_count : 0,
    chunkCount: typeof value.chunk_count === "number" ? value.chunk_count : 0,
  };
}

export async function listDatasets(): Promise<RagflowDatasetsResult> {
  const datasets: RagflowDataset[] = [];
  let total: number | null = null;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await ragflowRequest("GET", `/api/v1/datasets?page=${page}&page_size=${PAGE_SIZE}`);
    if (!res.ok) return { ok: false, error: res.error, datasets: [] };
    const rows = Array.isArray(res.data) ? res.data : [];
    if (total === null && res.total !== null) total = res.total;
    for (const row of rows) {
      const dataset = toDataset(row);
      if (dataset) datasets.push(dataset);
    }
    if (rows.length < PAGE_SIZE) break;
    if (total !== null && datasets.length >= total) break;
  }
  return { ok: true, datasets };
}

export function getRagflowSettings(): RagflowSettings {
  const stored = readStoredSettings();
  if (!stored) return { url: "", hasKey: false, datasetIds: [] };
  return { url: stored.url, hasKey: resolveApiKey(stored).ok, datasetIds: stored.datasetIds };
}

export async function saveRagflowSettings(input: SaveRagflowSettingsInput): Promise<InvokeResult> {
  const url = normalizeBase(input.url);
  if (!url) return { ok: false, output: [], error: "url должен начинаться с http:// или https://" };

  const stored = readStoredSettings();
  let apiKeyEnc = stored?.apiKeyEnc ?? "";
  if (input.apiKey !== undefined && input.apiKey !== null) {
    const secret = input.apiKey.trim();
    apiKeyEnc = secret ? encryptSecret(secret, ensureMasterKey()) : "";
  }
  if (!apiKeyEnc) return { ok: false, output: [], error: "укажи api key" };

  const masterKey = readMasterKey();
  const apiKey = masterKey ? decryptSecret(apiKeyEnc, masterKey) : null;
  if (!apiKey) return { ok: false, output: [], error: BROKEN_KEY };

  const probe = await send(url, apiKey, "GET", "/api/v1/datasets?page=1&page_size=1");
  if (!probe.ok) return { ok: false, output: [], error: probe.error };

  const datasetIds = Array.from(new Set(input.datasetIds.map((id) => id.trim()).filter(Boolean)));
  fs.mkdirSync(META, { recursive: true });
  writeJsonAtomic(SETTINGS_FILE, { url, apiKeyEnc, datasetIds });
  return {
    ok: true,
    output: [`настройки RAGFlow сохранены: ${url}; датасетов: ${datasetIds.length}`],
  };
}
