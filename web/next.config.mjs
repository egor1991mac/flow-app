import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const apiUrl = process.env.FLOW_API_URL ?? "http://127.0.0.1:17100";
const createUrl = process.env.FLOW_CREATE_URL ?? "http://localhost:17002";

const nextConfig = {
  outputFileTracingRoot: path.resolve(projectRoot, ".."),
  env: {
    FLOW_CREATE_URL: createUrl,
  },
  async rewrites() {
    return [
      { source: "/graphql", destination: `${apiUrl}/graphql` },
      { source: "/api/convert", destination: `${apiUrl}/api/convert` },
    ];
  },
  async headers() {
    return [{ source: "/", headers: [{ key: "Cache-Control", value: "no-store" }] }];
  },
};

export default nextConfig;
