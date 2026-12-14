const CACHE_NAME = "piaogen-pwa-v2";
const OFFLINE_URL = "/offline";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
];

const STATIC_PUBLIC_PATHS = new Set([
  "/icon.svg",
  "/apple-icon.png",
  "/favicon.ico",
  "/pack-cover.jpg",
  "/manifest.webmanifest",
]);

const OFFLINE_FALLBACK_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <meta name="theme-color" content="#FAF9F5" />
  <title>当前处于离线状态 · 票根</title>
  <style>
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      background: #FAF9F5;
      color: #141413;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      padding: 16px;
    }
    .card {
      max-width: 340px;
      width: 100%;
      background: #FFFFFF;
      border: 1px solid #E6E4DC;
      border-radius: 16px;
      padding: 32px 24px;
      text-align: center;
    }
    h1 { font-size: 20px; font-weight: 500; margin: 0 0 8px; }
    p { font-size: 14px; color: #6B6962; margin: 0 0 20px; }
    button {
      border: 0;
      background: #141413;
      color: #FAF9F5;
      border-radius: 9999px;
      padding: 10px 24px;
      font-size: 14px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>当前处于离线状态</h1>
    <p>恢复网络连接后自动继续</p>
    <button type="button" onclick="location.reload()">重新加载</button>
  </div>
</body>
</html>`;

function isLocalhost(hostname) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]"
  );
}

function isStaticPublicAsset(pathname) {
  return pathname.startsWith("/icons/") || STATIC_PUBLIC_PATHS.has(pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: "reload" });
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch {
            // Ignore individual precache failures so SW installation still succeeds.
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/webpack-hmr") ||
    url.pathname.startsWith("/.well-known/") ||
    url.pathname === "/sw.js"
  ) {
    return;
  }

  // Never cache authenticated HTML pages; fall back to /offline when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const preloaded = await event.preloadResponse;
          if (preloaded) {
            return preloaded;
          }
          return await fetch(request);
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cachedOffline = await cache.match(OFFLINE_URL);
          if (cachedOffline) {
            return cachedOffline;
          }
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }
      })()
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    if (isLocalhost(url.hostname)) {
      event.respondWith(
        (async () => {
          const cache = await caches.open(CACHE_NAME);
          try {
            const response = await fetch(request);
            if (response.ok) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          } catch {
            const cached = await cache.match(request);
            if (cached) return cached;
            return new Response("", { status: 504 });
          }
        })()
      );
      return;
    }

    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })()
    );
    return;
  }

  if (isStaticPublicAsset(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkResponse = await networkPromise;
        if (networkResponse) {
          return networkResponse;
        }
        return new Response("", { status: 504 });
      })()
    );
  }
});
