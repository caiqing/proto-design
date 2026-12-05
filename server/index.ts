import { realpathSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { loadConfig } from "./config.ts";
import { createHandler } from "./http.ts";

export function main(): void {
  const config = loadConfig(process.env);
  const handler = createHandler({ config });
  for (const host of config.hosts) {
    const server = createServer((req, res) => {
      void handler(req, res);
    });
    server.on("error", (error: NodeJS.ErrnoException) => {
      console.error(`没有绑上 ${host}:${String(config.port)}（${error.code ?? "error"}）`);
    });
    server.listen(config.port, host, () => {
      console.error(`课前复盘听在 http://${host}:${String(config.port)}/`);
    });
  }
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}

if (isDirectRun()) main();
