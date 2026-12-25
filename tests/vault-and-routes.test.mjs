import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';

const temp = mkdtempSync(join(tmpdir(), 'scholaris-vault-'));
const password = 'ExamplePassword2040';
let server, base, store;
let validateUploadedFile, storeSecureFile, resolveSecureFilePath, authorizeFileAccess, deleteSecureFile;
let issueSessionToken, issueHumanChallenge;

before(async () => {
  const cwd = mock.method(process, 'cwd', () => temp);
  Object.assign(process.env, {
    DB_HOST: '', DB_NAME: '', DB_USER: '', DB_PASSWORD: '', DB_PORT: '',
    BREVO_API_KEY: '', EMAIL_WEBHOOK_URL: '',
    SESSION_SECRET: 'local-testing-only-do-not-deploy-this',
  });
  const { getDbPool } = await import('../server/db.ts');
  mock.method(getDbPool(), 'query', async () => { throw new Error('Test with local storage'); });

  ({
    validateUploadedFile,
    storeSecureFile,
    resolveSecureFilePath,
    authorizeFileAccess,
    deleteSecureFile,
  } = await import('../server/fileSecurity.ts'));

  const { createDbRouter } = await import('../server/dbRoutes.ts');
  const { createStudentSubmissionRouter } = await import('../server/submissionUpload.ts');
  const authMod = await import('../server/authSession.ts');
  const attachAuthSession = authMod.attachAuthSession;
  issueSessionToken = authMod.issueSessionToken;
  ({ issueHumanChallenge } = await import('../server/securityFirewall.ts'));
  cwd.mock.restore();

  store = (await import('../server/localStore.ts')).getLocalStore();

  const app = express();
  app.use(express.json(), attachAuthSession, createStudentSubmissionRouter(), createDbRouter());
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  mock.restoreAll();
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
});

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json();
  return { status: res.status, json };
}

test('validateUploadedFile accepts wildcard allowedTypes ("all", "*", "*.*") while enforcing extension security', () => {
  const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');

  for (const allowedTypes of [['all'], ['*'], ['*.*'], ['all', 'pdf'], ['.PDF']]) {
    const res = validateUploadedFile(
      { originalname: 'assignment.pdf', buffer: pdfBuf, size: pdfBuf.length, mimetype: 'application/pdf' },
      { allowedTypes }
    );
    assert.equal(res.valid, true, `Expected PDF valid for ${JSON.stringify(allowedTypes)}: ${res.error}`);
  }

  const restricted = validateUploadedFile(
    { originalname: 'assignment.pdf', buffer: pdfBuf, size: pdfBuf.length, mimetype: 'application/pdf' },
    { allowedTypes: ['docx'] }
  );
  assert.equal(restricted.valid, false);
  assert.match(restricted.error, /\.pdf.*not allowed/i);

  const dangerous = validateUploadedFile(
    { originalname: 'payload.exe', buffer: Buffer.from('MZ9000'), size: 6, mimetype: 'application/octet-stream' },
    { allowedTypes: ['all'] }
  );
  assert.equal(dangerous.valid, false);
  assert.match(dangerous.error, /forbidden/i);

  const spoofedPdf = validateUploadedFile(
    { originalname: 'fake.pdf', buffer: Buffer.from('plain text masquerading as pdf'), size: 30, mimetype: 'application/pdf' },
    { allowedTypes: ['all'] }
  );
  assert.equal(spoofedPdf.valid, false);
  assert.match(spoofedPdf.error, /does not match/i);
});

