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
    const {
      quality = 80,
      width = 0,
      height = 0,
      fit = "inside",
      effort = 4,
      mode = "lossy",
      alphaQuality = 80,
      preset = "default",
      chroma = "4:2:0",
      format = "webp",
      rotate = 0,
      sharpen = 0,
      blur = 0,
    } = options;
    const args = ["-i", input, "-o", output, "-f", format, "-q", String(quality)];
    if (mode === "lossless") {
      args.push("--lossless");
    }
    if (mode === "near") {
      args.push("--nearLossless");
    }
    if (alphaQuality !== 80) {
      args.push("--alphaQuality", String(alphaQuality));
    }
    if (preset !== "default") {
      args.push("--preset", preset);
    }
    if (chroma === "4:4:4") {
      args.push("--chromaSubsampling", "4:4:4");
    }
    if (options.progressive) {
      args.push("--progressive");
    }
    if (options.metadata) {
      args.push("--metadata");
    }
    if (options.smartSubsample) {
      args.push("--smartSubsample");
    }
    if (options.autoOrient) {
      args.push("--autoOrient");
    }
    args.push("--effort", String(effort));
    if (width > 0) {
      const resize = ["resize", String(width)];
      if (height > 0) {
        resize.push(String(height));
      }
      resize.push("--fit", fit);
      if (options.withoutEnlargement) {
        resize.push("--withoutEnlargement");
      }
      if (options.kernel) {
        resize.push("--kernel", options.kernel);
      }
      if (options.position) {
        resize.push("--position", options.position);
      }
      args.push("--", ...resize);
    }
    if (sharpen > 0) {
      args.push("--", "sharpen", String(sharpen));
    }
    if (blur > 0) {
      args.push("--", "blur", String(blur));
    }
    if (rotate > 0) {
      args.push("--", "rotate", String(rotate));
    }
    return sharp(args) === 0;
  },
  get lastError() {
    return lastImageError;
  },
};
