import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessApi,
  filterStateForUser,
  hashPassword,
  isValidEmail,
  validatePassword,
  verifyPassword
} from '../worker/auth.js';
import { createToken, verifyToken } from '../worker/index.js';
import { canRoleAccessTab } from '../src/utils/authSecurity.js';

test('password storage uses salted, slow hashes and verifies the original password', async () => {
  const first = await hashPassword('a-long-unique-password');
  const second = await hashPassword('a-long-unique-password');

  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(await verifyPassword('a-long-unique-password', first.salt, first.hash), true);
  assert.equal(await verifyPassword('incorrect-password', first.salt, first.hash), false);
});

test('account inputs enforce email and password requirements', () => {
  assert.equal(isValidEmail('owner@example.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(validatePassword('at-least-twelve'), true);
  assert.equal(validatePassword('short'), false);
});

test('API permissions are enforced by role and method', () => {
  const owner = { role: 'owner' };
  const admin = { role: 'admin' };
  const staff = { role: 'staff' };
  const demo = { role: 'demo' };

  assert.equal(canAccessApi(owner, 'POST', '/api/state/reset'), true);
  assert.equal(canAccessApi(admin, 'POST', '/api/state/reset'), false);
  assert.equal(canAccessApi(staff, 'GET', '/api/state'), true);
  assert.equal(canAccessApi(staff, 'POST', '/api/pos/checkout'), false);
  assert.equal(canAccessApi(staff, 'POST', '/api/stock/transfer'), false);
  assert.equal(canAccessApi(staff, 'PATCH', '/api/appointments/apt-1'), true);
  assert.equal(canAccessApi(admin, 'POST', '/api/auth/users'), false);
  assert.equal(canAccessApi(owner, 'POST', '/api/auth/users'), true);
  assert.equal(canAccessApi(admin, 'PUT', '/api/state/finances'), false);
  assert.equal(canAccessApi(owner, 'PUT', '/api/state/finances'), true);
  assert.equal(canAccessApi(admin, 'POST', '/api/stock/transfer'), true);
  assert.equal(canAccessApi(demo, 'GET', '/api/state'), false);
  assert.equal(canAccessApi(demo, 'POST', '/api/state/reset'), false);
});

test('unrecognized demo role does not inherit Owner navigation permissions', () => {
  assert.equal(canRoleAccessTab('demo', 'booking'), true);
  assert.equal(canRoleAccessTab('demo', 'finance'), false);
  assert.equal(canRoleAccessTab('demo', 'users'), false);
});

test('server filters staff state and strips customer contact fields', () => {
  const state = {
    staff: [{ id: 'stf-1' }, { id: 'stf-2' }],
    services: [{ id: 'srv-1' }],
    appointments: [
      { id: 'apt-1', staffId: 'stf-1', customerName: 'A', customerPhone: '0812', customerId: 'c1', notes: 'private' },
      { id: 'apt-2', staffId: 'stf-2', customerName: 'B', customerPhone: '0813', customerId: 'c2', notes: 'private' }
    ],
    customers: [{ id: 'c1', phone: '0812' }],
    finances: [{ amount: 100 }]
  };
  const staffState = filterStateForUser(state, { role: 'staff', staff_id: 'stf-1' });
  assert.deepEqual(Object.keys(staffState).sort(), ['appointments', 'services', 'staff']);
  assert.equal(staffState.staff.length, 1);
  assert.equal(staffState.appointments.length, 1);
  assert.equal(staffState.appointments[0].customerPhone, '');
  assert.equal(staffState.appointments[0].customerId, null);
  assert.equal(staffState.appointments[0].notes, '');

  const adminState = filterStateForUser(state, { role: 'admin' });
  assert.equal('finances' in adminState, false);
  assert.equal('finances' in filterStateForUser(state, { role: 'owner' }), true);
  assert.deepEqual(filterStateForUser(state, { role: 'demo' }), {});
});

test('session tokens are signed and reject modified payloads', async () => {
  const user = { id: 'user-1', role: 'owner', token_version: 3 };
  const token = await createToken('a'.repeat(32), user);
  const session = await verifyToken('a'.repeat(32), token);
  assert.equal(session.sub, 'user-1');
  assert.equal(session.role, 'owner');
  assert.equal(session.tv, 3);
  assert.equal(await verifyToken('b'.repeat(32), token), null);
  const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
  assert.equal(await verifyToken('a'.repeat(32), tampered), null);
});