test('secure file vault enforces per-student submission access while sharing course materials', async () => {
  const pdfBuf = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\ntest\n', 'latin1');

  const subUpload = await storeSecureFile(
    { originalname: 'my_work.pdf', buffer: pdfBuf, size: pdfBuf.length, mimetype: 'application/pdf' },
    { id: 'stu-owner', name: 'Owner', email: 'owner@example.edu', role: 'student' },
    { id: 'asg-1', title: 'HW 1', courseId: 'c-1', courseCode: 'CS-101', courseName: 'Intro CS' },
    { id: 'sub-owner-1', receiptId: 'REC-1', version: 1 },
    { allowedTypes: ['all'] }
  );
  assert.equal(subUpload.success, true, subUpload.error);
  const subKey = subUpload.metadata.fileKey;
  assert.equal(resolveSecureFilePath(subKey).valid, true);

  assert.equal(authorizeFileAccess({ id: 'stu-owner', role: 'student', email: 'owner@example.edu' }, subUpload.metadata).authorized, true);
  assert.equal(authorizeFileAccess({ id: 'stu-other', role: 'student', email: 'other@example.edu' }, subUpload.metadata).authorized, false);
  assert.equal(authorizeFileAccess({ id: 'fac-1', role: 'faculty', email: 'fac@example.edu' }, subUpload.metadata).authorized, true);

  const docUpload = await storeSecureFile(
    { originalname: 'syllabus.pdf', buffer: pdfBuf, size: pdfBuf.length, mimetype: 'application/pdf' },
    { id: 'fac-1', name: 'Faculty', email: 'fac@example.edu', role: 'faculty' },
    { id: 'c-1', title: 'Syllabus', courseId: 'c-1', courseCode: 'CS-101', courseName: 'Intro CS' },
    { id: 'doc-1234', receiptId: 'DOC-1234', version: 1 }
  );
  assert.equal(docUpload.success, true);
  assert.equal(authorizeFileAccess({ id: 'stu-other', role: 'student', email: 'other@example.edu' }, docUpload.metadata).authorized, true);

  assert.equal((await deleteSecureFile(subKey)).success, true);
  assert.equal((await deleteSecureFile(docUpload.metadata.fileKey)).success, true);
});

test('DB API enforces RBAC while supporting student self-enrollment and coursework submission', async () => {
  const initial = await api('/portal-statistics');
  assert.equal(initial.status, 200);
  const reg = await api('/users', {
    method: 'POST',
    body: {
      id: 'stu-rbac-1',
      name: 'RBAC Student',
      email: 'rbac.student@example.org',
      password,
      role: 'student',
      studentIdNumber: 'STU501',
      departmentId: store.departments[0]?.id || 'dept-1',
    },
  });
  assert.equal(reg.status, 200);
  const token = reg.json.sessionToken;
  assert.ok(token);

  const boot = await api('/bootstrap', { token });
  assert.equal(boot.status, 200);
  assert.equal(boot.json.authenticated, true);
  assert.ok(Array.isArray(boot.json.data.courses));

  // Ensure a target assignment and elective course exist in store
  const targetCourse = store.courses[0];
  assert.ok(targetCourse);
  const electiveId = 'course-elective-test';
  store.courses.push({
    id: electiveId,
    courseCode: 'ELEC-101',
    code: 'ELEC-101',
    courseName: 'Elective Seminar',
    title: 'Elective Seminar',
    departmentId: 'dept-other',
    facultyIds: [store.users[0]?.id || 'fac-1'],
    enrolledStudentIds: [],
    description: 'Cross-dept elective',
    credits: 3,
    status: 'active',
  });
  store.assignments.push({
    id: 'asg-rbac-1',
    courseId: targetCourse.id,
    courseCode: targetCourse.courseCode,
    courseName: targetCourse.courseName,
    facultyId: store.users[0]?.id || 'fac-1',
    facultyName: 'Instructor',
    title: 'Lab 1',
    description: 'Desc',
    instructions: 'Inst',
    maxMarks: 100,
    publishedAt: new Date().toISOString(),
    dueAt: new Date(Date.now() + 86400000).toISOString(),
    allowLateSubmission: true,
    latePenaltyPercentPerDay: 5,
    allowResubmission: true,
    maxResubmissions: 3,
    allowedFileTypes: ['all'],
    maxFileSizeMb: 50,
    status: 'published',
  });

  // Student cannot delete assignment or course or save email templates
  const delAsg = await api('/assignments/asg-rbac-1', { method: 'DELETE', token });
  assert.equal(delAsg.status, 403);

  const delCourse = await api(`/courses/${electiveId}`, { method: 'DELETE', token });
  assert.equal(delCourse.status, 403);

  const saveTmpl = await api('/email-templates', {
    method: 'POST',
    token,
    body: { id: 'tmpl-hack', name: 'Hack', subject: 'Hi', body: 'Body', category: 'general' },
  });
  assert.equal(saveTmpl.status, 403);

  // Student CAN enroll and unenroll themselves on an existing course
  const enroll = await api('/courses', {
    method: 'POST',
    token,
    body: { id: electiveId, enrolledStudentIds: ['stu-rbac-1'] },
  });
  assert.equal(enroll.status, 200);
  assert.ok(store.courses.find((c) => c.id === electiveId).enrolledStudentIds.includes('stu-rbac-1'));

  const unenroll = await api('/courses', {
    method: 'POST',
    token,
    body: { id: electiveId, enrolledStudentIds: [] },
  });
  assert.equal(unenroll.status, 200);
  assert.equal(store.courses.find((c) => c.id === electiveId).enrolledStudentIds.includes('stu-rbac-1'), false);

  // Student can save a coursework submission
  const submit = await api('/submissions', {
    method: 'POST',
    token,
    body: {
      id: 'sub-rbac-1',
      assignmentId: 'asg-rbac-1',
      courseId: targetCourse.id,
      studentId: 'stu-rbac-1',
      fileName: 'lab1.pdf',
      fileSize: '0.01 MB',
      status: 'submitted',
      receiptId: 'REC-RBAC-1',
    },
  });
  assert.equal(submit.status, 200);
  assert.ok(store.submissions.some((s) => s.id === 'sub-rbac-1'));
  const draft = { id: 'asg-draft-statistics-test', status: 'draft' };
  store.assignments.push(draft);
  try {
    const refreshed = await api('/portal-statistics');
    assert.deepEqual(refreshed.json, {
      success: true,
      stats: {
        ...initial.json.stats,
        totalStudents: initial.json.stats.totalStudents + 1,
        totalAssignments: initial.json.stats.totalAssignments + 1,
        totalCourses: initial.json.stats.totalCourses + 1,
        totalSubmissions: initial.json.stats.totalSubmissions + 1,
      },
    });
    const guestBootstrap = await api('/bootstrap');
    assert.deepEqual(guestBootstrap.json.data.users, []);
    assert.deepEqual(guestBootstrap.json.data.assignments, []);
    assert.deepEqual(guestBootstrap.json.data.submissions, []);
  } finally {
    store.assignments = store.assignments.filter(assignment => assignment !== draft);
  }
});

