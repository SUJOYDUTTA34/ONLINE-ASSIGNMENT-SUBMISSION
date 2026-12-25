import express from "express";
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { LATEST_ANDROID_APK } from "../src/lib/androidRelease";

export interface ApkDownloadRouterOptions {
  upstreamUrl?: string;
  fetchImpl?: typeof fetch;
  localFallbackPaths?: string[];
}

const DEFAULT_LOCAL_APK_PATHS = [
  path.join(process.cwd(), "public", "downloads", "Scholaris.apk"),
  path.join(process.cwd(), "android", "app", "build", "outputs", "apk", "release", "app-release.apk"),
];

/**
 * Streams the signed Scholaris APK directly from release storage on 200/206
 * with attachment headers so browsers start downloading immediately on the same page
 * without redirecting to a GitHub page.
 */
export function createApkDownloadRouter(options: ApkDownloadRouterOptions = {}): express.Router {
  const router = express.Router();
  const fetchFn = options.fetchImpl || fetch;
  const fallbackPaths = options.localFallbackPaths ?? DEFAULT_LOCAL_APK_PATHS;

  const handler: express.RequestHandler = async (req, res) => {
    const targetUrl =
      options.upstreamUrl || process.env.FALLBACK_ANDROID_APK_URL?.trim() || LATEST_ANDROID_APK;
    const isHead = req.method === "HEAD";

    const setAttachmentHeaders = () => {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", 'attachment; filename="Scholaris.apk"');
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-store");
    };

    const serveLocalFallbackIfAvailable = () => {
      const localPath = fallbackPaths.find((candidate) => candidate && fs.existsSync(candidate));
      if (!localPath) return false;
      const stat = fs.statSync(localPath);
      setAttachmentHeaders();
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Length", String(stat.size));
      res.status(200);
      if (isHead) {
        res.end();
        return true;
      }
      fs.createReadStream(localPath).pipe(res);
      return true;
    };

    const controller = new AbortController();
    const onClose = () => controller.abort();
    req.on("close", onClose);

    try {
      const headers: Record<string, string> = {};
      if (typeof req.headers.range === "string") headers.Range = req.headers.range;
      if (typeof req.headers["if-range"] === "string") headers["If-Range"] = req.headers["if-range"];

      const upstream = await fetchFn(targetUrl, {
        method: isHead ? "HEAD" : "GET",
        headers,
        redirect: "follow",
        signal: controller.signal,
      });

      if (!upstream.ok && upstream.status !== 206) {
        if (serveLocalFallbackIfAvailable()) return;
        return res.status(502).json({
          success: false,
          error: `Release APK unavailable (upstream HTTP ${upstream.status}).`,
        });
      }

      setAttachmentHeaders();
      for (const headerName of ["content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
        const val = upstream.headers.get(headerName);
        if (val) res.setHeader(headerName, val);
      }

      res.status(upstream.status);
      if (isHead || !upstream.body) {
        return res.end();
      }

      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.on("error", () => {
        if (!res.headersSent) {
          res.status(502).json({ success: false, error: "Interrupted APK stream." });
        } else {
          res.destroy();
        }
      });
      return nodeStream.pipe(res);
    } catch {
      if (serveLocalFallbackIfAvailable()) return;
      if (!res.headersSent) {
        return res.status(502).json({
          success: false,
          error: "Could not download the APK package right now. Please try again.",
        });
      }
    } finally {
      req.off("close", onClose);
    }
  };

  router.get("/downloads/Scholaris.apk", handler);
  router.head("/downloads/Scholaris.apk", handler);
  router.get("/api/downloads/Scholaris.apk", handler);
  router.head("/api/downloads/Scholaris.apk", handler);

  return router;
}
