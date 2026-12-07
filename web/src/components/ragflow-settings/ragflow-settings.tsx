"use client";

import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useMemo, useState } from "react";

import {
  MUTATION_SAVE_RAGFLOW_SETTINGS,
  QUERY_RAGFLOW_DATASETS,
  QUERY_RAGFLOW_SETTINGS,
} from "@/lib/graphql/documents";

import type {
  InvokeResult,
  RagflowDatasetsResult,
  RagflowSettings as RagflowSettingsValue,
} from "@/lib/types";
import type { FC } from "react";

interface SettingsData {
  ragflowSettings: RagflowSettingsValue;
}

interface DatasetsData {
  ragflowDatasets: RagflowDatasetsResult;
}

interface SaveData {
  saveRagflowSettings: InvokeResult;
}

export const RagflowSettings: FC = () => {
  const { data, loading, refetch } = useQuery<SettingsData>(QUERY_RAGFLOW_SETTINGS);
  const [save, { loading: saving }] = useMutation<SaveData>(MUTATION_SAVE_RAGFLOW_SETTINGS);
  const [url, setUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [prompt, setPrompt] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [msg, setMsg] = useState("");

  const settings = data?.ragflowSettings;
  const hasKey = Boolean(settings?.hasKey);
  const configured = Boolean(settings?.url && settings.hasKey);
  const datasetsQuery = useQuery<DatasetsData>(QUERY_RAGFLOW_DATASETS, { skip: !configured });
  const datasets = datasetsQuery.data?.ragflowDatasets.datasets ?? [];
  const datasetsError =
    datasetsQuery.error?.message ?? datasetsQuery.data?.ragflowDatasets.error ?? "";
  const savedIds = settings?.datasetIds ?? [];
  const unsaved =
    selected.length !== savedIds.length || selected.some((id) => !savedIds.includes(id));

  useEffect(() => {
    if (!settings) return;
    setUrl(settings.url);
    setSelected(settings.datasetIds);
    setPrompt(settings.defaultPrompt);
  }, [settings]);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return datasets;
    return datasets.filter((dataset) => dataset.name.toLowerCase().includes(needle));
  }, [datasets, filter]);

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((item) => item !== id) : [...cur, id]));

  const reload = async () => {
    await refetch();
    await datasetsQuery.refetch();
  };

  const submit = async (nextUrl: string, nextKey: string | null) => {
    try {
      const result = await save({
        variables: { url: nextUrl, apiKey: nextKey, datasetIds: selected, defaultPrompt: prompt },
      });
      const res = result.data?.saveRagflowSettings;
      if (!res?.ok) {
        setMsg("ошибка: " + (res?.error ?? "неизвестно"));
        return;
      }
      setApiKey("");
      await reload();
      setMsg((res.output ?? []).join("\n") || "сохранено");
    } catch (error) {
      setMsg("ошибка: " + (error instanceof Error ? error.message : String(error)));
    }
  };

  const saveSettings = () => {
    const secret = apiKey.trim();
    return submit(url, secret ? secret : null);
  };

  const saveSelection = () => submit(settings?.url ?? url, null);

  const renderList = () => {
    if (datasetsQuery.loading) {
      return (
        <p className="busy">
          <span className="spinner" /> загружаем…
        </p>
      );
    }
    if (datasetsError) return <p className="hint ragflow-error">{datasetsError}</p>;
    if (visible.length === 0) return <p className="empty">датасетов нет</p>;
    return (
      <ul className="ragflow-list">
        {visible.map((dataset) => (
          <li key={dataset.id}>
            <label className="ragflow-row">
              <input
                type="checkbox"
                checked={selected.includes(dataset.id)}
                onChange={() => toggle(dataset.id)}
              />
              <span className="ragflow-name">{dataset.name}</span>
              <span className="ragflow-counts">
                {dataset.documentCount} док. · {dataset.chunkCount} чанков
              </span>
            </label>
          </li>
        ))}
      </ul>
    );
  };

  const renderDatasets = () => (
    <section>
      <div className="ragflow-datasets-head">
        <h3>датасеты</h3>
        <input
          className="ragflow-filter"
          value={filter}
          placeholder="фильтр по имени"
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="sub">выбрано {selected.length}</span>
        {unsaved ? (
          <span className="sub ragflow-error">выбор не сохранён — поиск идёт по сохранённым датасетам</span>
        ) : null}
        <button disabled={saving} onClick={() => void saveSelection()}>
          Сохранить выбор
        </button>
      </div>
      {renderList()}
    </section>
  );

  const renderEmpty = () => {
    if (settings?.url) {
      return <p className="empty">ключ не сохранён или повреждён — введи api key заново</p>;
    }
    return <p className="empty">настройки не заданы — укажи url и api key</p>;
  };

  const renderBody = () => {
    if (loading) {
      return (
        <p className="busy">
          <span className="spinner" /> загружаем…
        </p>
      );
    }
    return (
      <>
        <div className="ragflow-form">
          <label>
            URL
            <input
              value={url}
              placeholder="https://ragflow.example"
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <label>
            API key
            <input
              type="password"
              value={apiKey}
              placeholder={hasKey ? "ключ сохранён" : "api key"}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <label className="ragflow-prompt">
            Промпт по умолчанию
            <textarea
              value={prompt}
              rows={3}
              placeholder="что искать в базе знаний — вопрос к RAGFlow по умолчанию"
              onChange={(e) => setPrompt(e.target.value)}
            />
          </label>
        </div>
        {configured ? renderDatasets() : renderEmpty()}
      </>
    );
  };

  return (
    <>
      <div className="access-head">
        <h2>RAGFlow</h2>
        <span className="sub">
          url и api key базы знаний; выбранные датасеты используются для работы с RAGFlow
        </span>
        <button className="primary" disabled={saving || loading} onClick={() => void saveSettings()}>
          Сохранить
        </button>
      </div>
      {renderBody()}
      {msg ? <p className="hint">{msg}</p> : null}
    </>
  );
};
