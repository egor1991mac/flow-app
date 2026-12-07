"use client";

import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useState } from "react";

import { MUTATION_SAVE_ACCESS, QUERY_ACCESS } from "@/lib/graphql/documents";

import type { AccessEntry, InvokeResult } from "@/lib/types";
import type { FC } from "react";

interface AccessData {
  access: AccessEntry[];
}

interface SaveAccessData {
  saveAccess: InvokeResult;
}

export const AccessTable: FC = () => {
  const { data, loading, refetch } = useQuery<AccessData>(QUERY_ACCESS);
  const [saveAccess, { loading: saving }] = useMutation<SaveAccessData>(MUTATION_SAVE_ACCESS);
  const [rows, setRows] = useState<AccessEntry[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (data?.access) {
      setRows(
        data.access.map((e) => ({
          repos: [...e.repos],
          role: e.role,
          login: e.login,
          password: e.password,
        }))
      );
    }
  }, [data]);

  const update = (index: number, patch: Partial<AccessEntry>) =>
    setRows((cur) => cur.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setMsg("скопировано");
    } catch {
      setMsg("буфер недоступен");
    }
  };

  const save = async () => {
    const entries = rows.map((row) => ({
      repos: row.repos,
      role: row.role,
      login: row.login,
      password: row.password,
    }));
    try {
      const result = await saveAccess({ variables: { taskId: null, entries } });
      const res = result.data?.saveAccess;
      if (res?.ok) {
        await refetch();
        setMsg((res.output ?? []).join("\n") || "сохранено");
      } else {
        setMsg("ошибка: " + (res?.error ?? "неизвестно"));
      }
    } catch (error) {
      setMsg("ошибка: " + (error instanceof Error ? error.message : String(error)));
    }
  };

  return (
    <>
      <div className="access-head">
        <h2>Доступы</h2>
        <span className="sub">
          общий список для всех задач; репозитории через запятую — к каким клиентским репозиториям относится
          запись
        </span>
        <button
          onClick={() => setRows((cur) => [...cur, { repos: [], role: "", login: "", password: "" }])}
        >
          + доступ
        </button>
        <button className="primary" disabled={saving} onClick={() => void save()}>
          Сохранить
        </button>
      </div>
      {loading ? (
        <p className="busy">
          <span className="spinner" /> загружаем…
        </p>
      ) : (
        <table className="access-table">
          <thead>
            <tr>
              <th>Роль</th>
              <th>Логин</th>
              <th>Пароль</th>
              <th>Репозитории</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td>
                  <input value={row.role} onChange={(e) => update(i, { role: e.target.value })} />
                </td>
                <td>
                  <div className="access-cell">
                    <input value={row.login} onChange={(e) => update(i, { login: e.target.value })} />
                    <button className="mini" title="скопировать логин" onClick={() => void copy(row.login)}>
                      ⧉
                    </button>
                  </div>
                </td>
                <td>
                  <div className="access-cell">
                    <input
                      type="password"
                      value={row.password}
                      onChange={(e) => update(i, { password: e.target.value })}
                    />
                    <button
                      className="mini"
                      title="скопировать пароль"
                      onClick={() => void copy(row.password)}
                    >
                      ⧉
                    </button>
                  </div>
                </td>
                <td>
                  <input
                    value={row.repos.join(", ")}
                    onChange={(e) =>
                      update(i, {
                        repos: e.target.value
                          .split(",")
                          .map((r) => r.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </td>
                <td>
                  <button
                    className="mini"
                    title="удалить строку"
                    onClick={() => setRows((cur) => cur.filter((_, idx) => idx !== i))}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!loading && rows.length === 0 ? <p className="empty">доступов нет</p> : null}
      {msg ? <p className="hint">{msg}</p> : null}
      <p className="hint">
        После сохранения AGENTS.md активных задач пересобирается: в таблице репозиториев появляется колонка
        «Доступы», ниже — блок с логинами и паролями.
      </p>
    </>
  );
};
