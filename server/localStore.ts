import fs from "fs";
import path from "path";
import crypto from "crypto";
import { SECURE_STORAGE_DIR } from "./fileSecurity";

export interface LocalLoginSession {
  id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  user_role: "student" | "faculty" | "admin";
  ip_address: string;
  location: string | null;
  timezone: string | null;
  user_agent: string | null;
  login_at: string;
  logout_at: string | null;
  session_status: "active" | "logged_out";
}

export interface LocalDeletionRequest {
  id: string;
  userId?: string | null;
  userName: string;
  userEmail: string;
  userRole: string;
  studentIdNumber?: string | null;
  reason?: string;
  status: "pending" | "approved" | "rejected" | "completed";
  requestedAt: string;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string;
  completedAt?: string;
}

export interface LocalDeletedAccount {
  id: string;
  originalUserId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  studentIdNumber?: string | null;
  departmentName?: string | null;
  deletionStatus: "deleted";
  approvedBy?: string | null;
  deletedAt: string;
}

export interface LocalVisitorLog {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  user_role: string;
  ip_address: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_meters: number | null;
  geolocation: string;
  google_maps_url: string | null;
  location_source: string;
  page_url: string | null;
  timezone: string | null;
  user_agent: string;
  browser_name: string;
  visited_at_ist: string;
  updated_at_ist: string;
  visited_at: string;
  last_seen_at: string;
  duration_seconds: number;
}

export interface LocalFacultyInviteCode {
  id: string;
  code: string;
  status: "active" | "used" | "revoked";
  createdByAdminId?: string | null;
  createdByAdminName?: string | null;
  usedByUserId?: string | null;
  usedByName?: string | null;
  usedByEmail?: string | null;
  createdAt: string;
  usedAt?: string | null;
}

export interface LocalFacultyInviteRateLimit {
  adminId: string;
  usageDate: string;
  generateCount: number;
  revokeCount: number;
  lockedUntil: string | null;
}

export interface LocalTrustedDevice {
  id: string;
  userId: string;
  deviceToken: string;
  ipAddress: string;
  verifiedAt: string;
  expiresAt: string;
}

export interface LocalDbData {
  departments: any[];
  users: any[];
  courses: any[];
  assignments: any[];
  submissions: any[];
  portalFeedback: any[];
  notifications: any[];
  auditLogs: any[];
  emailTemplates: any[];
  loginSessions: LocalLoginSession[];
  trustedDevices: LocalTrustedDevice[];
  accountDeletionRequests: LocalDeletionRequest[];
  deletedAccounts: LocalDeletedAccount[];
  visitorLogs: LocalVisitorLog[];
  facultyInviteCodes: LocalFacultyInviteCode[];
  facultyInviteLimits: Record<string, LocalFacultyInviteRateLimit>;
}

const STORE_FILE_PATH = path.join(path.dirname(SECURE_STORAGE_DIR), "local_db_store.json");

const DEFAULT_PASSWORD_HASH = crypto.createHash("sha256").update("password123").digest("hex");

