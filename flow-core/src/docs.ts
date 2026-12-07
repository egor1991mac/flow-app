import fs from "node:fs";
import path from "node:path";
import type { Config, Task } from "./types.ts";

export function repoWebUrl(remote: string | null): string | null {
  if (!remote) return null;
  const m = /^(?:git@|ssh:\/\/git@|https?:\/\/)([^:/]+)[:/](.+)$/.exec(remote.trim());
  if (!m) return null;
  return `https://${m[1]}/${m[2].replace(/\.git$/, "")}`;
}

export function writeSpec(ws: string, task: Task, refresh = false): void {
  const file = path.join(ws, "TASK.md");
  const desc = (task.description ?? "").trim();
  if (fs.existsSync(file) && !refresh) return;
  const header = `# ${task.titleRu}\n\n> Задача: https://youtrack.realt.by/issue/${task.id}\n> Ветка: \`${task.branch}\`\n\n`;
  const body = header + (desc ? `${desc}\n` : "Описание не заполнено.\n");
  fs.writeFileSync(file, body);
}

export function writeAgents(
  ws: string,
  task: Task,
  feature: Task | null,
  opts: { repoDir?: (repo: string) => string; repos?: Config["repos"]; access?: Config["access"] } = {}
): void {
  const file = path.join(ws, "AGENTS.md");
  const endpoints = Object.entries(task.endpoints);
  const lines: string[] = [];
  lines.push("<!-- orca-flow:start -->");
  lines.push(`# ${task.titleRu}`, "");
  lines.push(`- Тип: ${task.type}`);
  lines.push(`- Задача: https://youtrack.realt.by/issue/${task.id}`);
  lines.push(`- Ветка: \`${task.branch}\``);
  lines.push(`- Workspace: \`${ws}\``);
  lines.push(`- Реестр: \`flow state show ${task.id}\``, "");
  if (task.parentId) {
    lines.push("## Фича", "");
    if (task.parentExternal || !feature) lines.push(`- \`${task.parentId}\` вне реестра: мерж вручную.`);
    else lines.push(`- \`${feature.id}\`, ветка \`${feature.branch}\`, папка \`${feature.workspacePath}\``);
    lines.push("");
  }
  const role = (repo: string) => {
    const cfg = opts.repos?.[repo];
    if (!cfg) return "—";
    if (cfg.kind === "api") return "API";
    if (cfg.kind === "other") return "прочее";
    return cfg.pair ? `UI (пара: ${cfg.pair})` : "UI";
  };
  const access = (opts.access ?? []).filter((a) => a.repos.some((r) => task.repos.includes(r)));
  const logins = (repo: string) =>
    access.filter((a) => a.repos.includes(repo)).map((a) => a.login).join(", ") || "—";
  lines.push("## Репозитории", "", "| Репозиторий | Роль | Ветка | Путь | Правила | Доступы |", "|---|---|---|---|---|---|");
  for (const r of task.repos) {
    const dir = opts.repoDir ? opts.repoDir(r) : `${ws}/${r}`;
    lines.push(`| ${r} | ${role(r)} | \`${task.branch}\` | \`${dir}\` | \`${r}/AGENTS.md\` | ${logins(r)} |`);
  }
  lines.push("", "## Адреса", "");
  if (endpoints.length === 0) {
    lines.push(
      task.mode === "simple"
        ? "Серверы — в терминалах Orca: `make dev` в каталоге репозитория."
        : `Стек ещё не поднимался: \`flow up ${task.id}\`.`
    );
  }
  else for (const [r, u] of endpoints) lines.push(`- ${r}: ${u}`);
  if (access.length > 0) {
    lines.push("", "## Доступы", "", "| Роль | Логин | Пароль |", "|---|---|---|");
    for (const a of access) lines.push(`| ${a.role} | \`${a.login}\` | \`${a.password}\` |`);
  }
  lines.push("", "## ТЗ", "", "Полное ТЗ задачи: `./TASK.md`.", "");
  lines.push("<!-- orca-flow:end -->");
  const block = lines.join("\n");
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, block + "\n");
  } else if (fs.readFileSync(file, "utf8").includes("<!-- orca-flow:start -->")) {
    const cur = fs.readFileSync(file, "utf8");
    const replaced = cur.replace(/<!-- orca-flow:start -->[\s\S]*?<!-- orca-flow:end -->/, block);
    fs.writeFileSync(file, replaced);
  } else {
    fs.appendFileSync(file, "\n" + block + "\n");
  }
}
