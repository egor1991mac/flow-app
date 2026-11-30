import { spawnSync } from "node:child_process";
import type { ImagePort } from "../ports.ts";

export let lastImageError = "";

function sharp(args: string[]): number {
  const r = spawnSync("bunx", ["sharp-cli", ...args], { encoding: "utf8" });
  if (process.env.FLOW_DEBUG && r.status !== 0) {
    process.stderr.write(`bunx sharp-cli ${args.join(" ")} -> ${r.status}: ${r.stderr ?? ""}\n`);
  }
  lastImageError = r.status === 0 ? "" : (r.stderr ?? "").trim() || (r.stdout ?? "").trim();
  return r.status ?? 1;
}

export const imageAdapter: ImagePort = {
  convert(input, output, options = {}) {
    const { quality = 80, width = 0, height = 0, fit = "inside", effort = 4 } = options;
    const args = [
      "-i",
      input,
      "-o",
      output,
      "-f",
      "webp",
      "-q",
      String(quality),
      "--effort",
      String(effort),
    ];
    if (width > 0) {
      args.push("resize", String(width));
      if (height > 0) {
        args.push(String(height));
      }
      args.push("--fit", fit);
    }
    return sharp(args) === 0;
  },
  get lastError() {
    return lastImageError;
  },
};
