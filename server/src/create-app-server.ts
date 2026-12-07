import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { expressMiddleware } from "@apollo/server/express4";
import { initApolloServer } from "./utils/apollo/init-apollo-server.ts";
import { getDataSources } from "./data-sources/index.ts";
import { imageAdapter, lastImageError } from "../../flow-core/src/adapters/image.ts";

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/tiff": "tiff",
  "image/svg+xml": "svg",
};

const FITS = new Set(["inside", "cover", "contain", "fill", "outside"]);
const MODES = new Set(["lossy", "lossless", "near"]);
const PRESETS = new Set(["default", "photo", "picture", "drawing", "icon", "text"]);
const CHROMAS = new Set(["4:2:0", "4:4:4"]);
const FORMATS = new Set(["webp", "avif"]);
const KERNELS = new Set([
  "nearest",
  "linear",
  "cubic",
  "mitchell",
  "lanczos2",
  "lanczos3",
  "mks2013",
  "mks2021",
]);
const POSITIONS = new Set([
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
]);

const pick = (value: unknown, allowed: Set<string>, fallback: string) =>
  allowed.has(String(value)) ? String(value) : fallback;

const bool = (value: unknown) => value === "1" || value === "true";

const num = (value: unknown, min: number, max: number, fallback: number) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(parsed)));
};

const convertImage = (req: express.Request, res: express.Response) => {
  const body: unknown = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    res.status(400).type("text/plain").send("пустое тело: ожидались байты изображения");
    return;
  }
  const ext = EXT[String(req.headers["content-type"])] ?? "png";
  const format = pick(req.query.format, FORMATS, "webp");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flow-image-"));
  const input = path.join(dir, `in.${ext}`);
  const output = path.join(dir, `out.${format}`);
  try {
    fs.writeFileSync(input, body);
    const converted = imageAdapter.convert(input, output, {
      quality: num(req.query.quality, 1, 100, 80),
      width: num(req.query.width, 0, 20000, 0),
      height: num(req.query.height, 0, 20000, 0),
      fit: pick(req.query.fit, FITS, "inside"),
      effort: num(req.query.effort, 0, 6, 4),
      mode: pick(req.query.mode, MODES, "lossy") as "lossy" | "lossless" | "near",
      alphaQuality: num(req.query.alphaQuality, 0, 100, 80),
      preset: pick(req.query.preset, PRESETS, "default"),
      chroma: pick(req.query.chroma, CHROMAS, "4:2:0"),
      progressive: bool(req.query.progressive),
      metadata: bool(req.query.metadata),
      smartSubsample: bool(req.query.smartSubsample),
      withoutEnlargement: bool(req.query.withoutEnlargement),
      autoOrient: bool(req.query.autoOrient),
      kernel: pick(req.query.kernel, KERNELS, "lanczos3"),
      position: pick(req.query.position, POSITIONS, "centre"),
      format,
      rotate: num(req.query.rotate, 0, 270, 0),
      sharpen: num(req.query.sharpen, 0, 10, 0),
      blur: num(req.query.blur, 0, 20, 0),
    });
    if (!converted) {
      res.status(422).type("text/plain").send(lastImageError || "sharp-cli не смог конвертировать файл");
      return;
    }
    fs.rmSync(input);
    res.type(`image/${format}`).send(fs.readFileSync(output));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

export const createAppServer = async () => {
  const app = express();
  const apollo = await initApolloServer();

  app.post("/api/convert", express.raw({ type: () => true, limit: "50mb" }), convertImage);

  app.use(
    "/graphql",
    express.json({ limit: "1mb" }),
    expressMiddleware(apollo, {
      context: async () => ({ dataSources: { flowApi: getDataSources() } }),
    })
  );

  return app;
};