test('portal statistics read live MySQL totals and avoid cached zeroes when the database fails', async t => {
  const { getDbPool, testDbConnection, markMysqlUnavailable } = await import('../server/db.ts');
  let unavailable = false;
  const query = t.mock.method(getDbPool(), 'query', async (sql) => {
    if (sql === 'SELECT 1') return [[{}]];
    assert.match(sql, /COUNT\(\*\) FROM users WHERE role = 'student'/);
    assert.match(sql, /COUNT\(\*\) FROM assignments WHERE status = 'published'/);
    assert.match(sql, /COUNT\(\*\) FROM submissions/);
    if (unavailable) throw new Error('Test database unavailable');
    return [[{ totalStudents: '1', totalFaculty: 6, totalAssignments: 1, totalCourses: 4, totalSubmissions: 1 }]];
  });
  try {
    assert.equal((await testDbConnection()).connected, true);
    const response = await fetch(`${base}/portal-statistics`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      success: true,
      stats: { totalStudents: 1, totalFaculty: 6, totalAssignments: 1, totalCourses: 4, totalSubmissions: 1 },
    });
    unavailable = true;
    const failure = await api('/portal-statistics');
    assert.equal(failure.status, 503);
    assert.equal(failure.json.stats, undefined);
  } finally {
    query.mock.restore();
    markMysqlUnavailable();
  }
});

