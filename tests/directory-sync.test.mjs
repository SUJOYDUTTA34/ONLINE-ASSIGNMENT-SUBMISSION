import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
}

test('only confirmed directory changes reach the cache, even during a background refresh', async t => {
  // The frontend seed imports two avatar assets that normally pass through Vite.
  const hooks = registerHooks({
    load(url, context, next) {
      if (url.endsWith('.jpg')) return { format: 'module', source: "export default ''", shortCircuit: true };
      return next(url, context);
    },
  });
  t.after(() => hooks.deregister());
  const { storage } = await import('../src/services/storage.ts');
  const { setServerAuthToken } = await import('../src/services/dbSync.ts');
  for (const [key, value] of Object.entries({
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
    window: { location: { hostname: 'localhost' }, setTimeout, dispatchEvent() {} },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  const admin = { id: 'admin', role: 'admin', name: 'Test Admin', email: 'admin@example.org' };
  const faculty = { id: 'teacher', role: 'faculty', name: 'Test Teacher', departmentId: 'dept-1' };
  setServerAuthToken('test-session');
  storage.setCurrentUserId(admin.id);
  storage.saveUser(admin, admin, true);
  storage.saveUser(faculty, admin, true);
  const originalUsers = storage.getUsers(admin);
  const oldRefresh = Promise.withResolvers();
  let audits = 0;
  let userWrites = 0;
  let accept = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-session');
    if (url.includes('/bootstrap')) return oldRefresh.promise;
    if (url.endsWith('/audit-logs')) {
      audits++;
      return Response.json({ success: true });
    }
    if (url.endsWith('/departments')) {
      return Response.json({ success: true, mode: 'mysql', headName: faculty.name, facultyId: faculty.id });
    }
    assert.equal(url, '/api/db/users');
    userWrites++;
    assert.equal(JSON.parse(options.body).departmentId, 'dept-5');
    return accept
      ? Response.json({ success: true, mode: 'mysql' })
      : Response.json({ success: false, error: 'Database unavailable' }, { status: 503 });
  });

  const edit = () => storage.updateUser(faculty.id, { departmentId: 'dept-5', program: 'BCA Department' }, admin);
  const teacher = () => storage.getUserById(faculty.id, admin);
  await assert.rejects(edit(), /Database unavailable/);
  assert.equal(teacher().departmentId, 'dept-1');
  assert.equal(audits, 0);
  const refresh = storage.syncFromDatabaseDetailed();
  accept = true;
  const saving = edit();
  assert.equal(teacher().departmentId, 'dept-1');
  await saving;
  assert.equal(audits, 1);
  oldRefresh.resolve(Response.json({
    success: true, mode: 'mysql', authenticated: true,
    data: {
      users: originalUsers, departments: [], courses: [], submissions: [], assignments: [],
      notifications: [], auditLogs: [], emailTemplates: [],
    },
  }));
  assert.equal((await refresh).ok, true);
  assert.equal(teacher().departmentId, 'dept-5');
  await storage.updateDepartment('dept-2', { headOfDepartment: faculty.name }, admin);
  assert.equal(teacher().departmentId, 'dept-2');
  assert.equal(teacher().program, 'Information Technology');
  assert.equal(userWrites, 2, 'chair changes must not send a second profile write');
  setServerAuthToken(null);
  await assert.rejects(edit(), /sign in/);
});
