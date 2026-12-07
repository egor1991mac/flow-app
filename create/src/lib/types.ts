export type { Task } from "../../../flow-core/src/types.ts";

export interface IntakeResponse {
  ok: boolean;
  id?: string | null;
  type?: string | null;
  ytType?: string | null;
  state?: string | null;
  summary?: string | null;
  description?: string | null;
  parentId?: string | null;
  parentError?: string | null;
  parentSource?: string | null;
  error?: string | null;
}

export interface RepoConfig {
  kind?: string | null;
  pair: string | null;
  service?: string | null;
}

export interface AppConfig {
  repos: Record<string, RepoConfig>;
  [key: string]: unknown;
}

export interface InvokeResult {
  ok: boolean;
  output: string[];
  error?: string | null;
  err?: string[] | null;
}

export interface YtGrillData {
  ytGrill: {
    path: string;
    content: string;
  };
}

export interface GrillLaunch {
  ok: boolean;
  error: string | null;
  path: string;
}