test('an admin assignment survives sign-in, stale profile saves and a directory refresh', async () => {
  const { issueSessionToken } = await import('../server/authSession.ts');
  const { hashPassword } = await import('../src/lib/security.ts');
  const token = issueSessionToken({ id: 'dir-admin', name: 'Admin', email: 'dir-admin@example.org', role: 'admin' });
  const teacher = {
    id: 'dir-faculty', name: 'Directory Teacher', email: 'teacher@example.org', role: 'faculty',
    status: 'active', departmentId: 'dept-1', program: 'BCA Department', designation: 'Lecturer',
  };
  store.users.push({ ...teacher, passwordHash: await hashPassword(password) });
  const update = { ...teacher, departmentId: 'dept-5', departmentName: 'Stale name' };
  const save = await api('/users', { method: 'POST', token, body: update });
  assert.equal(save.status, 200);
  assert.equal(save.json.mode, 'local-store');
  const login = await api('/auth/verify-credentials', {
    method: 'POST', body: { identifier: teacher.email, password, clientPlatform: 'mobile' },
  });
  assert.equal(login.json.user.departmentId, 'dept-5');
  assert.equal(login.json.user.departmentName, 'BCA Department');
  const facultyToken = login.json.sessionToken;
  const stale = await api('/users', {
    method: 'POST', token: facultyToken, body: { ...teacher, program: 'Old program', bio: 'Edited bio' },
  });
  assert.equal(stale.status, 200);
  const refreshed = await api('/bootstrap', { token });
  const row = refreshed.json.data.users.find(u => u.id === teacher.id);
  assert.equal(row.departmentId, 'dept-5');
  assert.equal(row.program, 'BCA Department');
  assert.equal(row.designation, 'Lecturer');
  assert.equal(row.bio, 'Edited bio');

  const invalid = await api('/users', { method: 'POST', token, body: { ...update, departmentId: 'unknown' } });
  assert.equal(invalid.status, 400);
  assert.equal(store.users.find(u => u.id === teacher.id).departmentId, 'dept-5');
  const unauthenticated = await api('/users', { method: 'POST', body: { ...teacher, actorId: 'dir-admin' } });
  assert.equal(unauthenticated.status, 401);
});

test('department chair updates target a single faculty account and respect the admin session', async () => {
  const { issueSessionToken } = await import('../server/authSession.ts');
  const token = issueSessionToken({ id: 'dir-admin', name: 'Admin', email: 'dir-admin@example.org', role: 'admin' });
  const faculty = { id: 'chair-test', name: 'Test Chair', role: 'faculty', email: 'chair@example.org', departmentId: 'dept-1' };
  const student = { ...faculty, id: 'other-student', role: 'student', email: 'other-student@example.org' };
  store.users.push(faculty, student);
  const dept = { id: 'chair-dept', name: 'Information Systems', code: 'IS', headOfDepartment: 'Dr. Test Chair' };
  const save = (body, auth = token) => api('/departments', { method: 'POST', token: auth, body });
  assert.equal((await save({ ...dept, actorId: 'dir-admin' }, issueSessionToken(student))).status, 403);
  const created = await save(dept);
  assert.equal(created.json.facultyId, faculty.id);
  assert.equal(faculty.departmentId, dept.id);
  assert.equal(faculty.program, dept.name);
  assert.equal(student.departmentId, 'dept-1');

  const second = { ...faculty, id: 'chair-second', email: 'second@example.org', departmentId: 'dept-1' };
  store.users.push(second);
  const another = { ...dept, id: 'second-dept', code: 'DS', name: 'Data Science' };
  assert.equal((await save(another)).status, 409);
  assert.equal(store.departments.some(d => d.id === another.id), false);
  assert.equal((await save({ ...another, headOfDepartment: second.email })).json.facultyId, second.id);
  assert.equal(second.departmentId, another.id);
  assert.equal(faculty.departmentId, dept.id);
  second.departmentId = 'dept-1';
  const metadata = await save({ ...another, headOfDepartment: second.name, building: 'Building 2' });
  assert.equal(metadata.status, 200);
  assert.equal(second.departmentId, 'dept-1');
  assert.equal((await save({ ...another, headOfDepartment: 'missing@example.org' })).status, 400);
});

