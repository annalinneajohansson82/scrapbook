import { Hono } from "hono";

export interface BookmarkletResponse {
  origin: string;
  captureUrl: string;
  label: string;
  code: string;
}

const DEFAULT_ORIGIN = "http://127.0.0.1:3001";

function normalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildBookmarkletCode(captureUrl: string): string {
  const endpointJson = JSON.stringify(captureUrl);
  const body =
    `(function(){` +
    `var u=${endpointJson};` +
    `var t=document.createElement("div");` +
    `t.textContent="Saving to Scrapbook\\u2026";` +
    `t.style.cssText="position:fixed;top:16px;right:16px;z-index:2147483647;padding:10px 16px;border-radius:999px;background:rgba(22,24,29,0.94);color:#f4f4f5;font:600 13px/1.2 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.14);transition:opacity 0.25s ease";` +
    `document.body.appendChild(t);` +
    `function done(msg,bg){t.textContent=msg;if(bg)t.style.background=bg;setTimeout(function(){t.style.opacity="0";setTimeout(function(){t.remove();},260);},2200);}` +
    `fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:location.href,title:document.title})})` +
    `.then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);done("Saved to Scrapbook \\u2713","rgba(30,58,42,0.96)");})` +
    `.catch(function(){done("Scrapbook capture failed","rgba(95,24,36,0.96)");});` +
    `})();`;

  return `javascript:${body}`;
}

export function createBookmarkletRouter() {
  const router = new Hono();

  router.get("/", (c) => {
    const queryOrigin = normalizeOrigin(c.req.query("origin"));
    const forwardedHost = c.req.header("x-forwarded-host")?.trim();
    const forwardedProto = c.req.header("x-forwarded-proto")?.trim() || "http";
    const forwardedOrigin = forwardedHost
      ? normalizeOrigin(`${forwardedProto}://${forwardedHost}`)
      : null;
    const reqOrigin = normalizeOrigin(c.req.url);

    const origin = queryOrigin ?? forwardedOrigin ?? reqOrigin ?? DEFAULT_ORIGIN;
    const captureUrl = `${origin}/api/v1/capture`;
    const response: BookmarkletResponse = {
      origin,
      captureUrl,
      label: "Save to Scrapbook",
      code: buildBookmarkletCode(captureUrl),
    };

    return c.json(response);
  });

  return router;
}
