import path from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app";

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? "127.0.0.1";
const DATA_DIR = path.resolve(process.env.SCRAPBOOK_DATA_DIR ?? path.join(process.cwd(), "data"));
const DB_PATH = path.join(DATA_DIR, "scrapbook.db");
const MEDIA_DIR = path.join(DATA_DIR, "media");

const { app, close } = createApp({
  dbPath: DB_PATH,
  mediaDir: MEDIA_DIR,
});

const server = serve(
  {
    fetch: app.fetch,
    port: PORT,
    hostname: HOST,
  },
  (info) => {
    console.log(`Scrapbook local API listening on http://${info.address}:${info.port}`);
  },
);

function shutdown() {
  server.close(() => {
    close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