test('a configured database outage cannot report successful local department edits or return stale profiles', async () => {
  const { issueSessionToken } = await import('../server/authSession.ts');
  const token = issueSessionToken({ id: 'dir-admin', name: 'Admin', email: 'dir-admin@example.org', role: 'admin' });
  const current = store.departments[0];
  const snapshot = JSON.stringify(current);
  process.env.DB_HOST = 'unavailable.invalid';
  try {
    const edit = await api('/departments', { method: 'POST', token, body: { ...current, name: 'Unsaved change' } });
    assert.equal(edit.status, 503);
    assert.equal(JSON.stringify(current), snapshot);
    assert.equal((await api('/bootstrap', { token })).status, 503);
    assert.equal((await api('/portal-statistics')).status, 503);
    const login = await api('/auth/verify-credentials', {
      method: 'POST', body: { identifier: 'teacher@example.org', password, clientPlatform: 'mobile' },
    });
    assert.equal(login.status, 503);
    assert.equal(login.json.sessionToken, undefined);
  } finally {
    process.env.DB_HOST = '';
  }
});

test('Android manifest deep links and offline asset path are configured consistently', () => {
  const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /android\.intent\.action\.VIEW/);
  assert.match(manifest, /android:scheme="scholaris"/);
  assert.match(manifest, /android:scheme="@string\/custom_url_scheme"/);

  const offlineHtml = readFileSync(new URL('../public/offline.html', import.meta.url), 'utf8');
  assert.match(offlineHtml, /src="\.\/favicon\.png"/);
});
test('live-activity exposes non-PII courses, submissions with receiptId/courseCode, and supports visitor/student/faculty feedback in real time', async () => {
  // 1. Live activity should already include the submission recorded earlier without exposing student PII
  const liveInitial = await api('/live-activity');
  assert.equal(liveInitial.status, 200);
  assert.ok(liveInitial.json.data.stats.totalSubmissions >= 1);
  const subRow = liveInitial.json.data.submissions.find((s) => s.receiptId === 'REC-RBAC-1');
  assert.ok(subRow, 'Expected REC-RBAC-1 in live-activity submissions');
  assert.ok(subRow.courseCode);
  assert.ok(subRow.submittedAt);
  assert.equal(subRow.studentName, undefined);
  assert.equal(subRow.studentId, undefined);
  assert.equal(subRow.studentIdNumber, undefined);

  // 2. Public visitor feedback requires human verification
  const blockedPublic = await api('/feedback', {
    method: 'POST',
    body: {
      authorName: 'Guest Reviewer',
      category: 'portal_experience',
      rating: 5,
      message: 'Great academic portal!',
    },
  });
  assert.equal(blockedPublic.status, 400);

  const challenge = issueHumanChallenge('127.0.0.1');
  const [a, , b] = challenge.prompt.split(' ');
  const answer = String(Number(a) + Number(b));
  await new Promise((r) => setTimeout(r, 400));

  const visitorFb = await api('/feedback', {
    method: 'POST',
    body: {
      authorName: 'Guest Reviewer',
      category: 'portal_experience',
      rating: 4,
      message: 'Very responsive submission preview!',
      challengeToken: challenge.challengeToken,
      challengeAnswer: answer,
      honeypot: '',
    },
  });
  assert.equal(visitorFb.status, 201);
  assert.equal(visitorFb.json.feedback.authorRole, 'visitor');

  // 3. Authenticated student can post feedback directly without human check
  const stuUser = store.users.find((u) => u.id === 'stu-rbac-1') || {
    id: 'stu-rbac-1',
    name: 'RBAC Student',
    email: 'rbac.student@example.org',
    role: 'student',
  };
  const stuToken = issueSessionToken({
    id: stuUser.id,
    name: stuUser.name,
    email: stuUser.email,
    role: 'student',
  });

  const stuFb = await api('/feedback', {
    method: 'POST',
    token: stuToken,
    body: {
      courseId: store.courses[0].id,
      category: 'faculty_review',
      rating: 5,
      message: 'Clear lectures and prompt grading feedback.',
      isAnonymous: false,
    },
  });
  assert.equal(stuFb.status, 201);
  const stuFbId = stuFb.json.feedback.id;

  // Student cannot reply as faculty
  const forbiddenReply = await api(`/feedback/${stuFbId}/reply`, {
    method: 'POST',
    token: stuToken,
    body: { reply: 'Trying to spoof faculty reply' },
  });
  assert.equal(forbiddenReply.status, 403);

  // 4. Faculty can reply in real time and reply shows up in live-activity
  const facUser = store.users.find((u) => u.role === 'faculty');
  const facToken = issueSessionToken({
    id: facUser.id,
    name: facUser.name,
    email: facUser.email,
    role: 'faculty',
  });
  const facReply = await api(`/feedback/${stuFbId}/reply`, {
    method: 'POST',
    token: facToken,
    body: { reply: 'Thank you! Keep up the great effort in coursework.' },
  });
  assert.equal(facReply.status, 200);
  assert.match(facReply.json.feedback.facultyReply, /Thank you/);

  const liveAfter = await api('/live-activity');
  assert.equal(liveAfter.status, 200);
  const liveMatch = liveAfter.json.data.feedbacks.find((f) => f.id === stuFbId);
  assert.ok(liveMatch);
  assert.equal(liveMatch.authorName, 'Verified Student'); // student name anonymized publicly
  assert.match(liveMatch.facultyReply, /Thank you/);

  // 5. Another student cannot delete stu-rbac-1 feedback, owner can delete
  const otherStuToken = issueSessionToken({
    id: 'stu-other-2',
    name: 'Other Student',
    email: 'other2@example.org',
    role: 'student',
  });
  const delForbidden = await api(`/feedback/${stuFbId}`, { method: 'DELETE', token: otherStuToken });
  assert.equal(delForbidden.status, 403);

  const delOwn = await api(`/feedback/${stuFbId}`, { method: 'DELETE', token: stuToken });
  assert.equal(delOwn.status, 200);
});

