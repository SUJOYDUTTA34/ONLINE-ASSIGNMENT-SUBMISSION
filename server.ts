import "dotenv/config";
import express from "express";
import crypto from "crypto";
import path from "path";
import { createServer as createViteServer } from "vite";
import nodemailer from "nodemailer";
import multer from "multer";
import fs from "fs";
import {
  initSecureStorage,
  storeSecureFile,
  resolveSecureFilePath,
  getFileMetadata,
  getAllFileMetadata,
  authorizeFileAccess,
  deleteSecureFile,
} from "./server/fileSecurity";
import { testDbConnection } from "./server/db";
import { createDbRouter } from "./server/dbRoutes";
import { createEmailRouter } from "./server/emailRoutes";
import { sendHtmlEmail, isEmailConfigured, getEmailProviderName } from "./server/emailService";
import { apiFirewallMiddleware } from "./server/securityFirewall";
import { attachAuthSession, initAuthSessionSecret, requireAuth, requireRole } from "./server/authSession";

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  await initAuthSessionSecret().catch(() => {});
  const trustProxySetting: boolean | number | string = process.env.TRUST_PROXY_HOPS
    ? Math.max(0, Number(process.env.TRUST_PROXY_HOPS) || 0)
    : process.env.RENDER || process.env.TRUST_PROXY === "true"
      ? "loopback, linklocal, uniquelocal"
      : false;
  app.set("trust proxy", trustProxySetting);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "15mb" }));

  // CORS middleware for cross-origin frontend (e.g. Cloudflare Workers -> Render API)
  const isProd = process.env.NODE_ENV === "production";
  const configuredOrigins = (
    process.env.CORS_ORIGIN || "https://online-assignment-submission.sujoydutta830.workers.dev"
  )
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter((o) => Boolean(o) && o !== "*");
  const CAPACITOR_ORIGINS = new Set([
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
    "ionic://localhost",
  ]);
  const allowedOrigins = isProd
    ? Array.from(new Set([...configuredOrigins, ...CAPACITOR_ORIGINS]))
    : Array.from(
        new Set([
          ...configuredOrigins,
          ...CAPACITOR_ORIGINS,
          "http://localhost:3000",
          "http://127.0.0.1:3000",
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:4173",
          "http://127.0.0.1:4173",
        ])
      );

  app.use((req, res, next) => {
    const origin = (req.headers.origin || "").replace(/\/+$/, "");
    const isKnownHostingOrigin =
      /^https:\/\/[a-z0-9-]+\.(workers\.dev|netlify\.app|pages\.dev|vercel\.app)$/i.test(origin);
    if (origin && (allowedOrigins.includes(origin) || isKnownHostingOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Cache-Control, Pragma, X-Scholaris-Client"
      );
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    next();
  });

  // Backend Anti-Bot / Anti-DDoS / Security Header Firewall
  app.use(apiFirewallMiddleware);
  app.use(attachAuthSession);

  // Initialize secure file storage vault outside web root
  initSecureStorage();

  // Lightweight wake-up health check endpoint
  app.get("/health", async (_req, res) => {
    const status = await testDbConnection();
    return res.json({ success: true, ...status });
  });

  // Mount MySQL database API routes
  app.use("/api/db", createDbRouter());
  app.use("/api/email", createEmailRouter());

  // API route for sending email (restricted to authenticated faculty/admin)
  app.post("/api/send-email", requireRole("admin", "faculty"), async (req, res) => {
    const { to, subject, text, html } = req.body;
    const result = await sendHtmlEmail({
      to,
      subject: subject || "Portal Notification",
      text: text || "",
      html: html || `<p>${text || ""}</p>`,
      skipCloudRelay: true,
    });

    if (!result.sent) {
      return res.status(500).json({ error: result.error || "Failed to send email" });
    }
    res.json({ message: "Email sent successfully", provider: result.provider });
  });

  // Configure multer memory storage with 100MB max cap
  const storageUpload = multer.memoryStorage();
  const upload = multer({
    storage: storageUpload,
    limits: {
      fileSize: 100 * 1024 * 1024, // 100 MB limit
      files: 1,
    },
  });

  // Helper to extract user info from request headers or query
  function extractRequestUser(req: express.Request) {
    const id = (req.headers["x-user-id"] as string) || (req.query.userId as string) || "";
    const role = (req.headers["x-user-role"] as string) || (req.query.userRole as string) || "";
    const email = (req.headers["x-user-email"] as string) || (req.query.userEmail as string) || "";
    const name = (req.headers["x-user-name"] as string) || "";
    return { id, role, email, name };
  }

  // =========================================================================
  // SECURE FILE MANAGEMENT & SUBMISSION ROUTES
  // =========================================================================

  // 1. Secure Assignment Submission File Upload: POST /api/assignments/:assignmentId/submit
  app.post(
    "/api/assignments/:assignmentId/submit",
    requireAuth,
    (req, res, next) => {
      upload.single("assignmentFile")(req as any, res as any, (err: any) => {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
              success: false,
              message: "File size exceeds the permitted server limit (max 100 MB).",
            });
          }
          return res.status(400).json({
            success: false,
            message: `File upload error: ${err.message}`,
          });
        } else if (err) {
          return res.status(400).json({
            success: false,
            message: `Upload initialization failed: ${err.message}`,
          });
        }
        next();
      });
    },
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({
            success: false,
            message: "No coursework file was provided in the upload request.",
          });
        }

        const assignmentId = req.params.assignmentId;
        const body = req.body || {};

        const authUser = req.authUser!;
        // Extract identity strictly from verified server session token
        const userMeta = {
          id: authUser.id,
          name: authUser.name || body.userName || "Student",
          email: authUser.email || body.userEmail || "",
          role: authUser.role,
          studentIdNumber: body.studentIdNumber || "",
        };

        const assignmentMeta = {
          id: assignmentId,
          title: body.assignmentTitle || "",
          courseId: body.courseId || "",
          courseCode: body.courseCode || "",
          courseName: body.courseName || "",
        };

        const submissionMeta = {
          id: body.submissionId || `sub-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
          receiptId:
            body.receiptId ||
            `REC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
          version: Number(body.version) || 1,
        };

        const maxFileSizeMb = Number(body.maxFileSizeMb) || 100;
        let allowedTypes: string[] | undefined = undefined;
        if (body.allowedTypes) {
          try {
            allowedTypes = Array.isArray(body.allowedTypes)
              ? body.allowedTypes
              : JSON.parse(body.allowedTypes);
          } catch {
            allowedTypes = String(body.allowedTypes).split(",").map((s) => s.trim());
          }
        }

        // Store file in private vault with comprehensive validation
        const result = await storeSecureFile(
          {
            originalname: req.file.originalname,
            buffer: req.file.buffer,
            size: req.file.size,
            mimetype: req.file.mimetype,
          },
          userMeta,
          assignmentMeta,
          submissionMeta,
          { maxFileSizeMb, allowedTypes }
        );

        if (!result.success || !result.metadata) {
          return res.status(400).json({
            success: false,
            message: result.error || "File security validation failed.",
          });
        }

        const metadata = result.metadata;

        return res.status(201).json({
          success: true,
          message: "Coursework file verified and securely stored in private vault.",
          fileKey: metadata.fileKey,
          storedFilename: metadata.fileKey,
          filename: metadata.originalFilename,
          fileSize: metadata.fileSizeFormatted,
          mimeType: metadata.mimeType,
          submissionId: metadata.submission.id,
          receiptId: metadata.submission.receiptId,
          sha256Hash: metadata.sha256Hash,
          uploadTime: metadata.uploadTime,
          metadata,
        });
      } catch (error) {
        console.error("[FileSecurity] Error during submission processing:", error);
        return res.status(500).json({
          success: false,
          message: "Internal error processing file upload. Please try again.",
        });
      }
    }
  );

  // 2. Course Materials & General File Upload: POST /api/files/upload
  app.post(
    "/api/files/upload",
    requireRole("admin", "faculty"),
    upload.single("file") as any,
    async (req: express.Request, res: express.Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({
            success: false,
            message: "No document file was provided in the upload request.",
          });
        }

        const authUser = req.authUser!;
        const body = req.body || {};
        const userMeta = {
          id: authUser.id,
          name: authUser.name || body.userName || "User",
          email: authUser.email || body.userEmail || "",
          role: authUser.role,
        };

        const courseId = body.courseId || "gen-course";
        const courseCode = body.courseCode || "GEN";
        const courseName = body.courseName || "General Course";
        const docName = body.assignmentTitle || body.docName || req.file.originalname;

        // Store file in private vault with security validation
        const result = await storeSecureFile(
          {
            originalname: req.file.originalname,
            buffer: req.file.buffer,
            size: req.file.size,
            mimetype: req.file.mimetype,
          },
          userMeta,
          {
            id: courseId,
            title: docName,
            courseId,
            courseCode,
            courseName,
          },
          {
            id: `doc-${Date.now()}`,
            receiptId: `DOC-${Date.now().toString(36).toUpperCase()}`,
            version: 1,
          },
          { maxFileSizeMb: 100 }
        );

        if (!result.success || !result.metadata) {
          return res.status(400).json({
            success: false,
            message: result.error || "File security validation failed.",
          });
        }

        const metadata = result.metadata;

        return res.status(201).json({
          success: true,
          message: "Document successfully uploaded and securely stored.",
          fileKey: metadata.fileKey,
          storedFilename: metadata.fileKey,
          filename: metadata.originalFilename,
          fileSize: metadata.fileSizeFormatted,
          mimeType: metadata.mimeType,
          metadata,
        });
      } catch (error) {
        console.error("[FileSecurity] Error during material upload:", error);
        return res.status(500).json({
          success: false,
          message: "Internal error processing document upload.",
        });
      }
    }
  );

  // Secure Authorized File Download Route
  app.get("/api/files/download/:fileKey(*)", requireAuth, async (req, res) => {
    try {
      const fileKey = req.params.fileKey;
      const metadata = getFileMetadata(fileKey);
      if (metadata) {
        const authCheck = authorizeFileAccess(req.authUser, metadata);
        if (!authCheck.authorized) {
          return res.status(403).json({ success: false, error: authCheck.reason });
        }
      } else if (req.authUser?.role !== "admin" && req.authUser?.role !== "faculty") {
        return res.status(403).json({ success: false, error: "Forbidden: Authorization required." });
      }

      const resolved = resolveSecureFilePath(fileKey);
      if (resolved.valid && fs.existsSync(resolved.absolutePath)) {
        const downloadName = metadata ? metadata.originalFilename : path.basename(fileKey);
        const mimeType = metadata ? metadata.mimeType : "application/octet-stream";

        res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(downloadName)}"`);
        res.setHeader("Content-Type", mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");

        const fileStream = fs.createReadStream(resolved.absolutePath);
        return fileStream.pipe(res);
      }

      return res.status(404).json({ success: false, error: "File not found." });
    } catch (err) {
      console.error("[FileSecurity] Download error:", err);
      return res.status(500).json({ success: false, error: "Error initiating secure file download." });
    }
  });

  // Secure File Preview Route
  app.get("/api/files/preview/:fileKey(*)", requireAuth, async (req, res) => {
    try {
      const fileKey = req.params.fileKey;
      const metadata = getFileMetadata(fileKey);
      if (metadata) {
        const authCheck = authorizeFileAccess(req.authUser, metadata);
        if (!authCheck.authorized) {
          return res.status(403).json({ success: false, error: authCheck.reason });
        }
      } else if (req.authUser?.role !== "admin" && req.authUser?.role !== "faculty") {
        return res.status(403).json({ success: false, error: "Forbidden: Authorization required." });
      }

      const resolved = resolveSecureFilePath(fileKey);
      if (resolved.valid && fs.existsSync(resolved.absolutePath)) {
        const previewName = metadata ? metadata.originalFilename : path.basename(fileKey);
        const rawMime = (metadata ? metadata.mimeType : "application/octet-stream").toLowerCase().trim();
        const PREVIEW_SAFE_MIMES = new Set([
          "application/pdf",
          "image/png",
          "image/jpeg",
          "image/webp",
          "image/gif",
          "text/plain",
        ]);
        const isSafePreview = PREVIEW_SAFE_MIMES.has(rawMime);
        const responseMime = isSafePreview ? rawMime : "application/octet-stream";
        const disposition = isSafePreview ? "inline" : "attachment";

        res.setHeader("Content-Disposition", `${disposition}; filename="${encodeURIComponent(previewName)}"`);
        res.setHeader("Content-Type", responseMime);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "sandbox");
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");

        const fileStream = fs.createReadStream(resolved.absolutePath);
        return fileStream.pipe(res);
      }

      return res.status(404).json({ success: false, error: "File not found in local vault." });
    } catch (err) {
      console.error("[FileSecurity] Preview error:", err);
      return res.status(500).json({ success: false, error: "Error retrieving file preview." });
    }
  });

  // File Metadata API
  app.get("/api/files/:fileKey/metadata", requireAuth, (req, res) => {
    const fileKey = req.params.fileKey;
    const metadata = getFileMetadata(fileKey);
    if (!metadata) {
      return res.status(404).json({ success: false, error: "Metadata record not found." });
    }

    const authCheck = authorizeFileAccess(req.authUser, metadata);
    if (!authCheck.authorized) {
      return res.status(403).json({ success: false, error: authCheck.reason });
    }

    return res.json({ success: true, metadata });
  });

  // Delete File API
  app.delete("/api/files/:fileKey", requireAuth, async (req: express.Request, res: express.Response) => {
    try {
      const fileKey = req.params.fileKey;
      if (!fileKey) {
        return res.status(400).json({ success: false, message: "File key required." });
      }

      const metadata = getFileMetadata(fileKey);
      const isPrivileged = req.authUser?.role === "admin" || req.authUser?.role === "faculty";
      const isOwner = Boolean(metadata?.user?.id && metadata.user.id === req.authUser?.id);
      if (!isPrivileged && !isOwner) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to delete this file.",
        });
      }

      const result = await deleteSecureFile(fileKey);
      if (!result.success) {
        return res.status(400).json({ success: false, message: result.error || "File could not be deleted." });
      }

      return res.json({ success: true, message: "File deleted successfully from secure storage." });
    } catch (err: any) {
      console.error("[FileSecurity] Error deleting file:", err);
      return res.status(500).json({ success: false, message: "Server error deleting file." });
    }
  });

  // All Metadata Records API
  app.get("/api/files/metadata", requireRole("admin", "faculty"), (_req, res) => {
    const all = getAllFileMetadata();
    return res.json({ success: true, count: all.length, records: all });
  });

  // Explicitly block direct public access to uploads directory
  app.use("/uploads", (req, res) => {
    return res.status(403).json({
      error: "Access Denied: Direct public file access is restricted. Use the authorized /api/files/download/:fileKey route.",
      policy: "SECURE_STORAGE_ISOLATION",
    });
  });

  // Catch-all 404 handler for undefined /api/* routes
  app.all("/api/*", (req, res) => {
    return res.status(404).json({
      success: false,
      error: `API route ${req.method} ${req.originalUrl} not found.`,
    });
  });

  // Direct Android APK download route
  app.get("/downloads/Scholaris.apk", (_req, res) => {
    const candidates = [
      path.join(process.cwd(), "public", "downloads", "Scholaris.apk"),
      path.join(process.cwd(), "dist", "downloads", "Scholaris.apk"),
      path.join(process.cwd(), "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk"),
      path.join(process.cwd(), "android", "app", "build", "outputs", "apk", "release", "app-release.apk"),
    ];
    const apkPath = candidates.find((p) => fs.existsSync(p));
    if (!apkPath) {
      const fallbackUrl =
        process.env.FALLBACK_ANDROID_APK_URL ||
        "https://raw.githubusercontent.com/SUJOYDUTTA34/ONLINE-ASSIGNMENT-SUBMISSION/main/public/downloads/Scholaris.apk";
      return res.redirect(302, fallbackUrl);
    }
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader("Content-Disposition", 'attachment; filename="Scholaris.apk"');
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=300");
    return fs.createReadStream(apkPath).pipe(res);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const dbStatus = await testDbConnection();
    if (dbStatus.connected) {
      console.log(`[Database] Connected to MySQL database "${dbStatus.database}"`);
    } else {
      console.log(`[Database] Using persistent server-side JSON store (mode: ${dbStatus.mode})`);
    }
    if (isEmailConfigured()) {
      console.log(`[Email] Provider configured: ${getEmailProviderName()}`);
    } else {
      console.warn(
        "[Email] Not configured. Set BREVO_API_KEY, EMAIL_WEBHOOK_URL, or SMTP_HOST/SMTP_USER/SMTP_PASS in .env to enable OTP and notification emails."
      );
    }
  });
}

startServer();
