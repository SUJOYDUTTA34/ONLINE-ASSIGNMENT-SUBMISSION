import { LATEST_ANDROID_APK } from "./src/lib/androidRelease";

interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  FALLBACK_ANDROID_APK_URL?: string;
}

const APK_DOWNLOAD_PATHS = new Set([
  "/downloads/Scholaris.apk",
  "/api/downloads/Scholaris.apk",
]);

function buildApkResponseHeaders(upstreamHeaders: Headers): Headers {
  const headers = new Headers();
  headers.set("Content-Type", "application/vnd.android.package-archive");
  headers.set("Content-Disposition", 'attachment; filename="Scholaris.apk"');
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");

  for (const name of ["content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    const value = upstreamHeaders.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (
      APK_DOWNLOAD_PATHS.has(url.pathname) &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      const targetUrl = env?.FALLBACK_ANDROID_APK_URL?.trim() || LATEST_ANDROID_APK;
      const forwardHeaders = new Headers();
      const range = request.headers.get("range");
      if (range) forwardHeaders.set("Range", range);
      const ifRange = request.headers.get("if-range");
      if (ifRange) forwardHeaders.set("If-Range", ifRange);

      try {
        const upstream = await fetch(targetUrl, {
          method: request.method,
          headers: forwardHeaders,
          redirect: "follow",
        });

        if (!upstream.ok && upstream.status !== 206) {
          return new Response(
            JSON.stringify({
              success: false,
              error: `Release APK unavailable (upstream HTTP ${upstream.status}).`,
            }),
            {
              status: 502,
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
              },
            }
          );
        }

        const headers = buildApkResponseHeaders(upstream.headers);
        return new Response(request.method === "HEAD" ? null : upstream.body, {
          status: upstream.status,
          headers,
        });
      } catch {
        return new Response(
          JSON.stringify({
            success: false,
            error: "Could not download the APK package right now. Please try again.",
          }),
          {
            status: 502,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
            },
          }
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
