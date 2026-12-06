import express from "express";
import crypto from "crypto";
import { getDbPool, testDbConnection, toMysqlDatetime, toMysqlDate, safeJsonParse } from "./db";
import {
  extractClientIp,
  lookupIpLocation,
  getRequestTelemetry,
  sendHtmlEmail,
  isEmailConfigured,
  getEmailProviderName,
  buildLoginAlertEmail,
  buildLogoutAlertEmail,
  buildForgotPasswordEmail,
  buildAccountCreatedEmail,
  buildAccountDeletedEmail,
  buildDeletionRequestAdminEmail,
  buildDeletionDecisionStudentEmail,
  buildFacultyPermissionEmail,
  buildPasswordChangedEmail,
  buildSecurityAlertEmail,
} from "./emailService";

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseFileSizeToBytes(sizeLabel?: string | number): number {
  if (typeof sizeLabel === "number") return sizeLabel;
  if (!sizeLabel) return 0;
  const match = String(sizeLabel).match(/([\d.]+)\s*(B|KB|MB|GB)/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (unit === "B") return Math.round(num);
  if (unit === "KB") return Math.round(num * 1024);
  if (unit === "MB") return Math.round(num * 1024 * 1024);
  if (unit === "GB") return Math.round(num * 1024 * 1024 * 1024);
  return 0;
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export function createDbRouter(): express.Router {
  const router = express.Router();

  // Health check
  router.get("/health", async (_req, res) => {
    const status = await testDbConnection();
    if (!status.connected) {
      return res.status(503).json({ success: false, ...status });
    }
    return res.json({ success: true, ...status });
  });

  // Full bootstrap read so the frontend cache hydrates from MySQL on startup
  router.get("/bootstrap", async (_req, res) => {
    try {
      const db = getDbPool();

      const [deptRows]: any = await db.query("SELECT * FROM departments ORDER BY created_at ASC");
      const [userRows]: any = await db.query("SELECT * FROM users ORDER BY joined_date DESC");
      const [courseRows]: any = await db.query("SELECT * FROM courses ORDER BY created_at DESC");
      const [ciRows]: any = await db.query("SELECT * FROM course_instructors");
      const [ceRows]: any = await db.query("SELECT * FROM course_enrollments");
      const [cdRows]: any = await db.query("SELECT * FROM course_documents ORDER BY uploaded_at DESC");
      const [asgRows]: any = await db.query("SELECT * FROM assignments ORDER BY created_at DESC");
      const [arRows]: any = await db.query("SELECT * FROM assignment_resources");
      const [subRows]: any = await db.query("SELECT * FROM submissions ORDER BY submitted_at DESC");
      const [sfRows]: any = await db.query("SELECT * FROM submission_files");
      const [gradeRows]: any = await db.query("SELECT * FROM grades");
      const [gatRows]: any = await db.query("SELECT * FROM grade_audit_trail ORDER BY changed_at ASC");
      const [notifRows]: any = await db.query("SELECT * FROM notifications ORDER BY created_at DESC");
      const [auditRows]: any = await db.query("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 500");
      const [tplRows]: any = await db.query("SELECT * FROM email_templates");

      const deptMap = new Map<string, any>();
      deptRows.forEach((d: any) => deptMap.set(d.id, d));

      const userMap = new Map<string, any>();
      userRows.forEach((u: any) => userMap.set(u.id, u));

      // Group course relations
      const courseInstructors = new Map<string, string[]>();
      ciRows.forEach((r: any) => {
        const list = courseInstructors.get(r.course_id) || [];
        list.push(r.faculty_id);
        courseInstructors.set(r.course_id, list);
      });

      const courseEnrollments = new Map<string, string[]>();
      const studentEnrolledCourses = new Map<string, string[]>();
      ceRows.forEach((r: any) => {
        const stuList = courseEnrollments.get(r.course_id) || [];
        stuList.push(r.student_id);
        courseEnrollments.set(r.course_id, stuList);

        const cList = studentEnrolledCourses.get(r.student_id) || [];
        cList.push(r.course_id);
        studentEnrolledCourses.set(r.student_id, cList);
      });

      const courseDocs = new Map<string, any[]>();
      cdRows.forEach((doc: any) => {
        const list = courseDocs.get(doc.course_id) || [];
        const uploader = doc.uploaded_by_id ? userMap.get(doc.uploaded_by_id) : null;
        list.push({
          id: doc.id,
          name: doc.name,
          fileName: doc.file_name,
          fileSize: doc.file_size,
          fileType: doc.file_type,
          category: doc.category,
          description: doc.description || undefined,
          dataUrl: doc.file_url,
          uploadedBy: uploader?.name || "Faculty",
          uploadedById: doc.uploaded_by_id || "",
          uploadedAt: toIsoString(doc.uploaded_at),
        });
        courseDocs.set(doc.course_id, list);
      });

      const departments = deptRows.map((d: any) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        head: d.head_name,
        headOfDepartment: d.head_name,
        building: d.building || undefined,
        contactEmail: d.contact_email || undefined,
        status: d.status,
        description: d.description || undefined,
        coursesCount: courseRows.filter((c: any) => c.department_id === d.id).length,
      }));

      const users = userRows.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        avatarUrl: u.avatar_url || "",
        coverUrl: u.cover_url || undefined,
        status: u.status,
        phone: u.phone || undefined,
        address: u.address || undefined,
        bio: u.bio || undefined,
        enrolledCourseIds: studentEnrolledCourses.get(u.id) || [],
        departmentId: u.department_id,
        departmentName: deptMap.get(u.department_id)?.name || undefined,
        studentIdNumber: u.student_id_number || undefined,
        employeeIdNumber: u.role !== 'student' ? (u.student_id_number || undefined) : undefined,
        semester: u.semester ?? undefined,
        program: u.program || undefined,
        designation: u.designation || undefined,
        qualification: u.qualification || undefined,
        alternateEmail: u.alternate_email || undefined,
        dateOfJoining: u.date_of_joining ? String(u.date_of_joining).slice(0, 10) : undefined,
        researchInterests: u.research_interests || undefined,
        phdMphilTitle: u.phd_mphil_title || undefined,
        institution: u.institution || undefined,
        joinedDate: toIsoString(u.joined_date),
        createdAt: toIsoString(u.created_at),
      }));

      const courseMap = new Map<string, any>();
      const courses = courseRows.map((c: any) => {
        const dept = deptMap.get(c.department_id);
        const facultyIds = courseInstructors.get(c.id) || [];
        const facultyNames = facultyIds.map((fid) => userMap.get(fid)?.name).filter(Boolean);
        const mapped = {
          id: c.id,
          courseCode: c.course_code,
          code: c.course_code,
          courseName: c.course_name,
          title: c.course_name,
          departmentId: c.department_id,
          departmentCode: dept?.code || undefined,
          departmentName: dept?.name || undefined,
          semester: c.semester ?? undefined,
          academicYear: c.academic_year || undefined,
          facultyId: facultyIds[0] || "",
          facultyIds,
          facultyName: facultyNames[0] || "",
          facultyNames,
          enrolledStudentIds: courseEnrollments.get(c.id) || [],
          description: c.description || "",
          syllabus: c.syllabus || undefined,
          credits: c.credits,
          status: c.status,
          documents: courseDocs.get(c.id) || [],
        };
        courseMap.set(c.id, mapped);
        return mapped;
      });

      const asgResources = new Map<string, any[]>();
      arRows.forEach((r: any) => {
        const list = asgResources.get(r.assignment_id) || [];
        list.push({
          id: r.id,
          name: r.name,
          size: r.file_size,
          type: r.file_type,
          url: r.url || undefined,
        });
        asgResources.set(r.assignment_id, list);
      });

      const asgMap = new Map<string, any>();
      const assignments = asgRows.map((a: any) => {
        const course = courseMap.get(a.course_id);
        const faculty = userMap.get(a.faculty_id);
        const mapped = {
          id: a.id,
          courseId: a.course_id,
          courseCode: course?.courseCode || "",
          courseName: course?.courseName || "",
          facultyId: a.faculty_id,
          facultyName: faculty?.name || "Faculty",
          title: a.title,
          description: a.description || "",
          instructions: a.instructions || "",
          maxMarks: a.max_marks,
          publishedAt: toIsoString(a.published_at || a.created_at),
          dueAt: toIsoString(a.due_at),
          allowLateSubmission: Boolean(a.allow_late_submission),
          latePenaltyPercentPerDay: a.late_penalty_percent_per_day,
          allowResubmission: Boolean(a.allow_resubmission),
          maxResubmissions: a.max_resubmissions,
          allowedFileTypes: safeJsonParse<string[]>(a.allowed_file_types, ["pdf", "docx", "zip"]),
          maxFileSizeMb: a.max_file_size_mb,
          resources: asgResources.get(a.id) || [],
          status: a.status,
          createdAt: toIsoString(a.created_at),
        };
        asgMap.set(a.id, mapped);
        return mapped;
      });

      const subFileMap = new Map<string, any>();
      sfRows.forEach((sf: any) => subFileMap.set(sf.submission_id, sf));

      const auditByGrade = new Map<string, any[]>();
      gatRows.forEach((t: any) => {
        const list = auditByGrade.get(t.grade_id) || [];
        const changer = t.changed_by ? userMap.get(t.changed_by) : null;
        list.push({
          action: t.action,
          by: changer?.name || "Faculty",
          at: toIsoString(t.changed_at),
          oldMarks: t.old_marks !== null && t.old_marks !== undefined ? Number(t.old_marks) : undefined,
          newMarks: t.new_marks !== null && t.new_marks !== undefined ? Number(t.new_marks) : undefined,
        });
        auditByGrade.set(t.grade_id, list);
      });

      const gradeBySub = new Map<string, any>();
      gradeRows.forEach((g: any) => {
        const faculty = userMap.get(g.faculty_id);
        gradeBySub.set(g.submission_id, {
          id: g.id,
          submissionId: g.submission_id,
          assignmentId: g.assignment_id,
          studentId: g.student_id,
          facultyId: g.faculty_id,
          facultyName: faculty?.name || "Faculty",
          gradedByName: faculty?.name || "Faculty",
          marksObtained: Number(g.marks_obtained),
          maxMarks: g.max_marks,
          percentage: Number(g.percentage),
          feedback: g.feedback || "",
          internalNotes: g.internal_notes || undefined,
          privateNotes: g.private_notes || undefined,
          gradedAt: toIsoString(g.graded_at),
          auditTrail: auditByGrade.get(g.id) || [],
        });
      });

      const submissions = subRows.map((s: any) => {
        const asg = asgMap.get(s.assignment_id);
        const course = courseMap.get(s.course_id);
        const student = userMap.get(s.student_id);
        const sf = subFileMap.get(s.id);
        const fileSizeFormatted = sf ? formatFileSize(Number(sf.file_size_bytes)) : "0 KB";
        return {
          id: s.id,
          assignmentId: s.assignment_id,
          assignmentTitle: asg?.title || "Assignment",
          courseId: s.course_id,
          courseCode: course?.courseCode || "",
          courseName: course?.courseName || "",
          studentId: s.student_id,
          studentName: student?.name || "Student",
          studentIdNumber: student?.student_id_number || "STU",
          fileName: sf?.original_filename || "submission",
          fileKey: sf?.file_key || undefined,
          storedFileName: sf?.stored_filename || undefined,
          fileSize: fileSizeFormatted,
          fileType: sf?.mime_type || "application/octet-stream",
          fileMetadata: sf
            ? {
                id: sf.id,
                fileKey: sf.file_key,
                originalFilename: sf.original_filename,
                fileSize: Number(sf.file_size_bytes),
                fileSizeFormatted,
                mimeType: sf.mime_type,
                extension: sf.extension,
                sha256Hash: sf.sha256_hash,
                uploadTime: toIsoString(sf.upload_time),
                user: {
                  id: s.student_id,
                  name: student?.name || "Student",
                  email: student?.email || "",
                  role: "student",
                  studentIdNumber: student?.student_id_number || undefined,
                },
                assignment: {
                  id: s.assignment_id,
                  title: asg?.title,
                  courseId: s.course_id,
                  courseCode: course?.courseCode,
                  courseName: course?.courseName,
                },
                submission: {
                  id: s.id,
                  receiptId: s.receipt_id,
                  version: s.version,
                },
              }
            : undefined,
          comments: s.comments || undefined,
          submittedAt: toIsoString(s.submitted_at),
          isLate: Boolean(s.is_late),
          lateDays: s.late_days,
          latePenaltyPercent: Number(s.late_penalty_percent),
          version: s.version,
          status: s.status,
          receiptId: s.receipt_id,
          grade: gradeBySub.get(s.id),
        };
      });

      const notifications = notifRows.map((n: any) => ({
        id: n.id,
        userId: n.user_id,
        roleScope: n.role_scope,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: Boolean(n.is_read),
        actionTab: n.action_tab || undefined,
        createdAt: toIsoString(n.created_at),
      }));

      const auditLogs = auditRows.map((l: any) => ({
        id: l.id,
        userId: l.user_id || "system",
        userName: l.user_name,
        userRole: l.user_role,
        action: l.action,
        entityType: l.entity_type || undefined,
        targetEntity: l.target_entity || undefined,
        entityId: l.entity_id || undefined,
        details: l.details,
        ipAddress: l.ip_address,
        status: l.status || undefined,
        timestamp: toIsoString(l.timestamp),
      }));

      const emailTemplates = tplRows.map((t: any) => ({
        id: t.id,
        key: t.template_key,
        name: t.name,
        subject: t.subject,
        bodyTemplate: t.body_template,
        lastUpdated: toIsoString(t.last_updated),
      }));

      return res.json({
        success: true,
        data: {
          departments,
          users,
          courses,
          assignments,
          submissions,
          notifications,
          auditLogs,
          emailTemplates,
        },
      });
    } catch (err: any) {
      console.error("[MySQL Bootstrap] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message || "Failed to load bootstrap data" });
    }
  });

  // =========================================================================
  // DEPARTMENTS
  // =========================================================================
  router.post("/departments", async (req, res) => {
    try {
      const d = req.body;
      const db = getDbPool();
      await db.query(
        `INSERT INTO departments (id, name, code, head_name, building, contact_email, status, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           code = VALUES(code),
           head_name = VALUES(head_name),
           building = VALUES(building),
           contact_email = VALUES(contact_email),
           status = VALUES(status),
           description = VALUES(description)`,
        [
          d.id,
          d.name,
          d.code,
          d.headOfDepartment || d.head || "Department Head",
          d.building || null,
          d.contactEmail || null,
          d.status || "active",
          d.description || null,
        ]
      );
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.delete("/departments/:id", async (req, res) => {
    try {
      const db = getDbPool();
      await db.query("UPDATE courses SET department_id = 'dept-1' WHERE department_id = ?", [req.params.id]);
      await db.query("DELETE FROM departments WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // USERS & CREDENTIALS
  // =========================================================================
  router.post("/users", async (req, res) => {
    try {
      const u = req.body;
      const db = getDbPool();
      const deptId = u.departmentId || "dept-1";
      const passwordHash = u.passwordHash || crypto.createHash("sha256").update("password123").digest("hex");

      // Ensure referenced department exists so FK never rejects valid registrations on fresh DBs
      const [deptExists]: any = await db.query("SELECT id FROM departments WHERE id = ? LIMIT 1", [deptId]);
      if (deptExists.length === 0) {
        await db.query(
          `INSERT IGNORE INTO departments (id, name, code, head_name, status)
           VALUES (?, ?, ?, 'Department Head', 'active')`,
          [deptId, u.departmentName || "Computer Science Department", deptId.toUpperCase().slice(0, 16)]
        );
      }

      await db.query(
        `INSERT INTO users (
          id, name, email, password_hash, role, status, department_id,
          student_id_number, semester, program,
          designation, qualification, alternate_email, date_of_joining,
          research_interests, phd_mphil_title, institution, phone, address,
          bio, avatar_url, cover_url, joined_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          email = VALUES(email),
          role = VALUES(role),
          status = VALUES(status),
          department_id = VALUES(department_id),
          student_id_number = VALUES(student_id_number),
          semester = VALUES(semester),
          program = VALUES(program),
          designation = VALUES(designation),
          qualification = VALUES(qualification),
          alternate_email = VALUES(alternate_email),
          date_of_joining = VALUES(date_of_joining),
          research_interests = VALUES(research_interests),
          phd_mphil_title = VALUES(phd_mphil_title),
          institution = VALUES(institution),
          phone = VALUES(phone),
          address = VALUES(address),
          bio = VALUES(bio),
          avatar_url = VALUES(avatar_url),
          cover_url = VALUES(cover_url)`,
        [
          u.id,
          u.name,
          u.email,
          passwordHash,
          u.role || "student",
          u.status || "active",
          deptId,
          u.studentIdNumber || u.employeeIdNumber || null,
          u.semester ?? null,
          u.program || null,
          u.designation || null,
          u.qualification || null,
          u.alternateEmail || null,
          toMysqlDate(u.dateOfJoining),
          u.researchInterests || null,
          u.phdMphilTitle || null,
          u.institution || null,
          u.phone || null,
          u.address || null,
          u.bio || null,
          u.avatarUrl || null,
          u.coverUrl || null,
          toMysqlDatetime(u.joinedDate) || toMysqlDatetime(new Date()),
        ]
      );
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.patch("/users/:id/password", async (req, res) => {
    try {
      const db = getDbPool();
      const { passwordHash } = req.body;
      if (!passwordHash) return res.status(400).json({ success: false, error: "passwordHash required" });
      await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.delete("/users/:id", async (req, res) => {
    try {
      const db = getDbPool();
      await db.query("DELETE FROM users WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // COURSES (with instructors, enrollments, documents)
  // =========================================================================
  router.post("/courses", async (req, res) => {
    const conn = await getDbPool().getConnection();
    try {
      const c = req.body;
      await conn.beginTransaction();

      const courseDeptId = c.departmentId || "dept-1";
      const [cDeptExists]: any = await conn.query("SELECT id FROM departments WHERE id = ? LIMIT 1", [courseDeptId]);
      if (cDeptExists.length === 0) {
        await conn.query(
          `INSERT IGNORE INTO departments (id, name, code, head_name, status)
           VALUES (?, ?, ?, 'Department Head', 'active')`,
          [courseDeptId, c.departmentName || "Computer Science Department", courseDeptId.toUpperCase().slice(0, 16)]
        );
      }

      await conn.query(
        `INSERT INTO courses (id, course_code, course_name, department_id, semester, academic_year, credits, description, syllabus, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           course_code = VALUES(course_code),
           course_name = VALUES(course_name),
           department_id = VALUES(department_id),
           semester = VALUES(semester),
           academic_year = VALUES(academic_year),
           credits = VALUES(credits),
           description = VALUES(description),
           syllabus = VALUES(syllabus),
           status = VALUES(status)`,
        [
          c.id,
          c.courseCode || c.code,
          c.courseName || c.title,
          c.departmentId || "dept-1",
          c.semester ?? null,
          c.academicYear || null,
          c.credits || 3,
          c.description || null,
          c.syllabus || null,
          c.status || "active",
        ]
      );

      // Sync instructors (only valid existing user IDs)
      const facultyIds: string[] = Array.isArray(c.facultyIds)
        ? c.facultyIds
        : c.facultyId
        ? [c.facultyId]
        : [];
      await conn.query("DELETE FROM course_instructors WHERE course_id = ?", [c.id]);
      for (const fid of facultyIds) {
        if (fid) {
          const [exists]: any = await conn.query("SELECT id FROM users WHERE id = ? LIMIT 1", [fid]);
          if (exists.length > 0) {
            await conn.query(
              "INSERT IGNORE INTO course_instructors (course_id, faculty_id) VALUES (?, ?)",
              [c.id, fid]
            );
          }
        }
      }

      // Sync student enrollments (only valid existing user IDs)
      const studentIds: string[] = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
      await conn.query("DELETE FROM course_enrollments WHERE course_id = ?", [c.id]);
      for (const sid of studentIds) {
        if (sid) {
          const [exists]: any = await conn.query("SELECT id FROM users WHERE id = ? LIMIT 1", [sid]);
          if (exists.length > 0) {
            await conn.query(
              "INSERT IGNORE INTO course_enrollments (course_id, student_id) VALUES (?, ?)",
              [c.id, sid]
            );
          }
        }
      }

      // Sync course documents if present
      if (Array.isArray(c.documents)) {
        await conn.query("DELETE FROM course_documents WHERE course_id = ?", [c.id]);
        for (const doc of c.documents) {
          await conn.query(
            `INSERT INTO course_documents (id, course_id, name, file_name, file_size, file_type, category, description, file_url, uploaded_by_id, uploaded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              doc.id,
              c.id,
              doc.name,
              doc.fileName,
              doc.fileSize || "0 KB",
              doc.fileType || "application/octet-stream",
              doc.category || "lecture",
              doc.description || null,
              doc.dataUrl || "",
              doc.uploadedById || null,
              toMysqlDatetime(doc.uploadedAt) || toMysqlDatetime(new Date()),
            ]
          );
        }
      }

      await conn.commit();
      return res.json({ success: true });
    } catch (err: any) {
      await conn.rollback();
      return res.status(500).json({ success: false, error: err?.message });
    } finally {
      conn.release();
    }
  });

  router.delete("/courses/:id", async (req, res) => {
    try {
      const db = getDbPool();
      await db.query("DELETE FROM courses WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // ASSIGNMENTS
  // =========================================================================
  router.post("/assignments", async (req, res) => {
    const conn = await getDbPool().getConnection();
    try {
      const a = req.body;
      await conn.beginTransaction();

      // Ensure faculty_id references a valid user row
      let resolvedFacultyId = a.facultyId;
      const [facRows]: any = await conn.query("SELECT id FROM users WHERE id = ? LIMIT 1", [resolvedFacultyId || ""]);
      if (facRows.length === 0) {
        const [fallbackFac]: any = await conn.query(
          "SELECT id FROM users WHERE role IN ('faculty', 'admin') ORDER BY FIELD(role, 'faculty', 'admin') LIMIT 1"
        );
        resolvedFacultyId = fallbackFac[0]?.id || "user-fac-1";
      }

      await conn.query(
        `INSERT INTO assignments (
          id, course_id, faculty_id, title, description, instructions, max_marks,
          published_at, due_at, allow_late_submission, late_penalty_percent_per_day,
          allow_resubmission, max_resubmissions, allowed_file_types, max_file_size_mb, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          course_id = VALUES(course_id),
          faculty_id = VALUES(faculty_id),
          title = VALUES(title),
          description = VALUES(description),
          instructions = VALUES(instructions),
          max_marks = VALUES(max_marks),
          published_at = VALUES(published_at),
          due_at = VALUES(due_at),
          allow_late_submission = VALUES(allow_late_submission),
          late_penalty_percent_per_day = VALUES(late_penalty_percent_per_day),
          allow_resubmission = VALUES(allow_resubmission),
          max_resubmissions = VALUES(max_resubmissions),
          allowed_file_types = VALUES(allowed_file_types),
          max_file_size_mb = VALUES(max_file_size_mb),
          status = VALUES(status)`,
        [
          a.id,
          a.courseId,
          resolvedFacultyId,
          a.title,
          a.description || null,
          a.instructions || null,
          a.maxMarks || 100,
          toMysqlDatetime(a.publishedAt),
          toMysqlDatetime(a.dueAt) || toMysqlDatetime(new Date()),
          a.allowLateSubmission ? 1 : 0,
          a.latePenaltyPercentPerDay ?? 0,
          a.allowResubmission ? 1 : 0,
          a.maxResubmissions ?? 1,
          JSON.stringify(a.allowedFileTypes || ["pdf", "docx", "zip"]),
          a.maxFileSizeMb || 25,
          a.status || "published",
          toMysqlDatetime(a.createdAt) || toMysqlDatetime(new Date()),
        ]
      );

      if (Array.isArray(a.resources)) {
        await conn.query("DELETE FROM assignment_resources WHERE assignment_id = ?", [a.id]);
        for (const r of a.resources) {
          await conn.query(
            `INSERT INTO assignment_resources (id, assignment_id, name, file_size, file_type, url)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [r.id, a.id, r.name, r.size || "0 KB", r.type || "file", r.url || null]
          );
        }
      }

      await conn.commit();
      return res.json({ success: true });
    } catch (err: any) {
      await conn.rollback();
      return res.status(500).json({ success: false, error: err?.message });
    } finally {
      conn.release();
    }
  });

  router.delete("/assignments/:id", async (req, res) => {
    try {
      const db = getDbPool();
      await db.query("DELETE FROM assignments WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // SUBMISSIONS & GRADES
  // =========================================================================
  router.post("/submissions", async (req, res) => {
    const conn = await getDbPool().getConnection();
    try {
      const s = req.body;
      await conn.beginTransaction();

      await conn.query(
        `INSERT INTO submissions (
          id, assignment_id, course_id, student_id, receipt_id, version,
          comments, submitted_at, is_late, late_days, late_penalty_percent, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          comments = VALUES(comments),
          status = VALUES(status),
          version = VALUES(version)`,
        [
          s.id,
          s.assignmentId,
          s.courseId,
          s.studentId,
          s.receiptId,
          s.version || 1,
          s.comments || null,
          toMysqlDatetime(s.submittedAt) || toMysqlDatetime(new Date()),
          s.isLate ? 1 : 0,
          s.lateDays || 0,
          s.latePenaltyPercent || 0,
          s.status || "submitted",
        ]
      );

      // Persist file metadata if available
      const meta = s.fileMetadata;
      const fileKey = meta?.fileKey || s.fileKey || `submission-${s.id}`;
      const originalName = meta?.originalFilename || s.fileName || "submission";
      const storedName = s.storedFileName || fileKey;
      const sizeBytes = meta?.fileSize || parseFileSizeToBytes(s.fileSize);
      const mimeType = meta?.mimeType || s.fileType || "application/octet-stream";
      const ext = meta?.extension || (originalName.includes(".") ? originalName.split(".").pop() : "bin");
      const sha256 =
        meta?.sha256Hash && meta.sha256Hash.length === 64
          ? meta.sha256Hash
          : crypto.createHash("sha256").update(`${s.id}:${originalName}`).digest("hex");

      await conn.query(
        `INSERT INTO submission_files (
          id, submission_id, file_key, original_filename, stored_filename,
          file_size_bytes, mime_type, extension, sha256_hash, upload_time
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          original_filename = VALUES(original_filename),
          file_size_bytes = VALUES(file_size_bytes)`,
        [
          meta?.id || `sf-${s.id}`,
          s.id,
          fileKey,
          originalName,
          storedName,
          sizeBytes,
          mimeType,
          String(ext).slice(0, 32),
          sha256,
          toMysqlDatetime(meta?.uploadTime || s.submittedAt) || toMysqlDatetime(new Date()),
        ]
      );

      await conn.commit();
      return res.json({ success: true });
    } catch (err: any) {
      await conn.rollback();
      return res.status(500).json({ success: false, error: err?.message });
    } finally {
      conn.release();
    }
  });

  router.delete("/submissions/:id", async (req, res) => {
    try {
      const db = getDbPool();
      await db.query("DELETE FROM submissions WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/submissions/:id/grade", async (req, res) => {
    const conn = await getDbPool().getConnection();
    try {
      const g = req.body;
      await conn.beginTransaction();

      await conn.query("UPDATE submissions SET status = 'graded' WHERE id = ?", [req.params.id]);

      await conn.query(
        `INSERT INTO grades (
          id, submission_id, assignment_id, student_id, faculty_id,
          marks_obtained, max_marks, percentage, feedback, internal_notes, private_notes, graded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          faculty_id = VALUES(faculty_id),
          marks_obtained = VALUES(marks_obtained),
          max_marks = VALUES(max_marks),
          percentage = VALUES(percentage),
          feedback = VALUES(feedback),
          internal_notes = VALUES(internal_notes),
          private_notes = VALUES(private_notes),
          graded_at = VALUES(graded_at)`,
        [
          g.id,
          req.params.id,
          g.assignmentId,
          g.studentId,
          g.facultyId,
          g.marksObtained,
          g.maxMarks,
          g.percentage,
          g.feedback || null,
          g.internalNotes || null,
          g.privateNotes || null,
          toMysqlDatetime(g.gradedAt) || toMysqlDatetime(new Date()),
        ]
      );

      if (Array.isArray(g.auditTrail) && g.auditTrail.length > 0) {
        const latest = g.auditTrail[g.auditTrail.length - 1];
        await conn.query(
          `INSERT INTO grade_audit_trail (id, grade_id, action, changed_by, old_marks, new_marks, changed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            `gat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            g.id,
            latest.action || "Grade Published",
            g.facultyId || null,
            latest.oldMarks ?? null,
            latest.newMarks ?? g.marksObtained,
            toMysqlDatetime(latest.at) || toMysqlDatetime(new Date()),
          ]
        );
      }

      await conn.commit();
      return res.json({ success: true });
    } catch (err: any) {
      await conn.rollback();
      return res.status(500).json({ success: false, error: err?.message });
    } finally {
      conn.release();
    }
  });

  // =========================================================================
  // NOTIFICATIONS, AUDIT LOGS & EMAIL TEMPLATES
  // =========================================================================
  router.post("/notifications", async (req, res) => {
    try {
      const n = req.body;
      const db = getDbPool();
      await db.query(
        `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE is_read = VALUES(is_read)`,
        [
          n.id,
          n.userId,
          n.roleScope || "all",
          n.title,
          n.message,
          n.type || "system",
          n.isRead ? 1 : 0,
          n.actionTab || null,
          toMysqlDatetime(n.createdAt) || toMysqlDatetime(new Date()),
        ]
      );
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.patch("/notifications/:id/read", async (req, res) => {
    try {
      const db = getDbPool();
      await db.query("UPDATE notifications SET is_read = 1 WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.patch("/notifications/read-all", async (req, res) => {
    try {
      const { userId } = req.body;
      const db = getDbPool();
      await db.query("UPDATE notifications SET is_read = 1 WHERE user_id = ? OR role_scope = 'all'", [userId]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.delete("/notifications", async (req, res) => {
    try {
      const userId = String(req.query.userId || "");
      const db = getDbPool();
      await db.query("DELETE FROM notifications WHERE user_id = ? OR role_scope = 'all'", [userId]);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/audit-logs", async (req, res) => {
    try {
      const l = req.body;
      const db = getDbPool();
      await db.query(
        `INSERT INTO audit_logs (id, user_id, user_name, user_role, action, entity_type, target_entity, entity_id, details, ip_address, status, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          l.id,
          l.userId && l.userId !== "system" && l.userId !== "admin" ? l.userId : null,
          l.userName || "System",
          l.userRole || "admin",
          l.action,
          l.entityType || null,
          l.targetEntity || null,
          l.entityId || null,
          l.details || "",
          l.ipAddress || "127.0.0.1",
          l.status || null,
          toMysqlDatetime(l.timestamp) || toMysqlDatetime(new Date()),
        ]
      );
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/email-templates", async (req, res) => {
    try {
      const t = req.body;
      const db = getDbPool();
      await db.query(
        `INSERT INTO email_templates (id, template_key, name, subject, body_template)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           subject = VALUES(subject),
           body_template = VALUES(body_template)`,
        [t.id, t.key, t.name, t.subject, t.bodyTemplate]
      );
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // AUTH LOGIN / LOGOUT SESSION TRACKING & SECURITY HTML EMAILS
  // =========================================================================
  async function ensureLoginSessionsTable() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS user_login_sessions (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NULL,
        user_name VARCHAR(150) NOT NULL,
        user_email VARCHAR(180) NOT NULL,
        user_role ENUM('student', 'faculty', 'admin') NOT NULL,
        ip_address VARCHAR(45) NOT NULL,
        location VARCHAR(255) NULL,
        timezone VARCHAR(100) NULL,
        user_agent TEXT NULL,
        login_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        logout_at DATETIME NULL,
        session_status ENUM('active', 'logged_out') NOT NULL DEFAULT 'active',
        CONSTRAINT fk_uls_user
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  router.get("/login-sessions", async (_req, res) => {
    try {
      await ensureLoginSessionsTable();
      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT * FROM user_login_sessions ORDER BY login_at DESC LIMIT 200"
      );
      return res.json({ success: true, sessions: rows });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/auth/login-event", async (req, res) => {
    try {
      const { sessionId, userId, userName, userEmail, userRole, timezone } = req.body || {};
      if (!userEmail || !userName) {
        return res.status(400).json({ success: false, error: "userEmail and userName are required." });
      }

      const db = getDbPool();
      await ensureLoginSessionsTable();

      const ipAddress = extractClientIp(req);
      const geo = await lookupIpLocation(req, ipAddress);
      const resolvedTz = timezone || geo.timezone || "Asia/Kolkata";
      const userAgent = String(req.headers["user-agent"] || "Web Browser");

      let formattedLoginTime = new Date().toISOString();
      try {
        formattedLoginTime = new Date().toLocaleString("en-IN", {
          timeZone: resolvedTz,
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        });
      } catch {
        formattedLoginTime = new Date().toUTCString();
      }

      const id = sessionId || `sess-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const validUserId = userId && userId !== "system" ? userId : null;
      let resolvedUserId: string | null = null;
      let resolvedStudentIdNumber: string | undefined;
      if (validUserId) {
        const [uRows]: any = await db.query(
          "SELECT id, student_id_number FROM users WHERE id = ? LIMIT 1",
          [validUserId]
        );
        if (uRows.length > 0) {
          resolvedUserId = validUserId;
          resolvedStudentIdNumber = uRows[0].student_id_number || undefined;
        }
      }
      const validRole = userRole === "admin" || userRole === "faculty" ? userRole : "student";

      await db.query(
        `INSERT INTO user_login_sessions (
          id, user_id, user_name, user_email, user_role,
          ip_address, location, timezone, user_agent, login_at, session_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          id,
          resolvedUserId,
          userName,
          userEmail,
          validRole,
          ipAddress,
          geo.location,
          resolvedTz,
          userAgent,
          toMysqlDatetime(new Date()),
        ]
      );

      // Send HTML Security Login Alert Email (works for student, faculty, and admin)
      const emailPayload = buildLoginAlertEmail({
        userName,
        userEmail,
        userRole: validRole,
        institutionalId: resolvedStudentIdNumber,
        ipAddress,
        location: geo.location,
        loginTime: formattedLoginTime,
        timezone: resolvedTz,
        userAgent,
      });

      const mailResult = await sendHtmlEmail({
        to: userEmail,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      return res.json({
        success: true,
        sessionId: id,
        ipAddress,
        location: geo.location,
        timezone: resolvedTz,
        loginTime: formattedLoginTime,
        emailSent: mailResult.sent,
        emailError: mailResult.error,
      });
    } catch (err: any) {
      console.error("[LoginSession] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/auth/logout-event", async (req, res) => {
    try {
      const { sessionId, userId, userEmail, userName, userRole, timezone } = req.body || {};
      const db = getDbPool();
      await ensureLoginSessionsTable();
      const now = toMysqlDatetime(new Date());

      // Look up active session metadata before closing so we can send a complete Logout Confirmation email
      let sessionRow: any = null;
      if (sessionId) {
        const [sRows]: any = await db.query(
          "SELECT * FROM user_login_sessions WHERE id = ? LIMIT 1",
          [sessionId]
        );
        sessionRow = sRows[0] || null;
      } else if (userId || userEmail) {
        const [sRows]: any = await db.query(
          `SELECT * FROM user_login_sessions
           WHERE (${userId ? "user_id = ?" : "0=1"} OR LOWER(user_email) = LOWER(?))
           ORDER BY login_at DESC LIMIT 1`,
          userId ? [userId, userEmail || ""] : [userEmail || ""]
        );
        sessionRow = sRows[0] || null;
      }

      if (sessionId) {
        await db.query(
          `UPDATE user_login_sessions
           SET logout_at = ?, session_status = 'logged_out'
           WHERE id = ?`,
          [now, sessionId]
        );
      }

      if (userId) {
        await db.query(
          `UPDATE user_login_sessions
           SET logout_at = ?, session_status = 'logged_out'
           WHERE user_id = ? AND session_status = 'active'`,
          [now, userId]
        );
      }

      if (userEmail) {
        await db.query(
          `UPDATE user_login_sessions
           SET logout_at = ?, session_status = 'logged_out'
           WHERE LOWER(user_email) = LOWER(?) AND session_status = 'active'`,
          [now, userEmail]
        );
      }

      const targetEmail = userEmail || sessionRow?.user_email;
      const targetName = userName || sessionRow?.user_name || "Portal User";
      const targetRole = userRole || sessionRow?.user_role || "student";

      let emailSent = false;
      if (targetEmail) {
        const telemetry = await getRequestTelemetry(req, timezone || sessionRow?.timezone);
        let sessionDuration: string | undefined;
        if (sessionRow?.login_at) {
          const diffMs = Math.max(0, Date.now() - new Date(sessionRow.login_at).getTime());
          const mins = Math.round(diffMs / 60000);
          sessionDuration = mins < 1 ? "Less than 1 minute" : `${mins} min(s)`;
        }
        const logoutMail = buildLogoutAlertEmail({
          userName: targetName,
          userEmail: targetEmail,
          userRole: targetRole,
          ipAddress: telemetry.ipAddress,
          location: telemetry.location,
          logoutTime: telemetry.timestamp,
          timezone: telemetry.timezone,
          userAgent: telemetry.userAgent,
          sessionDuration,
        });
        const mRes = await sendHtmlEmail({ to: targetEmail, ...logoutMail });
        emailSent = mRes.sent;
      }

      return res.json({ success: true, emailSent });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // SERVER-SIDE FORGOT PASSWORD OTP FLOW (MySQL + In-Memory Fallback)
  // =========================================================================
  interface ServerResetTokenRecord {
    email: string;
    userId: string;
    userName: string;
    userRole: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
    used: boolean;
  }

  const memoryResetTokens = new Map<string, ServerResetTokenRecord>();
  const resetDispatchTimestamps = new Map<string, number[]>();

  function hashResetCode(normEmail: string, code: string): string {
    return crypto
      .createHash("sha256")
      .update(`${normEmail}:${code.trim()}`)
      .digest("hex");
  }

  function hashPasswordPbkdf2(plainPassword: string): string {
    const iterations = 100000;
    const salt = crypto.randomBytes(16);
    const derived = crypto.pbkdf2Sync(plainPassword, salt, iterations, 32, "sha256");
    return `pbkdf2:${iterations}:${salt.toString("hex")}:${derived.toString("hex")}`;
  }

  function checkResetDispatchRateLimit(key: string): { allowed: boolean; retryAfterSeconds?: number } {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const recent = (resetDispatchTimestamps.get(key) || []).filter((ts) => now - ts < windowMs);
    resetDispatchTimestamps.set(key, recent);
    if (recent.length >= 3) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return { allowed: false, retryAfterSeconds };
    }
    return { allowed: true };
  }

  function recordResetDispatchSuccess(key: string): void {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const recent = (resetDispatchTimestamps.get(key) || []).filter((ts) => now - ts < windowMs);
    recent.push(now);
    resetDispatchTimestamps.set(key, recent);
  }

  async function ensurePasswordResetTable() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        email VARCHAR(180) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        user_name VARCHAR(150) NOT NULL,
        user_role VARCHAR(32) NOT NULL,
        code_hash VARCHAR(128) NOT NULL,
        expires_at DATETIME NOT NULL,
        expires_at_ms BIGINT NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        used TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async function saveResetTokenRecord(record: ServerResetTokenRecord): Promise<void> {
    memoryResetTokens.set(record.email, record);
    try {
      await ensurePasswordResetTable();
      const db = getDbPool();
      await db.query(
        `INSERT INTO password_reset_tokens (email, user_id, user_name, user_role, code_hash, expires_at, expires_at_ms, attempts, used)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           user_id = VALUES(user_id),
           user_name = VALUES(user_name),
           user_role = VALUES(user_role),
           code_hash = VALUES(code_hash),
           expires_at = VALUES(expires_at),
           expires_at_ms = VALUES(expires_at_ms),
           attempts = VALUES(attempts),
           used = VALUES(used),
           created_at = CURRENT_TIMESTAMP`,
        [
          record.email,
          record.userId,
          record.userName,
          record.userRole,
          record.codeHash,
          toMysqlDatetime(new Date(record.expiresAt)),
          record.expiresAt,
          record.attempts,
          record.used ? 1 : 0,
        ]
      );
    } catch (dbErr: any) {
      console.warn("[PasswordReset] DB save fallback to memory:", dbErr?.message || dbErr);
    }
  }

  async function getResetTokenRecord(normEmail: string): Promise<ServerResetTokenRecord | null> {
    try {
      await ensurePasswordResetTable();
      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT * FROM password_reset_tokens WHERE email = ? LIMIT 1",
        [normEmail]
      );
      if (rows.length > 0) {
        const r = rows[0];
        const memRecord = memoryResetTokens.get(normEmail);
        const expiresAt = Number(r.expires_at_ms) || memRecord?.expiresAt || 0;
        return {
          email: r.email,
          userId: r.user_id,
          userName: r.user_name,
          userRole: r.user_role,
          codeHash: r.code_hash,
          expiresAt,
          attempts: Number(r.attempts) || 0,
          used: Boolean(r.used),
        };
      }
    } catch (dbErr: any) {
      console.warn("[PasswordReset] DB read fallback to memory:", dbErr?.message || dbErr);
    }
    return memoryResetTokens.get(normEmail) || null;
  }

  async function updateResetTokenState(
    normEmail: string,
    updates: { attempts?: number; used?: boolean }
  ): Promise<void> {
    const existingMem = memoryResetTokens.get(normEmail);
    if (existingMem) {
      memoryResetTokens.set(normEmail, {
        ...existingMem,
        ...(updates.attempts !== undefined ? { attempts: updates.attempts } : {}),
        ...(updates.used !== undefined ? { used: updates.used } : {}),
      });
    }
    try {
      await ensurePasswordResetTable();
      const db = getDbPool();
      const setClauses: string[] = [];
      const values: any[] = [];
      if (updates.attempts !== undefined) {
        setClauses.push("attempts = ?");
        values.push(updates.attempts);
      }
      if (updates.used !== undefined) {
        setClauses.push("used = ?");
        values.push(updates.used ? 1 : 0);
      }
      if (setClauses.length > 0) {
        values.push(normEmail);
        await db.query(
          `UPDATE password_reset_tokens SET ${setClauses.join(", ")} WHERE email = ?`,
          values
        );
      }
    } catch {
      // Memory state already updated
    }
  }

  router.post("/auth/forgot-password-request", async (req, res) => {
    try {
      const { email, timezone, fallbackUser } = req.body || {};
      const cleanEmail = String(email || "").trim();
      const normEmail = cleanEmail.toLowerCase();

      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          emailSent: false,
          error: "Please enter a valid email address.",
        });
      }

      if (!isEmailConfigured()) {
        return res.status(503).json({
          success: false,
          emailSent: false,
          code: "EMAIL_NOT_CONFIGURED",
          provider: "none",
          error:
            "Email delivery service is not configured on the server. Please configure BREVO_API_KEY, EMAIL_WEBHOOK_URL, or SMTP credentials in .env.",
        });
      }

      const rateLimit = checkResetDispatchRateLimit(normEmail);
      if (!rateLimit.allowed) {
        return res.status(429).json({
          success: false,
          emailSent: false,
          error: `Too many password reset requests for this email. Please wait ${rateLimit.retryAfterSeconds} seconds before trying again.`,
        });
      }

      let resolvedUser: {
        id: string;
        name: string;
        email: string;
        role: string;
        status?: string;
      } | null = null;

      try {
        const db = getDbPool();
        const [rows]: any = await db.query(
          `SELECT id, name, email, alternate_email, role, status
           FROM users
           WHERE LOWER(email) = LOWER(?)
              OR LOWER(COALESCE(alternate_email, '')) = LOWER(?)
           LIMIT 1`,
          [cleanEmail, cleanEmail]
        );
        if (rows.length > 0) {
          const u = rows[0];
          const matchedAlt =
            u.alternate_email && String(u.alternate_email).trim().toLowerCase() === normEmail;
          resolvedUser = {
            id: u.id,
            name: u.name || "Portal User",
            email: matchedAlt ? String(u.alternate_email).trim() : String(u.email).trim(),
            role: u.role || "student",
            status: u.status,
          };
        }
      } catch (dbErr: any) {
        console.warn("[PasswordReset] DB user lookup fallback:", dbErr?.message || dbErr);
      }

      // Fallback to client-provided user record when MySQL is unavailable or user is seeded locally
      if (!resolvedUser && fallbackUser && fallbackUser.id) {
        const fbPrimary = String(fallbackUser.email || "").trim().toLowerCase();
        const fbAlt = String(fallbackUser.alternateEmail || "").trim().toLowerCase();
        if (fbPrimary === normEmail || fbAlt === normEmail) {
          resolvedUser = {
            id: String(fallbackUser.id),
            name: String(fallbackUser.name || "Portal User"),
            email: fbAlt === normEmail ? String(fallbackUser.alternateEmail).trim() : String(fallbackUser.email).trim(),
            role: String(fallbackUser.role || "student"),
            status: fallbackUser.status || "active",
          };
        }
      }

      if (!resolvedUser) {
        return res.status(404).json({
          success: false,
          emailSent: false,
          notFound: true,
          error:
            "No registered account was found with this email address. Please check for typos or sign up first.",
        });
      }

      if (resolvedUser.status === "inactive") {
        return res.status(403).json({
          success: false,
          emailSent: false,
          error: "Your account is currently deactivated. Please contact the administrator.",
        });
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const telemetry = await getRequestTelemetry(req, timezone);
      const emailPayload = buildForgotPasswordEmail({
        userName: resolvedUser.name,
        userEmail: resolvedUser.email,
        userRole: resolvedUser.role,
        code: otpCode,
        expiresInMinutes: 15,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });

      const mailResult = await sendHtmlEmail({
        to: resolvedUser.email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!mailResult.sent) {
        return res.status(502).json({
          success: false,
          emailSent: false,
          provider: mailResult.provider,
          error:
            mailResult.error ||
            "Failed to send the 6-digit verification email. Please verify email server settings.",
        });
      }

      // Only persist token & count rate limit AFTER email is confirmed sent
      const expiresAt = Date.now() + 15 * 60 * 1000;
      await saveResetTokenRecord({
        email: normEmail,
        userId: resolvedUser.id,
        userName: resolvedUser.name,
        userRole: resolvedUser.role,
        codeHash: hashResetCode(normEmail, otpCode),
        expiresAt,
        attempts: 0,
        used: false,
      });
      recordResetDispatchSuccess(normEmail);

      return res.json({
        success: true,
        emailSent: true,
        provider: mailResult.provider,
        deliveredTo: resolvedUser.email,
        expiresAt,
      });
    } catch (err: any) {
      console.error("[PasswordReset] Request error:", err?.message || err);
      return res.status(500).json({
        success: false,
        emailSent: false,
        error: err?.message || "Server error processing password reset request.",
      });
    }
  });

  router.post("/auth/forgot-password-verify", async (req, res) => {
    try {
      const { email, code } = req.body || {};
      const normEmail = String(email || "").trim().toLowerCase();
      const cleanCode = String(code || "").trim();

      if (!normEmail || !/^\d{6}$/.test(cleanCode)) {
        return res.status(400).json({
          valid: false,
          error: "Please enter a valid 6-digit verification code.",
        });
      }

      const record = await getResetTokenRecord(normEmail);
      if (!record) {
        return res.status(404).json({
          valid: false,
          error: "No active password recovery request found for this email. Please request a new code.",
        });
      }

      if (record.used) {
        return res.status(400).json({
          valid: false,
          error: "This verification code has already been used or invalidated. Please request a new one.",
        });
      }

      if (Date.now() > record.expiresAt) {
        return res.status(400).json({
          valid: false,
          error: "Verification code has expired. Codes are valid for 15 minutes only.",
        });
      }

      if (record.attempts >= 3) {
        await updateResetTokenState(normEmail, { used: true });
        return res.status(429).json({
          valid: false,
          error: "Too many incorrect attempts. Please request a new verification code.",
        });
      }

      if (record.codeHash !== hashResetCode(normEmail, cleanCode)) {
        const nextAttempts = record.attempts + 1;
        const exhausted = nextAttempts >= 3;
        await updateResetTokenState(normEmail, {
          attempts: nextAttempts,
          ...(exhausted ? { used: true } : {}),
        });
        const remaining = Math.max(0, 3 - nextAttempts);
        return res.status(400).json({
          valid: false,
          error: exhausted
            ? "Too many incorrect attempts. This code has been invalidated; please request a new one."
            : `Invalid verification code. (${remaining} attempt${remaining === 1 ? "" : "s"} remaining)`,
        });
      }

      return res.json({ valid: true, userId: record.userId });
    } catch (err: any) {
      return res.status(500).json({ valid: false, error: err?.message || "Failed to verify code." });
    }
  });

  router.post("/auth/forgot-password-confirm", async (req, res) => {
    try {
      const { email, code, newPassword, passwordHash, timezone } = req.body || {};
      const normEmail = String(email || "").trim().toLowerCase();
      const cleanCode = String(code || "").trim();
      const cleanPass = String(newPassword || "").trim();

      if (!normEmail || !/^\d{6}$/.test(cleanCode)) {
        return res.status(400).json({
          success: false,
          error: "Valid email and 6-digit verification code are required.",
        });
      }

      if (cleanPass.length < 6 && !passwordHash) {
        return res.status(400).json({
          success: false,
          error: "New password must be at least 6 characters.",
        });
      }

      const record = await getResetTokenRecord(normEmail);
      if (!record) {
        return res.status(404).json({
          success: false,
          error: "No active password recovery request found for this email.",
        });
      }

      if (record.used) {
        return res.status(400).json({
          success: false,
          error: "This verification code has already been used. Please request a new one.",
        });
      }

      if (Date.now() > record.expiresAt) {
        return res.status(400).json({
          success: false,
          error: "Verification code has expired. Please request a new one.",
        });
      }

      if (record.attempts >= 3) {
        await updateResetTokenState(normEmail, { used: true });
        return res.status(429).json({
          success: false,
          error: "Too many incorrect attempts. This verification code has been invalidated.",
        });
      }

      if (record.codeHash !== hashResetCode(normEmail, cleanCode)) {
        const nextAttempts = record.attempts + 1;
        await updateResetTokenState(normEmail, {
          attempts: nextAttempts,
          ...(nextAttempts >= 3 ? { used: true } : {}),
        });
        const remaining = Math.max(0, 3 - nextAttempts);
        return res.status(400).json({
          success: false,
          error: `Invalid verification code. (${remaining} attempt${remaining === 1 ? "" : "s"} remaining)`,
        });
      }

      // Atomically mark token as consumed before updating password
      await updateResetTokenState(normEmail, { used: true });

      const finalHash =
        cleanPass.length >= 6 ? hashPasswordPbkdf2(cleanPass) : String(passwordHash);

      try {
        const db = getDbPool();
        await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [
          finalHash,
          record.userId,
        ]);
      } catch (dbErr: any) {
        console.warn("[PasswordReset] DB password update notice:", dbErr?.message || dbErr);
      }

      // Send confirmation email (best-effort)
      getRequestTelemetry(req, timezone)
        .then((telemetry) => {
          const mail = buildPasswordChangedEmail({
            userName: record.userName,
            userEmail: normEmail,
            userRole: record.userRole,
            telemetry,
          });
          return sendHtmlEmail({ to: normEmail, ...mail });
        })
        .catch(() => {});

      return res.json({
        success: true,
        userId: record.userId,
        userName: record.userName,
        userRole: record.userRole,
        passwordHash: finalHash,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to update password.",
      });
    }
  });

  router.post("/auth/forgot-password-email", async (req, res) => {
    try {
      const { email, name, role, code, timezone } = req.body || {};
      const cleanEmail = String(email || "").trim();
      if (!cleanEmail || !code) {
        return res.status(400).json({
          success: false,
          emailSent: false,
          error: "email and code are required.",
        });
      }

      if (!isEmailConfigured()) {
        return res.status(503).json({
          success: false,
          emailSent: false,
          provider: "none",
          error:
            "No email provider configured (set BREVO_API_KEY, EMAIL_WEBHOOK_URL, or SMTP_*).",
        });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const emailPayload = buildForgotPasswordEmail({
        userName: name || "Portal User",
        userEmail: cleanEmail,
        userRole: role || "student",
        code: String(code),
        expiresInMinutes: 15,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });

      const mailResult = await sendHtmlEmail({
        to: cleanEmail,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!mailResult.sent) {
        return res.status(502).json({
          success: false,
          emailSent: false,
          provider: mailResult.provider,
          error: mailResult.error || "Failed to send verification email.",
        });
      }

      return res.json({
        success: true,
        emailSent: true,
        provider: mailResult.provider,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        emailSent: false,
        error: err?.message,
      });
    }
  });

  router.post("/auth/account-created-email", async (req, res) => {
    try {
      const { email, name, role, identifier, departmentName, timezone } = req.body || {};
      if (!email) {
        return res.status(400).json({ success: false, error: "email is required." });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const emailPayload = buildAccountCreatedEmail({
        userName: name || "Portal User",
        userEmail: email,
        userRole: role || "student",
        identifier,
        departmentName,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });

      const mailResult = await sendHtmlEmail({
        to: email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      return res.json({
        success: true,
        emailSent: mailResult.sent,
        provider: mailResult.provider,
        error: mailResult.error,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/auth/account-deleted-email", async (req, res) => {
    try {
      const { email, name, role, deletedBy, timezone } = req.body || {};
      if (!email) {
        return res.status(400).json({ success: false, error: "email is required." });
      }

      let formattedTime = new Date().toISOString();
      try {
        formattedTime = new Date().toLocaleString("en-IN", {
          timeZone: timezone || "Asia/Kolkata",
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        });
      } catch {
        formattedTime = new Date().toUTCString();
      }

      const emailPayload = buildAccountDeletedEmail({
        userName: name || "Portal User",
        userEmail: email,
        userRole: role || "student",
        deletedBy,
        deletedAtFormatted: formattedTime,
      });

      const mailResult = await sendHtmlEmail({
        to: email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      return res.json({
        success: true,
        emailSent: mailResult.sent,
        provider: mailResult.provider,
        error: mailResult.error,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.get("/email-status", (_req, res) => {
    return res.json({
      configured: isEmailConfigured(),
      provider: getEmailProviderName(),
    });
  });

  // =========================================================================
  // STUDENT ACCOUNT DELETION APPROVAL & DELETED ACCOUNTS LEDGER
  // =========================================================================
  async function ensureAccountDeletionTables() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS account_deletion_requests (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NULL,
        user_name VARCHAR(150) NOT NULL,
        user_email VARCHAR(180) NOT NULL,
        user_role ENUM('student', 'faculty', 'admin') NOT NULL DEFAULT 'student',
        student_id_number VARCHAR(64) NULL,
        reason TEXT NULL,
        status ENUM('pending', 'approved', 'rejected', 'completed') NOT NULL DEFAULT 'pending',
        requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_by VARCHAR(64) NULL,
        reviewed_by_name VARCHAR(150) NULL,
        reviewed_at DATETIME NULL,
        completed_at DATETIME NULL,
        CONSTRAINT fk_adr_user
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS deleted_accounts (
        id VARCHAR(64) PRIMARY KEY,
        original_user_id VARCHAR(64) NOT NULL,
        user_name VARCHAR(150) NOT NULL,
        user_email VARCHAR(180) NOT NULL,
        user_role ENUM('student', 'faculty', 'admin') NOT NULL,
        student_id_number VARCHAR(64) NULL,
        department_name VARCHAR(150) NULL,
        deletion_status ENUM('deleted') NOT NULL DEFAULT 'deleted',
        approved_by VARCHAR(150) NULL,
        deleted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  router.get("/account-deletion-requests", async (req, res) => {
    try {
      await ensureAccountDeletionTables();
      const db = getDbPool();
      const userId = req.query.userId ? String(req.query.userId) : null;
      const userEmail = req.query.userEmail ? String(req.query.userEmail) : null;

      let rows: any[];
      if (userId || userEmail) {
        const [r]: any = await db.query(
          `SELECT * FROM account_deletion_requests
           WHERE (? IS NOT NULL AND user_id = ?) OR (? IS NOT NULL AND LOWER(user_email) = LOWER(?))
           ORDER BY requested_at DESC`,
          [userId, userId, userEmail, userEmail]
        );
        rows = r;
      } else {
        const [r]: any = await db.query(
          "SELECT * FROM account_deletion_requests ORDER BY requested_at DESC LIMIT 200"
        );
        rows = r;
      }

      return res.json({
        success: true,
        requests: rows.map((r: any) => ({
          id: r.id,
          userId: r.user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          userRole: r.user_role,
          studentIdNumber: r.student_id_number,
          reason: r.reason || "",
          status: r.status,
          requestedAt: toIsoString(r.requested_at),
          reviewedBy: r.reviewed_by,
          reviewedByName: r.reviewed_by_name,
          reviewedAt: r.reviewed_at ? toIsoString(r.reviewed_at) : undefined,
          completedAt: r.completed_at ? toIsoString(r.completed_at) : undefined,
        })),
      });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/account-deletion-requests", async (req, res) => {
    try {
      await ensureAccountDeletionTables();
      const { userId, userName, userEmail, userRole, studentIdNumber, reason } = req.body || {};
      if (!userEmail || !userName) {
        return res.status(400).json({ success: false, error: "userName and userEmail are required." });
      }
      if (userRole === "admin") {
        return res.status(403).json({ success: false, error: "Administrator accounts cannot be deleted." });
      }

      const db = getDbPool();
      // Check if an active pending or approved request already exists
      const [existing]: any = await db.query(
        `SELECT * FROM account_deletion_requests
         WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND status IN ('pending', 'approved')
         ORDER BY requested_at DESC LIMIT 1`,
        [userId || "", userEmail]
      );
      if (existing.length > 0) {
        return res.json({
          success: true,
          alreadyExists: true,
          request: {
            id: existing[0].id,
            status: existing[0].status,
            requestedAt: toIsoString(existing[0].requested_at),
          },
        });
      }

      let resolvedUserId: string | null = null;
      if (userId) {
        const [uRows]: any = await db.query("SELECT id FROM users WHERE id = ? LIMIT 1", [userId]);
        if (uRows.length > 0) resolvedUserId = userId;
      }

      const id = `delreq-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const now = toMysqlDatetime(new Date());
      await db.query(
        `INSERT INTO account_deletion_requests (
          id, user_id, user_name, user_email, user_role, student_id_number, reason, status, requested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          id,
          resolvedUserId,
          userName,
          userEmail,
          userRole || "student",
          studentIdNumber || null,
          reason || "Student requested personal account deletion",
          now,
        ]
      );

      // Notify all Admin users in notifications table + email them
      const [admins]: any = await db.query(
        "SELECT id, name, email FROM users WHERE role = 'admin' AND status = 'active'"
      );

      const roleText = userRole === "faculty" ? "Faculty Member" : "Student";
      for (const admin of admins) {
        const notifId = `notif-delreq-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        await db.query(
          `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
           VALUES (?, ?, 'admin', ?, ?, 'system', 0, 'users', ?)`,
          [
            notifId,
            admin.id,
            `Account Deletion Request (${roleText}): ${userName}`,
            `${roleText} ${userName} (${userEmail}) requested to delete their account. Review and approve/reject in User Directory.`,
            now,
          ]
        );

        if (admin.email && !admin.email.endsWith("@campus.edu")) {
          const adminMail = buildDeletionRequestAdminEmail({
            adminName: admin.name,
            requesterName: userName,
            requesterEmail: userEmail,
            requesterRole: userRole || "student",
            identifier: studentIdNumber,
            reason,
          });
          sendHtmlEmail({
            to: admin.email,
            subject: adminMail.subject,
            text: adminMail.text,
            html: adminMail.html,
          }).catch(() => {});
        }
      }

      return res.json({
        success: true,
        request: {
          id,
          userId: resolvedUserId,
          userName,
          userEmail,
          userRole: userRole || "student",
          studentIdNumber,
          reason: reason || "",
          status: "pending",
          requestedAt: new Date().toISOString(),
        },
      });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.patch("/account-deletion-requests/:id/review", async (req, res) => {
    try {
      await ensureAccountDeletionTables();
      const { decision, reviewedBy, reviewedByName } = req.body || {};
      if (decision !== "approved" && decision !== "rejected") {
        return res.status(400).json({ success: false, error: "decision must be 'approved' or 'rejected'." });
      }

      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT * FROM account_deletion_requests WHERE id = ? LIMIT 1",
        [req.params.id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ success: false, error: "Deletion request not found." });
      }

      const reqRow = rows[0];
      const now = toMysqlDatetime(new Date());

      await db.query(
        `UPDATE account_deletion_requests
         SET status = ?, reviewed_by = ?, reviewed_by_name = ?, reviewed_at = ?
         WHERE id = ?`,
        [decision, reviewedBy || null, reviewedByName || "Administrator", now, req.params.id]
      );

      // Notify student or faculty in-app
      if (reqRow.user_id) {
        const notifId = `notif-deldec-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        await db.query(
          `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
           VALUES (?, ?, ?, ?, ?, 'system', 0, 'settings', ?)`,
          [
            notifId,
            reqRow.user_id,
            reqRow.user_role === "faculty" ? "faculty" : "student",
            decision === "approved"
              ? "Account Deletion Approved"
              : "Account Deletion Declined",
            decision === "approved"
              ? `Administrator (${reviewedByName || "Admin"}) approved your deletion request. Go to Settings to confirm deletion.`
              : `Administrator (${reviewedByName || "Admin"}) declined your account deletion request.`,
            now,
          ]
        );
      }

      // Send HTML email to faculty (Faculty Permission Update) or student (Deletion Review)
      if (reqRow.user_email) {
        if (reqRow.user_role === "faculty") {
          const telemetry = await getRequestTelemetry(req);
          const mail = buildFacultyPermissionEmail({
            facultyName: reqRow.user_name,
            facultyEmail: reqRow.user_email,
            permissionName: "Account Deletion Permission",
            decision: decision === "approved" ? "approved" : "revoked",
            details:
              decision === "approved"
                ? "Administrator approved your self-account deletion permission. Open Settings -> Data Privacy to finalize."
                : "Administrator declined your account deletion permission request. Your faculty account remains active.",
            reviewedByName: reviewedByName || "Administrator",
            effectiveAt: `${telemetry.timestamp} (${telemetry.timezone})`,
          });
          await sendHtmlEmail({
            to: reqRow.user_email,
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
          });
        } else {
          const mail = buildDeletionDecisionStudentEmail({
            studentName: reqRow.user_name,
            studentEmail: reqRow.user_email,
            decision,
            reviewedByName: reviewedByName || "Administrator",
          });
          await sendHtmlEmail({
            to: reqRow.user_email,
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
          });
        }
      }

      return res.json({ success: true, status: decision });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.get("/deleted-accounts", async (_req, res) => {
    try {
      await ensureAccountDeletionTables();
      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT * FROM deleted_accounts ORDER BY deleted_at DESC LIMIT 200"
      );
      return res.json({
        success: true,
        deletedAccounts: rows.map((r: any) => ({
          id: r.id,
          originalUserId: r.original_user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          userRole: r.user_role,
          studentIdNumber: r.student_id_number,
          departmentName: r.department_name,
          deletionStatus: r.deletion_status,
          approvedBy: r.approved_by,
          deletedAt: toIsoString(r.deleted_at),
        })),
      });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/users/:id/complete-deletion", async (req, res) => {
    try {
      await ensureAccountDeletionTables();
      await ensureLoginSessionsTable();
      const userId = req.params.id;
      const { userName, userEmail, userRole, studentIdNumber, departmentName, deletedBy, timezone } =
        req.body || {};

      const db = getDbPool();
      const [uRows]: any = await db.query(
        `SELECT u.*, d.name AS dept_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.id
         WHERE u.id = ? LIMIT 1`,
        [userId]
      );
      const dbUser = uRows[0];
      const effectiveRole = dbUser?.role || userRole || "student";
      const effectiveEmail = dbUser?.email || userEmail || "";
      const effectiveName = dbUser?.name || userName || "User";
      const effectiveStudentId = dbUser?.student_id_number || studentIdNumber || null;
      const effectiveDept = dbUser?.dept_name || departmentName || null;

      let approvedByName = deletedBy || "Administrator";

      // Administrators can never delete their own or other admin accounts
      if (effectiveRole === "admin") {
        return res.status(403).json({
          success: false,
          error: "Administrator accounts cannot be deleted.",
        });
      }

      // Enforce Admin approval for both Students and Faculty when self-deleting
      if ((effectiveRole === "student" || effectiveRole === "faculty") && (!deletedBy || deletedBy === effectiveName)) {
        const [reqRows]: any = await db.query(
          `SELECT * FROM account_deletion_requests
           WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND status = 'approved'
           ORDER BY reviewed_at DESC LIMIT 1`,
          [userId, effectiveEmail]
        );
        if (reqRows.length === 0) {
          return res.status(403).json({
            success: false,
            error: "Administrator approval is required before deleting your account.",
          });
        }
        approvedByName = reqRows[0].reviewed_by_name || "Administrator";
      }

      const now = toMysqlDatetime(new Date());

      // 1. Mark deletion request completed
      await db.query(
        `UPDATE account_deletion_requests
         SET status = 'completed', completed_at = ?
         WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND status IN ('approved', 'pending')`,
        [now, userId, effectiveEmail]
      );

      // 2. Record permanently in deleted_accounts ledger
      await db.query(
        `INSERT INTO deleted_accounts (
          id, original_user_id, user_name, user_email, user_role,
          student_id_number, department_name, deletion_status, approved_by, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'deleted', ?, ?)`,
        [
          `del-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          userId,
          effectiveName,
          effectiveEmail,
          effectiveRole,
          effectiveStudentId,
          effectiveDept,
          approvedByName,
          now,
        ]
      );

      // 3. Close any active login sessions for this user
      await db.query(
        `UPDATE user_login_sessions
         SET logout_at = ?, session_status = 'logged_out'
         WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND session_status = 'active'`,
        [now, userId, effectiveEmail]
      );

      // 4. Reassign or remove RESTRICT foreign keys (e.g. when Admin deletes a Faculty member)
      const [otherAdminRows]: any = await db.query(
        "SELECT id FROM users WHERE role = 'admin' AND id != ? LIMIT 1",
        [userId]
      );
      const fallbackOwnerId = otherAdminRows[0]?.id || null;

      if (fallbackOwnerId) {
        await db.query("UPDATE grades SET faculty_id = ? WHERE faculty_id = ?", [fallbackOwnerId, userId]);
        await db.query("UPDATE assignments SET faculty_id = ? WHERE faculty_id = ?", [fallbackOwnerId, userId]);
      } else {
        await db.query("DELETE FROM grades WHERE faculty_id = ?", [userId]);
        await db.query("DELETE FROM assignments WHERE faculty_id = ?", [userId]);
      }

      // 5. Delete user from users table (cascades enrollments, notifications, submissions)
      await db.query("DELETE FROM users WHERE id = ?", [userId]);

      // 5. Send Account Deleted confirmation HTML email
      if (effectiveEmail) {
        let formattedTime = new Date().toISOString();
        try {
          formattedTime = new Date().toLocaleString("en-IN", {
            timeZone: timezone || "Asia/Kolkata",
            year: "numeric",
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
          });
        } catch {
          formattedTime = new Date().toUTCString();
        }
        const mail = buildAccountDeletedEmail({
          userName: effectiveName,
          userEmail: effectiveEmail,
          userRole: effectiveRole,
          deletedBy: approvedByName,
          deletedAtFormatted: formattedTime,
        });
        await sendHtmlEmail({
          to: effectiveEmail,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
        });
      }

      return res.json({ success: true });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // Verify credentials directly against MySQL/TiDB users.password_hash (PBKDF2 or SHA-256)
  router.post("/auth/verify-credentials", async (req, res) => {
    try {
      const { identifier, password } = req.body || {};
      if (!identifier || !password) {
        return res.status(400).json({ valid: false, error: "Identifier and password are required." });
      }

      const db = getDbPool();
      const term = String(identifier).trim();
      const [rows]: any = await db.query(
        `SELECT u.*, d.name AS dept_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.id
         WHERE LOWER(u.email) = LOWER(?)
            OR LOWER(COALESCE(u.alternate_email, '')) = LOWER(?)
            OR LOWER(COALESCE(u.student_id_number, '')) = LOWER(?)
         LIMIT 1`,
        [term, term, term]
      );

      if (rows.length === 0) {
        return res.json({ valid: false, notFound: true });
      }

      const u = rows[0];
      const storedHash = String(u.password_hash || "");
      const cleanPass = String(password).trim();
      let valid = false;

      if (storedHash.startsWith("pbkdf2:")) {
        const parts = storedHash.split(":");
        if (parts.length === 4) {
          const iterations = parseInt(parts[1], 10);
          const saltBuf = Buffer.from(parts[2], "hex");
          const expectedHex = parts[3];
          const derived = crypto.pbkdf2Sync(cleanPass, saltBuf, iterations, 32, "sha256").toString("hex");
          valid = derived === expectedHex;
        }
      } else if (/^[a-f0-9]{64}$/i.test(storedHash)) {
        const sha256Hex = crypto.createHash("sha256").update(cleanPass).digest("hex");
        valid = sha256Hex.toLowerCase() === storedHash.toLowerCase();
      } else if (storedHash) {
        valid = cleanPass === storedHash;
      }

      if (!valid) {
        // Dispatch asynchronous security alert on failed password attempt
        getRequestTelemetry(req)
          .then((telemetry) => {
            const alertMail = buildSecurityAlertEmail({
              userName: u.name,
              userEmail: u.email,
              userRole: u.role || "student",
              alertTitle: "Failed Sign-In Attempt Detected",
              alertDescription:
                "Someone entered an incorrect password while attempting to access your portal account.",
              severity: "high",
              telemetry,
            });
            return sendHtmlEmail({ to: u.email, ...alertMail });
          })
          .catch(() => {});
        return res.json({ valid: false });
      }

      return res.json({
        valid: true,
        user: {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          avatarUrl: u.avatar_url || "",
          coverUrl: u.cover_url || undefined,
          status: u.status,
          phone: u.phone || undefined,
          address: u.address || undefined,
          bio: u.bio || undefined,
          departmentId: u.department_id,
          departmentName: u.dept_name || undefined,
          studentIdNumber: u.student_id_number || undefined,
          employeeIdNumber: u.role !== 'student' ? (u.student_id_number || undefined) : undefined,
          semester: u.semester ?? undefined,
          program: u.program || undefined,
          designation: u.designation || undefined,
          qualification: u.qualification || undefined,
          joinedDate: toIsoString(u.joined_date),
          createdAt: toIsoString(u.created_at),
        },
      });
    } catch (err: any) {
      console.error("[MySQL DB Route] Error:", err?.message || err);
      return res.status(500).json({ valid: false, error: err?.message });
    }
  });

  return router;
}
