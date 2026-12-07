"use client";

import { useApolloClient, useLazyQuery, useMutation, useQuery } from "@apollo/client";
import { useEffect, useRef, useState } from "react";

import { GrillEditor, grillTitle } from "@/components/grill-editor/grill-editor";
import {
  MUTATION_CREATE_TASK,
  MUTATION_EDIT_TASK,
  MUTATION_SWITCH_TASK,
  QUERY_BRANCH_NAMES,
  QUERY_BRANCH_PREVIEW,
  QUERY_CONFIG,
  QUERY_INTAKE,
  QUERY_TASK,
} from "@/lib/graphql/documents";

import type { AppConfig, BranchPreview, IntakeResponse, InvokeResult, Task } from "@/lib/types";
import type { FC } from "react";

interface CreateModalProps {
  open: boolean;
  initialId?: string | null;
  editId?: string | null;
  onClose: () => void;
  onCreated: (id: string) => Promise<void>;
}

interface CreateTaskInput {
  id: string;
  type: string;
  repos: string;
  parentId?: string | null;
  summary?: string | null;
  description?: string | null;
  fromBranch?: string | null;
  fromBase?: boolean | null;
}

interface SwitchTaskInput {
  id: string;
  repos: string;
  type?: string | null;
  summary?: string | null;
  description?: string | null;
  parentId?: string | null;
  from?: string | null;
}

interface EditTaskInput {
  id: string;
  title: string;
  description: string;
  mode: string;
  repos: string;
}