test('student file upload validation enforces 60 KB minimum and 1 MB maximum on both client and server helpers', async () => {
  const { validateUploadedFile: validateClientFile } = await import('../src/lib/security.ts');
  const makePdfBuffer = (byteLength) => {
    const buf = Buffer.alloc(byteLength, 0x20);
    buf.write('%PDF-1.4\n', 0, 'utf8');
    return buf;
  };

  // Too small (< 60 KB)
  const smallBuf = makePdfBuffer(30 * 1024);
  const serverSmall = validateUploadedFile(
    { originalname: 'tiny.pdf', buffer: smallBuf, size: smallBuf.length, mimetype: 'application/pdf' },
    { minFileSizeKb: 60, maxFileSizeMb: 1, allowedTypes: ['all'] }
  );
  assert.equal(serverSmall.valid, false);
  assert.match(serverSmall.error, /minimum limit of 60 KB/i);

  const clientSmall = validateClientFile(
    { name: 'tiny.pdf', size: smallBuf.length, type: 'application/pdf' },
    ['all'],
    1,
    60
  );
  assert.equal(clientSmall.valid, false);
  assert.match(clientSmall.error, /minimum limit of 60 KB/i);

  // Within range (60 KB boundary, mid-range 250 KB, 1 MB boundary)
  for (const validBytes of [60 * 1024, 250 * 1024, 1024 * 1024]) {
    const buf = makePdfBuffer(validBytes);
    const serverOk = validateUploadedFile(
      { originalname: 'valid.pdf', buffer: buf, size: buf.length, mimetype: 'application/pdf' },
      { minFileSizeKb: 60, maxFileSizeMb: 1, allowedTypes: ['pdf'] }
    );
    assert.equal(serverOk.valid, true, `Expected ${validBytes} bytes valid on server: ${serverOk.error}`);

    const clientOk = validateClientFile(
      { name: 'valid.pdf', size: validBytes, type: 'application/pdf' },
      ['pdf'],
      1,
      60
    );
    assert.equal(clientOk.valid, true, `Expected ${validBytes} bytes valid on client: ${clientOk.error}`);
  }

  // Too large (> 1 MB, e.g. 2.15 MB)
  const oversizedBytes = Math.round(2.15 * 1024 * 1024);
  const oversizedBuf = makePdfBuffer(oversizedBytes);
  const serverLarge = validateUploadedFile(
    { originalname: 'sw.pdf', buffer: oversizedBuf, size: oversizedBuf.length, mimetype: 'application/pdf' },
    { minFileSizeKb: 60, maxFileSizeMb: 1, allowedTypes: ['all'] }
  );
  assert.equal(serverLarge.valid, false);
  assert.match(serverLarge.error, /exceeds maximum limit of 1 MB/i);

  const clientLarge = validateClientFile(
    { name: 'sw.pdf', size: oversizedBytes, type: 'application/pdf' },
    ['all'],
    1,
    60
  );
  assert.equal(clientLarge.valid, false);
  assert.match(clientLarge.error, /exceeds maximum permitted limit of 1 MB/i);

  // Real HTTP multipart FormData endpoint verification for /api/assignments/:id/submit
  const stuToken = issueSessionToken({
    id: 'stu-upload-http',
    name: 'Upload Tester',
    email: 'upload.tester@example.org',
    role: 'student',
  });
  const uploadForm = async (form) => {
    const res = await fetch(`${base}/api/assignments/asg-http-1/submit`, {
      method: 'POST',
      headers: { authorization: `Bearer ${stuToken}` },
      body: form,
    });
    return { status: res.status, json: await res.json() };
  };

  // 1. Valid 120 KB PDF upload -> 201 Created
  const validForm = new FormData();
  validForm.append('assignmentFile', new Blob([makePdfBuffer(120 * 1024)], { type: 'application/pdf' }), 'valid_120kb.pdf');
  validForm.append('allowedTypes', JSON.stringify(['all']));
  const okSingle = await uploadForm(validForm);
  assert.equal(okSingle.status, 201, okSingle.json?.message);
  assert.equal(okSingle.json.success, true);
  assert.equal((await deleteSecureFile(okSingle.json.fileKey)).success, true);

  // 2. Legacy dual fields (assignmentFile + file) -> 201 Created without "Too many files"
  const dualForm = new FormData();
  const validBlob = new Blob([makePdfBuffer(120 * 1024)], { type: 'application/pdf' });
  dualForm.append('assignmentFile', validBlob, 'legacy_dual.pdf');
  dualForm.append('file', validBlob, 'legacy_dual.pdf');
  dualForm.append('allowedTypes', JSON.stringify(['pdf']));
  const okDual = await uploadForm(dualForm);
  assert.equal(okDual.status, 201, okDual.json?.message);
  assert.equal((await deleteSecureFile(okDual.json.fileKey)).success, true);

  // 3. Undersized 30 KB PDF upload -> 400 below 60 KB limit
  const smallForm = new FormData();
  smallForm.append('assignmentFile', new Blob([smallBuf], { type: 'application/pdf' }), 'tiny_30kb.pdf');
  const errSmall = await uploadForm(smallForm);
  assert.equal(errSmall.status, 400);
  assert.match(errSmall.json.message, /minimum limit of 60 KB/i);

  // 4. Oversized 2.15 MB PDF upload -> 413 exceeds 1 MB limit
  const bigForm = new FormData();
  bigForm.append('assignmentFile', new Blob([oversizedBuf], { type: 'application/pdf' }), 'sw.pdf');
  const errBig = await uploadForm(bigForm);
  assert.equal(errBig.status, 413);
  assert.match(errBig.json.message, /exceeds maximum limit of 1 MB/i);

  // 5. Import via URL link manifest -> 201 Created even when under 60 KB
  const urlForm = new FormData();
  urlForm.append('submissionSource', 'url');
  urlForm.append(
    'assignmentFile',
    new Blob(['SCHOLARIS ONLINE PROJECT SUBMISSION\nProject Link: https://github.com/test/repo\n'], { type: 'text/plain' }),
    'cs_301_project_link.txt'
  );
  const okUrl = await uploadForm(urlForm);
  assert.equal(okUrl.status, 201, okUrl.json?.message);
  assert.equal((await deleteSecureFile(okUrl.json.fileKey)).success, true);
});

