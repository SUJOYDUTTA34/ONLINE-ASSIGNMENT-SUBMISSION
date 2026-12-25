import crypto from "crypto";
import express from "express";
import multer from "multer";
import { requireAuth } from "./authSession";
import { storeSecureFile } from "./fileSecurity";

export const STUDENT_SUBMISSION_MIN_KB = 60;
export const STUDENT_SUBMISSION_MAX_MB = 1;

/**
 * Builds the Express router for student assignment file submissions.
 * Accepts either a single `assignmentFile` field or legacy dual `assignmentFile`+`file` payloads,
 * enforcing a strict 60 KB – 1 MB file size range for uploaded documents.
 */
export function createStudentSubmissionRouter(): express.Router {
  const router = express.Router();
  const studentSubmissionUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: STUDENT_SUBMISSION_MAX_MB * 1024 * 1024,
      files: 2, // Tolerate cached legacy clients that send both assignmentFile + file
    },
  });

  router.post(
    "/api/assignments/:assignmentId/submit",
    requireAuth,
    (req, res, next) => {
      studentSubmissionUpload.fields([
        { name: "assignmentFile", maxCount: 1 },
        { name: "file", maxCount: 1 },
      ])(req as any, res as any, (err: any) => {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
              success: false,
              message: `File size exceeds maximum limit of ${STUDENT_SUBMISSION_MAX_MB} MB (allowed: ${STUDENT_SUBMISSION_MIN_KB} KB – ${STUDENT_SUBMISSION_MAX_MB} MB).`,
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
        const filesMap = (req as any).files as Record<string, Express.Multer.File[]> | undefined;
        const uploadedFile =
          req.file || filesMap?.assignmentFile?.[0] || filesMap?.file?.[0];

        if (!uploadedFile) {
          return res.status(400).json({
            success: false,
            message: "No coursework file was provided in the upload request.",
          });
        }

        const assignmentId = String(req.params.assignmentId || "");
        const body = req.body || {};

        const authUser = req.authUser!;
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

        const submissionSource = String(body.submissionSource || "upload").toLowerCase();
        const isUrlManifest =
          submissionSource === "url" &&
          uploadedFile.originalname.endsWith("_project_link.txt") &&
          uploadedFile.buffer
            .subarray(0, 64)
            .toString("utf8")
            .startsWith("SCHOLARIS ONLINE PROJECT SUBMISSION");

        const minFileSizeKb = isUrlManifest ? 0 : STUDENT_SUBMISSION_MIN_KB;
        const maxFileSizeMb = STUDENT_SUBMISSION_MAX_MB;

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

        const result = await storeSecureFile(
          {
            originalname: uploadedFile.originalname,
            buffer: uploadedFile.buffer,
            size: uploadedFile.size,
            mimetype: uploadedFile.mimetype,
          },
          userMeta,
          assignmentMeta,
          submissionMeta,
          { minFileSizeKb, maxFileSizeMb, allowedTypes }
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

  return router;
}