function getInitialSeedData(): LocalDbData {
  return {
    departments: [
      {
        id: "dept-1",
        name: "Computer Science Department",
        code: "CS",
        head: "Prof. Shovan Roy",
        headOfDepartment: "Prof. Shovan Roy",
        status: "active",
        description: "Department of Computer Science, Midnapore College (Autonomous)",
        coursesCount: 3,
      },
      {
        id: "dept-5",
        name: "BCA Department",
        code: "BCA",
        head: "Dr. Koushik Kundu",
        headOfDepartment: "Dr. Koushik Kundu",
        status: "active",
        description: "Bachelor of Computer Applications Department",
        coursesCount: 1,
      },
      {
        id: "dept-2",
        name: "Information Technology",
        code: "IT",
        head: "Dr. Vikram Seth",
        headOfDepartment: "Dr. Vikram Seth",
        status: "active",
        description: "Enterprise Systems, Information Assurance and Cloud Infrastructure",
        coursesCount: 14,
      },
    ],
    users: [
      {
        id: "user-fac-1",
        name: "Shovan Roy",
        email: "shovan.roy@midnaporecollege.ac.in",
        alternateEmail: "sho.cmsa.08@gmail.com",
        role: "faculty",
        avatarUrl: "",
        status: "active",
        phone: "+91 94340 12345",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "Assistant Professor & HOD",
        qualification: "MTech",
        dateOfJoining: "2015-07-15",
        researchInterests: "Distributed Systems, Cloud Computing, Wireless Sensor Networks & Data Mining",
        phdMphilTitle: "Pursuing / High Performance Scalable Distributed Computing Architectures",
        employeeIdNumber: "FAC-MC-CS01",
        studentIdNumber: "FAC-MC-CS01",
        program: "Computer Science Department Chair",
        joinedDate: "2015-07-15T00:00:00.000Z",
        createdAt: "2015-07-15T00:00:00.000Z",
        address: "Dept. of Computer Science, Midnapore College (Autonomous), Midnapore, West Bengal - 721101",
        bio: "Assistant Professor & HOD in the Department of Computer Science at Midnapore College (Autonomous). Areas of academic inquiry and research include Distributed Computing, Cloud Infrastructures, and Data Mining.",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
      {
        id: "user-fac-2",
        name: "Piyali Sanyal",
        email: "piyali.sanyal@midnaporecollege.ac.in",
        role: "faculty",
        avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
        status: "active",
        phone: "+91 94340 12346",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "S.A.C.T",
        qualification: "M.Sc",
        employeeIdNumber: "FAC-MC-CS02",
        studentIdNumber: "FAC-MC-CS02",
        program: "Computer Science Department",
        joinedDate: "2018-07-01T00:00:00.000Z",
        createdAt: "2018-07-01T00:00:00.000Z",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
      {
        id: "user-fac-3",
        name: "Santi Pada Dua",
        email: "santi.pada.dua@midnaporecollege.ac.in",
        role: "faculty",
        avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
        status: "active",
        phone: "+91 94340 12347",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "S.A.C.T",
        qualification: "M.Sc",
        employeeIdNumber: "FAC-MC-CS03",
        studentIdNumber: "FAC-MC-CS03",
        program: "Computer Science Department",
        joinedDate: "2018-07-01T00:00:00.000Z",
        createdAt: "2018-07-01T00:00:00.000Z",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
      {
        id: "user-fac-4",
        name: "Koushik Kundu",
        email: "koushik.kundu@midnaporecollege.ac.in",
        role: "faculty",
        avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
        status: "active",
        phone: "+91 94340 12348",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "S.A.C.T",
        qualification: "MCA",
        employeeIdNumber: "FAC-MC-CS04",
        studentIdNumber: "FAC-MC-CS04",
        program: "Computer Science Department",
        joinedDate: "2019-07-01T00:00:00.000Z",
        createdAt: "2019-07-01T00:00:00.000Z",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
      {
        id: "user-fac-5",
        name: "Saraswati Dutta",
        email: "saraswati.dutta@midnaporecollege.ac.in",
        alternateEmail: "saraswatimannadutta@gmail.com",
        role: "faculty",
        avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80",
        status: "active",
        phone: "+91 94340 12349",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "S.A.C.T",
        qualification: "MCA, M.Tech",
        dateOfJoining: "2009-03-11",
        employeeIdNumber: "FAC-MC-CS05",
        studentIdNumber: "FAC-MC-CS05",
        program: "Computer Science Department",
        joinedDate: "2009-03-11T00:00:00.000Z",
        createdAt: "2009-03-11T00:00:00.000Z",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
      {
        id: "user-fac-6",
        name: "Dr. Sharmistha Jana",
        email: "sharmistha792010@gmail.com",
        alternateEmail: "demomail@gmail.com",
        role: "faculty",
        avatarUrl: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80",
        status: "active",
        phone: "+91 94340 12350",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "S.A.C.T",
        qualification: "M.Sc In Mathematics, MCA, PhD",
        dateOfJoining: "2008-12-01",
        employeeIdNumber: "FAC-MC-CS06",
        studentIdNumber: "FAC-MC-CS06",
        program: "Computer Science Department",
        joinedDate: "2008-12-01T00:00:00.000Z",
        createdAt: "2008-12-01T00:00:00.000Z",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
      {
        id: "user-fac-7",
        name: "Dr. Aliv Kumar Mondal",
        email: "aliv.kumar.mondal@midnaporecollege.ac.in",
        alternateEmail: "aliv.cosh@gmail.com",
        role: "faculty",
        avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
        status: "active",
        phone: "+91 94340 12351",
        departmentId: "dept-1",
        departmentName: "Computer Science",
        designation: "S.A.C.T – II",
        qualification: "M.Sc, M.Phil, Ph.D.",
        dateOfJoining: "2008-08-02",
        researchInterests: "IoT, Digital Image Processing",
        phdMphilTitle: "Socio Economic Impact on IoT",
        employeeIdNumber: "FAC-MC-CS07",
        studentIdNumber: "FAC-MC-CS07",
        program: "Computer Science Department",
        joinedDate: "2008-08-02T00:00:00.000Z",
        createdAt: "2008-08-02T00:00:00.000Z",
        enrolledCourseIds: [],
        passwordHash: DEFAULT_PASSWORD_HASH,
      },
    ],
    courses: [
      {
        id: "course-dbms",
        courseCode: "CS-301",
        code: "CS-301",
        courseName: "Database Management Systems",
        title: "Database Management Systems",
        departmentId: "dept-1",
        departmentCode: "CS",
        departmentName: "Computer Science Department",
        facultyId: "user-fac-1",
        facultyIds: ["user-fac-1"],
        facultyName: "Shovan Roy",
        facultyNames: ["Shovan Roy"],
        enrolledStudentIds: [],
        semester: 3,
        credits: 4,
        description: "Database Management Systems, Relational Algebra, SQL, Normalization, and ACID Transactions.",
        status: "active",
        documents: [],
      },
      {
        id: "course-python",
        courseCode: "CS-302",
        code: "CS-302",
        courseName: "Python Programming",
        title: "Python Programming",
        departmentId: "dept-1",
        departmentCode: "CS",
        departmentName: "Computer Science Department",
        facultyId: "user-fac-2",
        facultyIds: ["user-fac-2"],
        facultyName: "Piyali Sanyal",
        facultyNames: ["Piyali Sanyal"],
        enrolledStudentIds: [],
        semester: 3,
        credits: 4,
        description: "Python Programming, Data Structures, OOPs, File Handling, and Scripting.",
        status: "active",
        documents: [],
      },
      {
        id: "course-micro",
        courseCode: "CS-401",
        code: "CS-401",
        courseName: "Microprocessor Microcontroller",
        title: "Microprocessor Microcontroller",
        departmentId: "dept-1",
        departmentCode: "CS",
        departmentName: "Computer Science Department",
        facultyId: "user-fac-3",
        facultyIds: ["user-fac-3"],
        facultyName: "Santi Pada Dua",
        facultyNames: ["Santi Pada Dua"],
        enrolledStudentIds: [],
        semester: 4,
        credits: 4,
        description: "8085/8086 Microprocessors, Assembly Language Programming, Interfacing, and 8051 Microcontrollers.",
        status: "active",
        documents: [],
      },
      {
        id: "course-numerical",
        courseCode: "BCA-301",
        code: "BCA-301",
        courseName: "Numerical Methods",
        title: "Numerical Methods",
        departmentId: "dept-5",
        departmentCode: "BCA",
        departmentName: "BCA Department",
        facultyId: "user-fac-4",
        facultyIds: ["user-fac-4"],
        facultyName: "Koushik Kundu",
        facultyNames: ["Koushik Kundu"],
        enrolledStudentIds: [],
        semester: 3,
        credits: 3,
        description: "Numerical Methods & Algorithms, Interpolation, Matrix Inversion, Root Finding, and Numerical Integration.",
        status: "active",
        documents: [],
      },
    ],
    assignments: [],
    submissions: [],
    notifications: [],
    auditLogs: [],
    emailTemplates: [
      {
        id: "email-1",
        key: "login_security",
        name: "Login & Logout Security Dispatch (Role + IP)",
        subject: "[Scholaris] Login / Logout Alert ({{userRole}}) — {{timestamp}}",
        bodyTemplate:
          "Hello {{userName}},\n\nRole: {{userRole}}\nIP Address: {{ipAddress}}\nLocation: {{location}}\nDevice: {{userAgent}}\nTime: {{timestamp}}",
        lastUpdated: "2026-12-06T16:30:00Z",
      },
      {
        id: "email-2",
        key: "account_created",
        name: "New Student & Teacher Onboarding Welcome",
        subject: "[Scholaris] Welcome! {{userRole}} Account Activated — {{userName}}",
        bodyTemplate:
          "Welcome {{userName}}!\n\nYour {{userRole}} account (ID: {{identifier}}) in {{departmentName}} is active.\nRegistered IP: {{ipAddress}}\nPortal: {{loginUrl}}",
        lastUpdated: "2026-12-06T16:30:00Z",
      },
      {
        id: "email-3",
        key: "course_or_assignment_announced",
        name: "Admin New Course & Assignment Announcement (Faculty + Students)",
        subject: "[Scholaris] New {{announcementType}} Announced: {{courseCode}} — {{title}}",
        bodyTemplate:
          "Hello {{recipientName}} ({{recipientRole}}),\n\n{{title}} for {{courseCode}} — {{courseName}} has been announced by {{announcedBy}}.\nDeadline / Schedule: {{deadlineOrSchedule}}\n\n{{description}}",
        lastUpdated: "2026-12-06T16:30:00Z",
      },
      {
        id: "email-4",
        key: "submission_receipt",
        name: "Student Assignment Submission Receipt",
        subject: "[Scholaris] Assignment Receipt: {{assignmentTitle}} ({{courseCode}})",
        bodyTemplate:
          "Hello {{studentName}},\n\nReceipt ID: {{receiptId}}\nCourse: {{courseCode}} — {{courseName}}\nFiles: {{fileNames}}\nStatus: {{status}}\nIP Address: {{ipAddress}}\nSubmitted At: {{submittedAt}}",
        lastUpdated: "2026-12-06T16:30:00Z",
      },
      {
        id: "email-5",
        key: "grade_released",
        name: "Approved Marks & Grade Release Scorecard",
        subject: "[Scholaris] Approved Marks Published: {{assignmentTitle}} ({{courseCode}})",
        bodyTemplate:
          'Hello {{recipientName}},\n\nScore: {{marksObtained}} / {{maxMarks}} ({{percentage}}%)\nApproved By: {{facultyName}}\nFeedback: "{{feedback}}"',
        lastUpdated: "2026-12-06T16:30:00Z",
      },
      {
        id: "email-6",
        key: "faculty_security_and_permissions",
        name: "Password / Mobile Change, Faculty Permission & Security Alerts",
        subject: "[Scholaris] Security & Permission Dispatch — {{eventTitle}}",
        bodyTemplate:
          "Hello {{userName}} ({{userRole}}),\n\nEvent: {{eventTitle}}\nDetails: {{details}}\nIP Address: {{ipAddress}}\nLocation: {{location}}",
        lastUpdated: "2026-12-06T16:30:00Z",
      },
    ],
    loginSessions: [],
    trustedDevices: [],
    accountDeletionRequests: [],
    deletedAccounts: [],
    visitorLogs: [],
    facultyInviteCodes: [],
    facultyInviteLimits: {},
    portalFeedback: [],
  };
}

let cachedStore: LocalDbData | null = null;

function ensureStoreDirectory(): void {
  const dir = path.dirname(STORE_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

export function normalizeLegacyCourseSeed(course: any): { course: any; changed: boolean } {
  if (!course || typeof course !== "object") return { course, changed: false };
  let changed = false;
  let next = course;

  if (course.id === "course-dbms" && (course.courseName === "DBMS" || course.title === "DBMS")) {
    next = {
      ...next,
      courseName: "Database Management Systems",
      title: "Database Management Systems",
    };
    changed = true;
  }

  if (
    course.id === "course-numerical" &&
    typeof course.description === "string" &&
    course.description.includes("Root finding, and Numerical Integration.")
  ) {
    next = {
      ...next,
      description: next.description.replace(
        "Root finding, and Numerical Integration.",
        "Root Finding, and Numerical Integration."
      ),
    };
    changed = true;
  }

  return { course: next, changed };
}

export function getLocalStore(): LocalDbData {
  if (cachedStore) return cachedStore;

  ensureStoreDirectory();
  if (fs.existsSync(STORE_FILE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_FILE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      const seed = getInitialSeedData();
      let coursesMigrated = false;
      const loadedCourses = (Array.isArray(parsed.courses) ? parsed.courses : seed.courses).map((c: any) => {
        const res = normalizeLegacyCourseSeed(c);
        if (res.changed) coursesMigrated = true;
        return res.course;
      });
      cachedStore = {
        departments: Array.isArray(parsed.departments) ? parsed.departments : seed.departments,
        users: Array.isArray(parsed.users) ? parsed.users : seed.users,
        courses: loadedCourses,
        assignments: Array.isArray(parsed.assignments) ? parsed.assignments : seed.assignments,
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : seed.submissions,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : seed.notifications,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : seed.auditLogs,
        emailTemplates: Array.isArray(parsed.emailTemplates) ? parsed.emailTemplates : seed.emailTemplates,
        portalFeedback: Array.isArray(parsed.portalFeedback) ? parsed.portalFeedback : [],
        loginSessions: Array.isArray(parsed.loginSessions) ? parsed.loginSessions : [],
        trustedDevices: Array.isArray(parsed.trustedDevices) ? parsed.trustedDevices : [],
        accountDeletionRequests: Array.isArray(parsed.accountDeletionRequests) ? parsed.accountDeletionRequests : [],
        deletedAccounts: Array.isArray(parsed.deletedAccounts) ? parsed.deletedAccounts : [],
        visitorLogs: Array.isArray(parsed.visitorLogs) ? parsed.visitorLogs : [],
        facultyInviteCodes: Array.isArray(parsed.facultyInviteCodes) ? parsed.facultyInviteCodes : [],
        facultyInviteLimits:
          parsed.facultyInviteLimits && typeof parsed.facultyInviteLimits === "object"
            ? parsed.facultyInviteLimits
            : {},
      };
      if (coursesMigrated) {
        saveLocalStore();
      }
      return cachedStore;
    } catch {
      // Fall back to fresh seed on corrupted file
    }
  }

  cachedStore = getInitialSeedData();
  saveLocalStore();
  return cachedStore;
}

export function saveLocalStore(): void {
  if (!cachedStore) return;
  try {
    ensureStoreDirectory();
    fs.writeFileSync(STORE_FILE_PATH, JSON.stringify(cachedStore, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
  } catch (err) {
    console.warn("[LocalStore] Write notice:", err);
  }
}

export function getSanitizedBootstrapFromLocalStore() {
  const store = getLocalStore();

  // Compute enrolledCourseIds per student from course enrollments
  const studentCourseMap = new Map<string, string[]>();
  for (const c of store.courses) {
    const enrolled: string[] = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
    for (const sid of enrolled) {
      const list = studentCourseMap.get(sid) || [];
      if (!list.includes(c.id)) list.push(c.id);
      studentCourseMap.set(sid, list);
    }
  }

  const users = store.users.map((u) => {
    const { passwordHash, password_hash, password, ...safeUser } = u;
    const dept = store.departments.find((d) => d.id === safeUser.departmentId);
    return {
      ...safeUser,
      departmentName: safeUser.departmentName || dept?.name,
      enrolledCourseIds:
        studentCourseMap.get(safeUser.id) ||
        (Array.isArray(safeUser.enrolledCourseIds) ? safeUser.enrolledCourseIds : []),
    };
  });

  const departments = store.departments.map((d) => ({
    ...d,
    head: d.head || d.headOfDepartment || "Department Head",
    headOfDepartment: d.headOfDepartment || d.head || "Department Head",
    coursesCount: store.courses.filter((c) => c.departmentId === d.id).length,
  }));

  const courses = store.courses.map((c) => {
    const dept = store.departments.find((d) => d.id === c.departmentId);
    const facultyIds: string[] = Array.isArray(c.facultyIds)
      ? c.facultyIds
      : c.facultyId
      ? [c.facultyId]
      : [];
    const facultyNames = facultyIds
      .map((fid) => store.users.find((u) => u.id === fid)?.name)
      .filter(Boolean);
    return {
      ...c,
      courseCode: c.courseCode || c.code,
      code: c.courseCode || c.code,
      courseName: c.courseName || c.title,
      title: c.courseName || c.title,
      departmentCode: c.departmentCode || dept?.code,
      departmentName: c.departmentName || dept?.name,
      facultyId: facultyIds[0] || c.facultyId || "",
      facultyIds,
      facultyName: facultyNames[0] || c.facultyName || "",
      facultyNames,
      enrolledStudentIds: Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [],
      documents: Array.isArray(c.documents) ? c.documents : [],
    };
  });

  return {
    departments,
    users,
    courses,
    assignments: store.assignments,
    submissions: store.submissions,
    portalFeedback: Array.isArray(store.portalFeedback) ? store.portalFeedback : [],
    notifications: store.notifications,
    auditLogs: store.auditLogs.slice(0, 500),
    emailTemplates: store.emailTemplates,
  };
}