test('APK download endpoints stream Scholaris.apk directly without redirecting to GitHub', async () => {
  const { createApkDownloadRouter } = await import('../server/apkDownload.ts');
  const workerMod = await import('../worker.ts');
  const apkPayload = Buffer.from('PK\x03\x04mock-signed-scholaris-apk-bytes', 'binary');

  const upstreamFetch = async (_url, init) =>
    new Response(init?.method === 'HEAD' ? null : apkPayload, {
      status: init?.headers?.Range ? 206 : 200,
      headers: {
        'content-length': String(apkPayload.length),
        'accept-ranges': 'bytes',
      },
    });

  // 1. Express /downloads/Scholaris.apk and /api/downloads/Scholaris.apk stream on 200 OK (zero redirect)
  const apkApp = express();
  apkApp.use(createApkDownloadRouter({ fetchImpl: upstreamFetch, localFallbackPaths: [] }));
  const apkServer = apkApp.listen(0, '127.0.0.1');
  await once(apkServer, 'listening');
  const apkBase = `http://127.0.0.1:${apkServer.address().port}`;

  try {
    for (const pathname of ['/downloads/Scholaris.apk', '/api/downloads/Scholaris.apk']) {
      const res = await fetch(`${apkBase}${pathname}`, { redirect: 'manual' });
      assert.equal(res.status, 200, `Expected 200 OK for ${pathname}, got ${res.status}`);
      assert.equal(res.headers.get('location'), null);
      assert.equal(res.headers.get('content-type'), 'application/vnd.android.package-archive');
      assert.equal(res.headers.get('content-disposition'), 'attachment; filename="Scholaris.apk"');
      const body = Buffer.from(await res.arrayBuffer());
      assert.deepEqual(body, apkPayload);

      const headRes = await fetch(`${apkBase}${pathname}`, { method: 'HEAD', redirect: 'manual' });
      assert.equal(headRes.status, 200);
      assert.equal(headRes.headers.get('content-length'), String(apkPayload.length));
    }
  } finally {
    await new Promise((resolve) => apkServer.close(resolve));
  }

  // 2. Cloudflare worker.ts streams same-origin /downloads/Scholaris.apk on 200 OK without redirecting
  const fetchMock = mock.method(globalThis, 'fetch', upstreamFetch);
  let assetCalled = false;
  const fakeEnv = {
    ASSETS: {
      fetch: async (req) => {
        assetCalled = true;
        return new Response(`asset:${new URL(req.url).pathname}`, { status: 200 });
      },
    },
  };

  try {
    const workerRes = await workerMod.default.fetch(
      new Request('https://online-assignment-submission.sujoydutta830.workers.dev/downloads/Scholaris.apk'),
      fakeEnv
    );
    assert.equal(workerRes.status, 200);
    assert.equal(workerRes.headers.get('location'), null);
    assert.equal(workerRes.headers.get('content-type'), 'application/vnd.android.package-archive');
    assert.equal(workerRes.headers.get('content-disposition'), 'attachment; filename="Scholaris.apk"');
    assert.equal(assetCalled, false);
    const streamed = Buffer.from(await workerRes.arrayBuffer());
    assert.deepEqual(streamed, apkPayload);

    const staticRes = await workerMod.default.fetch(
      new Request('https://online-assignment-submission.sujoydutta830.workers.dev/'),
      fakeEnv
    );
    assert.equal(assetCalled, true);
    assert.equal(await staticRes.text(), 'asset:/');
  } finally {
    fetchMock.mock.restore();
  }
});

test('home page refresh resets scroll position to hero top instead of staying mid-page', async () => {
  const { shouldResetHomeScroll, isSectionHash } = await import('../src/components/public/navigation.ts');

  assert.equal(shouldResetHomeScroll('/', ''), true);
  assert.equal(shouldResetHomeScroll('/', '#unknown-fragment'), true);
  assert.equal(shouldResetHomeScroll('/course-enrolment', ''), true);

  assert.equal(isSectionHash('#features'), true);
  assert.equal(isSectionHash('#how-it-works'), true);
  assert.equal(isSectionHash('#contact-authority'), true);
  assert.equal(isSectionHash('#about'), true);
  assert.equal(shouldResetHomeScroll('/', '#about'), false);
  assert.equal(shouldResetHomeScroll('/', '#contact-authority'), false);

  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mainTsx = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
  assert.match(indexHtml, /scrollRestoration\s*=\s*['"]manual['"]/);
  assert.match(mainTsx, /scrollRestoration\s*=\s*['"]manual['"]/);
});
