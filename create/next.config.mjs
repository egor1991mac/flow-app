import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const apiUrl = process.env.FLOW_API_URL ?? "http://127.0.0.1:17100";
const webUrl = process.env.FLOW_WEB_URL ?? "http://localhost:17001";

const nextConfig = {
  outputFileTracingRoot: path.resolve(projectRoot, ".."),
  env: {
    FLOW_WEB_URL: webUrl,
  },
  async rewrites() {
    return [{ source: "/graphql", destination: `${apiUrl}/graphql` }];
  },
};

export default nextConfig;