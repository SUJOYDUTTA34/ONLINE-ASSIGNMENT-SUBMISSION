import express from "express";
import { requireAuth, requireRole } from "./authSession";
import { getDbPool, isMysqlAvailable, markMysqlUnavailable } from "./db";
import { getLocalStore } from "./localStore";
import {
  sendHtmlEmail,
  escapeHtml,
  isEmailConfigured,
  getRequestTelemetry,
  buildPasswordChangedEmail,
  buildMobileChangedEmail,
  buildSecurityAlertEmail,
  buildAssignmentSubmittedEmail,
  buildApprovedMarksPublishedEmail,
  buildCourseOrAssignmentAnnouncementEmail,
  buildNewCourseAssignedFacultyEmail,
  buildFacultyPermissionEmail,
} from "./emailService";

import {
  formatInquiry,
  INQUIRY_CATEGORIES,
  INQUIRY_RECIPIENT,
  URGENCY_LEVELS,
} from "../src/lib/inquiry";

export function createEmailRouter(): express.Router {
  const router = express.Router();

  // Public contact form. Only the server selects the recipient and renders HTML.
  router.post("/inquiry", async (req, res) => {
    const { fullName, email, studentId = "", category, urgency, subject, message } = req.body || {};
    const validLine = (value: unknown, max: number) =>
      typeof value === "string" && value.trim().length > 0 &&
      value.length <= max && !/[\r\n\0]/.test(value);

    if (
      !validLine(fullName, 200) || !validLine(email, 254) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      (studentId !== "" && !validLine(studentId, 200)) ||
      !INQUIRY_CATEGORIES.includes(category) || !URGENCY_LEVELS.includes(urgency) ||
      !validLine(subject, 300) || typeof message !== "string" ||
      !message.trim() || message.length > 20000
    ) {
      return res.status(400).json({ success: false, sent: false });
    }
    if (!isEmailConfigured()) {
      return res.status(503).json({ success: false, sent: false, code: "EMAIL_NOT_CONFIGURED" });
    }

    const recipientAddress = process.env.INQUIRY_RECIPIENT || INQUIRY_RECIPIENT;
    const mail = formatInquiry({ fullName, email, studentId, category, urgency, subject, message });
    try {
      const result = await sendHtmlEmail({
        to: recipientAddress,
        ...mail,
        html: `<pre style="white-space:pre-wrap">${escapeHtml(mail.text)}</pre>`,
        skipCloudRelay: true,
      });
      if (result.sent) return res.json({ success: true, sent: true });
    } catch {
      // Keep transport diagnostics and form contents out of public responses.
    }
    return res.status(502).json({ success: false, sent: false });
  });

  // 1. Password Changed Confirmation (Student / Faculty / Admin)
  router.post("/password-changed", requireAuth, async (req, res) => {
    try {
      const { userEmail, userName, userRole, timezone } = req.body || {};
      if (!userEmail) return res.status(400).json({ success: false, error: "userEmail required" });

      const telemetry = await getRequestTelemetry(req, timezone);
      const payload = buildPasswordChangedEmail({
        userName: userName || "Portal User",
        userEmail,
        userRole: userRole || "student",
        telemetry,
      });

      const result = await sendHtmlEmail({ to: userEmail, ...payload });
      return res.json({ success: true, ...result, telemetry });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 2. Mobile Number Changed Confirmation (Faculty / Student)
  router.post("/mobile-changed", requireAuth, async (req, res) => {
    try {
      const { userEmail, userName, userRole, previousMobile, newMobile, timezone } = req.body || {};
      if (!userEmail || !newMobile) {
        return res.status(400).json({ success: false, error: "userEmail and newMobile required" });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const payload = buildMobileChangedEmail({
        userName: userName || "Portal User",
        userEmail,
        userRole: userRole || "student",
        previousMobile,
        newMobile,
        telemetry,
      });

      const result = await sendHtmlEmail({ to: userEmail, ...payload });
      return res.json({ success: true, ...result, telemetry });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 3. Critical Security Alert (Student / Faculty / Admin)
  router.post("/security-alert", requireAuth, async (req, res) => {
    try {
      const { userEmail, userName, userRole, alertTitle, alertDescription, severity, timezone } =
        req.body || {};
      if (!userEmail || !alertTitle) {
        return res.status(400).json({ success: false, error: "userEmail and alertTitle required" });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const payload = buildSecurityAlertEmail({
        userName: userName || "Portal User",
        userEmail,
        userRole: userRole || "student",
        alertTitle,
        alertDescription: alertDescription || "Unusual account security activity was detected.",
        severity: severity === "critical" ? "critical" : "high",
        telemetry,
      });

      const result = await sendHtmlEmail({ to: userEmail, ...payload });
      return res.json({ success: true, ...result, telemetry });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 4. Student Assignment Submitted Receipt
  router.post("/assignment-submitted", requireAuth, async (req, res) => {
    try {
      const {
        studentEmail,
        studentName,
        studentIdNumber,
        courseCode,
        courseName,
        assignmentTitle,
        submissionId,
        fileNames,
        isLate,
        timezone,
      } = req.body || {};
      if (!studentEmail || !assignmentTitle) {
        return res.status(400).json({ success: false, error: "studentEmail and assignmentTitle required" });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const payload = buildAssignmentSubmittedEmail({
        studentName: studentName || "Student",
        studentEmail,
        studentId: studentIdNumber,
        courseCode: courseCode || "COURSE",
        courseName: courseName || "Academic Course",
        assignmentTitle,
        submissionId: submissionId || `SUB-${Date.now()}`,
        fileNames: Array.isArray(fileNames) ? fileNames : [],
        isLate: Boolean(isLate),
        telemetry,
      });

      const result = await sendHtmlEmail({ to: studentEmail, ...payload });
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 5. Approved Marks Published (Notifies Student + optional confirmation to Faculty)
  router.post("/marks-published", requireRole("admin", "faculty"), async (req, res) => {
    try {
      const {
        studentId,
        studentEmail,
        studentName,
        facultyEmail,
        facultyName,
        courseCode,
        courseName,
        assignmentTitle,
        marksObtained,
        maxMarks,
        letterGrade,
        feedback,
        timezone,
      } = req.body || {};

      const telemetry = await getRequestTelemetry(req, timezone);

      let targetStudentEmail = studentEmail;
      let targetStudentName = studentName || "Student";

      if (!targetStudentEmail && studentId) {
        if (await isMysqlAvailable()) {
          try {
            const db = getDbPool();
            const [rows]: any = await db.query(
              "SELECT name, email FROM users WHERE id = ? LIMIT 1",
              [studentId]
            );
            if (rows.length > 0) {
              targetStudentEmail = rows[0].email;
              targetStudentName = rows[0].name || targetStudentName;
            }
          } catch {
            markMysqlUnavailable();
          }
        }
        if (!targetStudentEmail) {
          const store = getLocalStore();
          const u = store.users.find((user) => user.id === studentId);
          if (u) {
            targetStudentEmail = u.email;
            targetStudentName = u.name || targetStudentName;
          }
        }
      }

      if (!targetStudentEmail) {
        return res.status(400).json({ success: false, error: "Could not resolve student email" });
      }

      const studentPayload = buildApprovedMarksPublishedEmail({
        recipientName: targetStudentName,
        recipientRole: "student",
        courseCode: courseCode || "COURSE",
        courseName: courseName || "Academic Course",
        assignmentTitle: assignmentTitle || "Assignment",
        marksObtained: Number(marksObtained) || 0,
        maxMarks: Number(maxMarks) || 100,
        letterGrade,
        feedback,
        approvedByName: facultyName || "Course Faculty",
        publishedAt: `${telemetry.timestamp} (${telemetry.timezone})`,
      });

      const studentRes = await sendHtmlEmail({ to: targetStudentEmail, ...studentPayload });

      let facultySent = false;
      if (facultyEmail && facultyEmail.toLowerCase() !== targetStudentEmail.toLowerCase()) {
        const facPayload = buildApprovedMarksPublishedEmail({
          recipientName: facultyName || "Faculty",
          recipientRole: "faculty",
          courseCode: courseCode || "COURSE",
          courseName: courseName || "Academic Course",
          assignmentTitle: assignmentTitle || "Assignment",
          marksObtained: Number(marksObtained) || 0,
          maxMarks: Number(maxMarks) || 100,
          letterGrade,
          feedback: feedback || `Approved and published for ${targetStudentName}.`,
          approvedByName: facultyName || "Course Faculty",
          publishedAt: `${telemetry.timestamp} (${telemetry.timezone})`,
        });
        const fRes = await sendHtmlEmail({ to: facultyEmail, ...facPayload });
        facultySent = fRes.sent;
      }

      return res.json({ success: true, studentSent: studentRes.sent, facultySent });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 6. New Course Assigned to Teacher / Faculty
  router.post("/course-assigned", requireRole("admin", "faculty"), async (req, res) => {
    try {
      const {
        facultyId,
        facultyEmail,
        facultyName,
        courseCode,
        courseName,
        departmentName,
        semester,
        credits,
        assignedBy,
      } = req.body || {};

      let targetEmail = facultyEmail;
      let targetName = facultyName || "Faculty Member";
      if (!targetEmail && facultyId) {
        if (await isMysqlAvailable()) {
          try {
            const db = getDbPool();
            const [rows]: any = await db.query(
              "SELECT name, email FROM users WHERE id = ? LIMIT 1",
              [facultyId]
            );
            if (rows.length > 0) {
              targetEmail = rows[0].email;
              targetName = rows[0].name || targetName;
            }
          } catch {
            markMysqlUnavailable();
          }
        }
        if (!targetEmail) {
          const store = getLocalStore();
          const u = store.users.find((user) => user.id === facultyId);
          if (u) {
            targetEmail = u.email;
            targetName = u.name || targetName;
          }
        }
      }

      if (!targetEmail) {
        return res.json({ success: false, skipped: true, reason: "No faculty email resolved" });
      }

      const payload = buildNewCourseAssignedFacultyEmail({
        facultyName: targetName,
        facultyEmail: targetEmail,
        courseCode: courseCode || "COURSE",
        courseName: courseName || "Academic Course",
        departmentName: departmentName || "Computer Science Department",
        semester: semester || 1,
        credits,
        assignedBy: assignedBy || "Administrator",
      });

      const result = await sendHtmlEmail({ to: targetEmail, ...payload });
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 7. Broadcast New Course or New Assignment Announcement -> To Course Faculty & Students
  router.post("/announce", requireRole("admin", "faculty"), async (req, res) => {
    try {
      const {
        announcementType,
        courseId,
        courseCode,
        courseName,
        departmentId,
        title,
        description,
        deadlineOrSchedule,
        semester,
        announcedBy,
        extraRecipients,
      } = req.body || {};

      if (!title || !courseCode) {
        return res.status(400).json({ success: false, error: "title and courseCode required" });
      }

      const recipientsMap = new Map<string, { email: string; name: string; role: string }>();

      if (Array.isArray(extraRecipients)) {
        for (const r of extraRecipients) {
          if (r?.email) {
            recipientsMap.set(String(r.email).toLowerCase(), {
              email: String(r.email),
              name: r.name || "Portal User",
              role: r.role || "student",
            });
          }
        }
      }

      const populateFromLocalStore = () => {
        const store = getLocalStore();
        let enrolledCount = 0;
        if (courseId) {
          const course = store.courses.find((c) => c.id === courseId);
          if (course) {
            const fIds: string[] = Array.isArray(course.facultyIds)
              ? course.facultyIds
              : course.facultyId
              ? [course.facultyId]
              : [];
            for (const fid of fIds) {
              const fac = store.users.find((u) => u.id === fid);
              if (fac?.email) {
                recipientsMap.set(fac.email.toLowerCase(), {
                  email: fac.email,
                  name: fac.name,
                  role: fac.role || "faculty",
                });
              }
            }
            const sIds: string[] = Array.isArray(course.enrolledStudentIds) ? course.enrolledStudentIds : [];
            enrolledCount = sIds.length;
            for (const sid of sIds) {
              const stu = store.users.find((u) => u.id === sid);
              if (stu?.email) {
                recipientsMap.set(stu.email.toLowerCase(), {
                  email: stu.email,
                  name: stu.name,
                  role: stu.role || "student",
                });
              }
            }
          }
        }

        for (const u of store.users) {
          if (!u.email || u.status !== "active") continue;
          if (u.role !== "faculty" && u.role !== "student") continue;
          const sameDept = !departmentId || u.departmentId === departmentId;
          const shouldIncludeStudent =
            u.role === "student" &&
            ((announcementType === "new_course" && sameDept) || (enrolledCount === 0 && sameDept) || !courseId);
          if (u.role === "faculty" || shouldIncludeStudent) {
            const key = u.email.toLowerCase();
            if (!recipientsMap.has(key)) {
              recipientsMap.set(key, {
                email: u.email,
                name: u.name,
                role: u.role,
              });
            }
          }
        }
      };

      if (!(await isMysqlAvailable())) {
        populateFromLocalStore();
      } else {
        try {
          const db = getDbPool();
          let enrolledCount = 0;
          if (courseId) {
            const [ciRows]: any = await db.query(
              `SELECT u.name, u.email, u.role
               FROM course_instructors ci
               JOIN users u ON ci.faculty_id = u.id
               WHERE ci.course_id = ?`,
              [courseId]
            );
            for (const row of ciRows) {
              if (row.email) {
                recipientsMap.set(row.email.toLowerCase(), {
                  email: row.email,
                  name: row.name,
                  role: row.role || "faculty",
                });
              }
            }

            const [ceRows]: any = await db.query(
              `SELECT u.name, u.email, u.role
               FROM course_enrollments ce
               JOIN users u ON ce.student_id = u.id
               WHERE ce.course_id = ?`,
              [courseId]
            );
            enrolledCount = ceRows.length;
            for (const row of ceRows) {
              if (row.email) {
                recipientsMap.set(row.email.toLowerCase(), {
                  email: row.email,
                  name: row.name,
                  role: row.role || "student",
                });
              }
            }
          }

          const [allUsers]: any = await db.query(
            "SELECT name, email, role, department_id FROM users WHERE status = 'active' AND role IN ('faculty', 'student')"
          );
          for (const u of allUsers) {
            if (!u.email) continue;
            const sameDept = !departmentId || u.department_id === departmentId;
            const shouldIncludeStudent =
              u.role === "student" &&
              ((announcementType === "new_course" && sameDept) || (enrolledCount === 0 && sameDept) || !courseId);
            if (u.role === "faculty" || shouldIncludeStudent) {
              const key = u.email.toLowerCase();
              if (!recipientsMap.has(key)) {
                recipientsMap.set(key, {
                  email: u.email,
                  name: u.name,
                  role: u.role,
                });
              }
            }
          }
        } catch {
          markMysqlUnavailable();
          populateFromLocalStore();
        }
      }

      let sentCount = 0;
      const recipients = Array.from(recipientsMap.values());
      for (const recipient of recipients) {
        const payload = buildCourseOrAssignmentAnnouncementEmail({
          recipientName: recipient.name,
          recipientRole: recipient.role,
          announcementType: announcementType === "new_course" ? "new_course" : "new_assignment",
          courseCode,
          courseName: courseName || courseCode,
          title,
          description: description || "Please review the portal for complete details.",
          deadlineOrSchedule,
          semester,
          announcedBy: announcedBy || "Administrator",
        });

        const resSend = await sendHtmlEmail({ to: recipient.email, ...payload });
        if (resSend.sent) sentCount++;
      }

      return res.json({
        success: true,
        totalRecipients: recipients.length,
        sentCount,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 8. Faculty Permission Update (Approved / Revoked / Updated)
  router.post("/faculty-permission", requireRole("admin"), async (req, res) => {
    try {
      const { facultyEmail, facultyName, permissionName, decision, details, reviewedByName, timezone } =
        req.body || {};
      if (!facultyEmail || !permissionName) {
        return res.status(400).json({ success: false, error: "facultyEmail and permissionName required" });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const payload = buildFacultyPermissionEmail({
        facultyName: facultyName || "Faculty Member",
        facultyEmail,
        permissionName,
        decision: decision === "revoked" || decision === "updated" ? decision : "approved",
        details: details || "Your institutional faculty permissions have been updated by the Administrator.",
        reviewedByName: reviewedByName || "Administrator",
        effectiveAt: `${telemetry.timestamp} (${telemetry.timezone})`,
      });

      const result = await sendHtmlEmail({ to: facultyEmail, ...payload });
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  return router;
}
