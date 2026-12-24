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
  const authMod = await import('../server/authSession.ts');
  const attachAuthSession = authMod.attachAuthSession;
  issueSessionToken = authMod.issueSessionToken;
  ({ issueHumanChallenge } = await import('../server/securityFirewall.ts'));
  cwd.mock.restore();

  store = (await import('../server/localStore.ts')).getLocalStore();

  const app = express();
  app.use(express.json(), attachAuthSession, createDbRouter());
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
