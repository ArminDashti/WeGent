const API_ORIGIN = "https://wegent-api.armindashti.workers.dev";

const EXT_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function mimeForPath(pathname) {
  const base = pathname.split("?")[0];
  const dot = base.lastIndexOf(".");
  if (dot > base.lastIndexOf("/")) {
    const ext = base.slice(dot).toLowerCase();
    if (EXT_MIME[ext]) return EXT_MIME[ext];
  }
  return "text/html; charset=utf-8";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p.startsWith("/api/")) {
      const target = new URL(p + url.search, API_ORIGIN);
      const headers = new Headers(request.headers);
      headers.delete("host");
      const upstream = await fetch(new Request(target.toString(), {
        method: request.method,
        headers,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
        redirect: "manual",
      }));
      const outHeaders = new Headers(upstream.headers);
      const setCookie = upstream.headers.get("set-cookie");
      if (setCookie) outHeaders.set("set-cookie", setCookie);
      return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: outHeaders });
    }
    const response = await env.ASSETS.fetch(request);
    const mime = mimeForPath(p);
    const headers = new Headers(response.headers);
    headers.set("Content-Type", mime);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