export const CreateModal: FC<CreateModalProps> = ({
  open,
  initialId,
  editId,
  onClose,
  onCreated,
}) => {
  const isEdit = !!editId;
  const ref = useRef<HTMLDialogElement | null>(null);
  const client = useApolloClient();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<"" | "worktree" | "switch" | "simple">("switch");
  const [link, setLink] = useState("");
  const [id, setId] = useState("");
  const [type, setType] = useState("task");
  const [summary, setSummary] = useState("");
  const [desc, setDesc] = useState("");
  const [parentId, setParentId] = useState("");
  const [previewKey, setPreviewKey] = useState({ id: "", type: "task", summary: "" });
  const [base, setBase] = useState("");
  const [baseOpen, setBaseOpen] = useState(false);
  const [baseQuery, setBaseQuery] = useState("");
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(false);
  const [locked, setLocked] = useState(false);
  const [msg, setMsg] = useState("");

  const { data: configData } = useQuery<{ config: AppConfig }>(QUERY_CONFIG, {
    skip: !open,
    fetchPolicy: "cache-and-network",
  });
  const { data: editData } = useQuery<{ task: Task | null }>(QUERY_TASK, {
    skip: !open || !editId,
    variables: { id: editId ?? "" },
  });
  const parentForBase = /^[A-Z]+-\d+$/i.test(parentId.trim()) ? parentId.trim() : null;
  const [previewDelay, setPreviewDelay] = useState(false);
  useEffect(() => {
    setPreviewDelay(false);
    const timer = setTimeout(() => setPreviewDelay(true), 300);
    return () => clearTimeout(timer);
  }, [id, type, summary]);
  const { data: previewData } = useQuery<
    { branchPreview: BranchPreview },
    { id: string; type: string; summary: string | null; parentId: string | null }
  >(QUERY_BRANCH_PREVIEW, {
    skip: !open || !previewDelay || !id.trim(),
    variables: {
      id: id.trim(),
      type,
      summary: summary.trim() || null,
      parentId: parentForBase,
    },
  });
  useEffect(() => {
    const timer = setTimeout(() => setBaseQuery(base), 300);
    return () => clearTimeout(timer);
  }, [base]);
  const baseNeedle = baseQuery.trim().length >= 3 ? baseQuery.trim() : "";
  const { data: branchesData } = useQuery<
    { branchNames: string[] },
    { parentId: string | null; part: string }
  >(QUERY_BRANCH_NAMES, {
    skip: !open || !baseNeedle,
    variables: { parentId: parentForBase, part: baseNeedle },
  });
  const [loadIntake] = useLazyQuery<{ intake: IntakeResponse }, { input: string }>(QUERY_INTAKE, {
    fetchPolicy: "network-only",
  });
  const [createMutation] = useMutation<{ createTask: InvokeResult }, { input: CreateTaskInput }>(
    MUTATION_CREATE_TASK
  );
  const [switchMutation] = useMutation<{ switchTask: InvokeResult }, { input: SwitchTaskInput }>(
    MUTATION_SWITCH_TASK
  );
  const [editMutation] = useMutation<{ editTask: InvokeResult }, { input: EditTaskInput }>(
    MUTATION_EDIT_TASK
  );

  const config = configData?.config ?? null;
  const hasRepos = Object.values(checked).some(Boolean);
  const preview = previewData?.branchPreview ?? null;
  const baseOptions = baseNeedle && baseOpen ? (branchesData?.branchNames ?? []).slice(0, 60) : [];
  const grillContext = id.trim()
    ? {
        id: id.trim(),
        url: /^https?:\/\//.test(link.trim()) ? link.trim() : null,
        summary: summary.trim() || null,
      }
    : null;

  useEffect(() => {
    if (!open) {
      return;
    }
    ref.current?.showModal();
    setSlug(`grill-${Date.now().toString(36)}`);
  }, [open]);

  useEffect(() => {
    if (!open || !editId) {
      return;
    }
    setId(editId);
    setLink(editId);
    setMsg("");
  }, [open, editId]);

  useEffect(() => {
    const task = editData?.task;
    if (!open || !editId || !task) {
      return;
    }
    const prefix = `${task.id}: `;
    setId(task.id);
    setType(task.type);
    setSummary(task.titleRu.startsWith(prefix) ? task.titleRu.slice(prefix.length) : task.titleRu);
    setDesc(task.description ?? "");
    setParentId(task.parentId ?? "");
    setMode(task.mode ?? "worktree");
    setChecked(Object.fromEntries(task.repos.map((repo) => [repo, true])));
  }, [open, editId, editData]);

  const close = () => {
    ref.current?.close();
    if (!isEdit) {
      setChecked({});
      setMode("switch");
      setBase("");
    }
    onClose();
  };

  const defaultBaseFor = (selected: Record<string, boolean>) => {
    const first = Object.keys(selected).find((repo) => selected[repo]);
    return first ? (config?.repos[first]?.baseBranch ?? "").replace(/^origin\//, "") : "";
  };

  const toggleRepo = (repo: string, pair: string | null) => {
    const prevDefault = defaultBaseFor(checked);
    const next = { ...checked, [repo]: !checked[repo] };
    if (mode === "worktree" && pair) {
      if (next[repo]) {
        next[pair] = true;
      } else {
        const stillNeeded = Object.entries(next).some(
          ([r, on]) => on && config?.repos[r]?.pair === pair
        );
        if (!stillNeeded) {
          next[pair] = false;
        }
      }
    }
    setChecked(next);
    const nextDefault = defaultBaseFor(next);
    if (!base.trim() || base === prevDefault) {
      setBase(nextDefault);
    }
  };

  const defaultBaseFromParent = async (parent: string) => {
    if (!parent) {
      return;
    }
    try {
      const t = await client.query<{ task: Task | null }>({
        query: QUERY_TASK,
        variables: { id: parent },
        fetchPolicy: "network-only",
      });
      if (t.data.task?.branch) {
        setBase(t.data.task.branch);
      }
    } catch {}
  };

  const loadFromYouTrack = async (input = link) => {
    if (!input.trim()) {
      setMsg("вставь ссылку на задачу YouTrack");
      return;
    }
    setLoading(true);
    setLocked(true);
    setMsg("читаю задачу…");
    try {
      const r = (await loadIntake({ variables: { input: input.trim() } })).data?.intake;
      if (!r || !r.ok) {
        setMsg("ошибка: " + (r?.error ?? "не удалось прочитать задачу"));
        return;
      }
      setId(r.id ?? "");
      setType(r.type ?? "task");
      setSummary(r.summary ?? "");
      setDesc(r.description ?? "");
      setParentId(r.parentId ?? "");
      setMsg(
        `заполнено из YouTrack: ${r.id ?? ""} · ${r.ytType ?? "тип не задан"} · ${r.state ?? ""}` +
          (r.parentSource ? ` · Фича: ${r.parentId} (${r.parentSource})` : "") +
          (r.parentError ? ` · ${r.parentError}` : "")
      );
      await defaultBaseFromParent(r.parentId ?? "");
    } catch (e) {
      setMsg("ошибка связи с сервером: " + String((e as Error).message ?? e));
    } finally {
      setLoading(false);
      setLocked(false);
    }
  };

  useEffect(() => {
    if (!open || !initialId) {
      return;
    }
    setLink(initialId);
    void loadFromYouTrack(initialId);
  }, [open, initialId]);

  const save = async () => {
    if (!editId) {
      return;
    }
    const repos = Object.entries(checked)
      .filter(([, on]) => on)
      .map(([r]) => r)
      .join(",");
    if (!summary.trim()) {
      setMsg("укажи название");
      return;
    }
    if (!mode) {
      setMsg("выбери режим");
      return;
    }
    if (!repos) {
      setMsg("выбери хотя бы один репозиторий");
      return;
    }
    setMsg("сохраняю…");
    const res = await editMutation({
      variables: {
        input: { id: editId, title: summary.trim(), description: desc, mode, repos },
      },
    });
    const result = res.data?.editTask;
    if (result?.ok) {
      await onCreated(editId);
      close();
    } else {
      setMsg("ошибка: " + (result?.error ?? ""));
    }
  };

  const create = async () => {
    const repos = Object.entries(checked)
      .filter(([, on]) => on)
      .map(([r]) => r)
      .join(",");
    if (!mode) {
      setMsg("выбери режим");
      return;
    }
    if (!repos) {
      setMsg("выбери хотя бы один репозиторий");
      return;
    }
    if (!base.trim()) {
      setMsg("укажи основу");
      return;
    }
    if (mode === "switch") {
      setMsg("создаю план: ветка и окружение появятся по кнопке «Старт»…");
      const res = await switchMutation({
        variables: {
          input: {
            id,
            type,
            summary,
            description: desc,
            parentId: parentId.trim() || null,
            from: base.trim(),
            repos,
          },
        },
      });
      const result = res.data?.switchTask;
      setMsg(
        result?.ok ? "готово: " + result.output.join("; ") : "ошибка: " + (result?.error ?? "")
      );
      if (result?.ok) {
        await onCreated(id);
        setTimeout(close, 800);
      }
      return;
    }
    if (!id.trim()) {
      setMsg("укажи ID задачи");
      return;
    }
    setMsg("создаю план: копии и стек появятся по кнопке «Старт»…");
    const res = await createMutation({
      variables: {
        input: {
          id: id.trim(),
          type,
          repos,
          parentId: parentId.trim() || null,
          summary,
          description: desc,
          fromBranch: base.trim() || null,
        },
      },
    });
    const result = res.data?.createTask;
    if (result?.ok) {
      await onCreated(id.trim());
      close();
    } else {
      setMsg("ошибка: " + (result?.error ?? ""));
    }
  };

  return (
    <dialog
      ref={ref}
      className="modal split"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
        }
      }}
    >
      <div className="modal-head">
        <h2>{isEdit ? "Редактировать задачу" : "Новая задача"}</h2>
        <button className="ghost" onClick={close}>
          ✕
        </button>
      </div>
      <div className="modal-split">
        <div className="modal-grid">
          <label className="wide">
            <span className="form-title required">Репозитории</span>
            <span className="repo-list">
              {Object.entries(config?.repos ?? {}).map(([repo, cfg]) => (
                <label key={repo}>
                  <input
                    type="checkbox"
                    checked={!!checked[repo]}
                    disabled={locked}
                    onChange={() => toggleRepo(repo, cfg.pair)}
                  />
                  {repo}
                </label>
              ))}
            </span>
            <span className="field-note">
              {isEdit
                ? "тип и Фича не меняются; новые репозитории получат worktree, снятые — потеряют копию, стек будет остановлен, Старт пересоберёт env/compose"
                : mode === "worktree"
                  ? "выбери репозиторий и режим; пары ui→api подхватываются автоматически"
                  : "сначала выбери репозиторий; пары не добавляются: только отмеченные"}
            </span>
          </label>
          {isEdit ? null : (
            <label className="wide">
              <span className="form-title">Ссылка на YouTrack</span>
              <span className="inline-row">
                <input
                  value={link}
                  placeholder="https://youtrack.realt.by/issue/REALT-…"
                  disabled={locked}
                  onChange={(e) => setLink(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void loadFromYouTrack();
                    }
                  }}
                />
                <button
                  className={loading ? "loading" : ""}
                  disabled={loading}
                  onClick={() => void loadFromYouTrack()}
                >
                  Загрузить
                </button>
              </span>
            </label>
          )}
          <label>
            <span className={`form-title${isEdit ? "" : " required"}`}>ID</span>
            <input
              value={id}
              disabled={locked || isEdit}
              onChange={(e) => setId(e.target.value)}
            />
          </label>
          <label>
            <span className="form-title">Тип</span>
            <select
              value={type}
              disabled={locked || isEdit}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="task">task</option>
              <option value="bug">bug</option>
              <option value="story">story</option>
            </select>
          </label>
          <label className="wide">
            <span className="form-title required">Название</span>
            <input value={summary} disabled={locked} onChange={(e) => setSummary(e.target.value)} />
          </label>
          <label className="wide">
            <span className="form-title">Ветки</span>
            <span className="branch-preview">
              <span>
                задача:{" "}
                <code>{preview?.branch || "заполнится после ID и названия"}</code>
              </span>
              {preview?.featureBranch ? (
                <span>
                  фича: <code>{preview.featureBranch}</code>
                  {preview.featureExists ? "" : " — будет создана"}
                </span>
              ) : null}
            </span>
          </label>
          {isEdit ? null : (
            <label className="wide">
              <span className="form-title required">Основа: от какой ветки отвести</span>
              <span className="combo">
                <input
                  value={base}
                  placeholder={hasRepos ? "" : "сначала выбери репозиторий"}
                  disabled={locked || !hasRepos}
                  onChange={(e) => {
                    setBase(e.target.value);
                    setBaseOpen(true);
                  }}
                  onFocus={() => setBaseOpen(true)}
                  onBlur={() => setBaseOpen(false)}
                />
                {baseOptions.length > 0 ? (
                  <span className="combo-list">
                    {baseOptions.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setBase(b);
                          setBaseOpen(false);
                        }}
                      >
                        {b}
                      </button>
                    ))}
                  </span>
                ) : null}
              </span>
              <span className="field-note">
                по умолчанию — baseBranch выбранного репозитория; из Фичи задачи подставляется её
                ветка; подсказки — от 3 введённых символов; если основы нет в репозитории — фолбэк на
                baseBranch с предупреждением
              </span>
            </label>
          )}
        </div>
        <div className="modal-grid side">
          <label className="wide">
            <span className="form-title">Описание</span>
            <GrillEditor
              open={open}
              slug={slug}
              context={grillContext}
              value={desc}
              disabled={locked}
              autoWatch={!isEdit}
              onChange={setDesc}
              onResult={(markdown) => {
                setDesc(markdown);
                setSummary((prev) => prev || grillTitle(markdown));
              }}
            />
          </label>
        </div>
      </div>
      <div className="modal-actions">
        <span className="sub">{msg}</span>
        <button onClick={close}>Отмена</button>
        <button
          className="primary"
          disabled={locked}
          onClick={() => void (isEdit ? save() : create())}
        >
          {isEdit ? "Сохранить" : "Создать"}
        </button>
      </div>
    </dialog>
  );
};
