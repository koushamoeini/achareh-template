import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

export async function GET() {
  const asset = "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs";
  const local = join(process.cwd(), asset);
  const worker = await readFile(
    existsSync(local) ? local : join(process.cwd(), "..", asset),
  );
  return new Response(worker, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
}
