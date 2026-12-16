import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoData } from '../src/data/demoData.js';
import {
  canRoleAccessTab,
  isPublicDemoLogin,
  PUBLIC_DEMO_CREDENTIALS,
  DEMO_ROLE_PROFILES,
  isDemoRole
} from '../src/utils/authSecurity.js';
import { createDemoVisitEvents } from '../src/utils/visitAnalytics.js';

test('unrecognized demo role never gains manager navigation permissions', () => {
  assert.equal(canRoleAccessTab('demo', 'booking'), true);
  assert.equal(canRoleAccessTab('demo', 'finance'), false);
  assert.equal(canRoleAccessTab('demo', 'users'), false);
});

test('one-click demo roles exist for owner, admin and staff', () => {
  for (const role of ['owner', 'admin', 'staff']) {
    assert.equal(isDemoRole(role), true, `${role} should be selectable`);
    assert.ok(DEMO_ROLE_PROFILES[role].name, `${role} needs a display name`);
    assert.ok(DEMO_ROLE_PROFILES[role].label, `${role} needs a display label`);
  }
  assert.equal(isDemoRole('constructor'), false);
  assert.equal(isDemoRole('unknown'), false);
});

test('demo role shortcuts keep the normal role permissions', () => {
  assert.equal(canRoleAccessTab('owner', 'payroll'), true);
  assert.equal(canRoleAccessTab('admin', 'payroll'), false);
  assert.equal(canRoleAccessTab('staff', 'finance'), false);
  assert.equal(canRoleAccessTab('staff', 'booking'), true);
});

test('public demo credentials only select the synthetic demo login', () => {
  assert.equal(isPublicDemoLogin(PUBLIC_DEMO_CREDENTIALS.email, PUBLIC_DEMO_CREDENTIALS.password), true);
  assert.equal(isPublicDemoLogin(` ${PUBLIC_DEMO_CREDENTIALS.email.toUpperCase()} `, PUBLIC_DEMO_CREDENTIALS.password), true);
  assert.equal(isPublicDemoLogin(PUBLIC_DEMO_CREDENTIALS.email, 'incorrect-password'), false);
  assert.equal(isPublicDemoLogin('owner@pusalon.co.id', PUBLIC_DEMO_CREDENTIALS.password), false);
});

test('demo analytics fixture is synthetic and does not rely on browser storage', () => {
  const events = createDemoVisitEvents({ days: 3, now: Date.UTC(2026, 11, 16, 12) });
  assert.ok(events.length > 0);
  assert.ok(events.every((event) => event.demo === true));
  assert.ok(events.some((event) => event.tab === 'payroll'));
});

test('all public demo fixtures are synthetic and contain no contact or account fields', () => {
  const data = createDemoData();
  const forbiddenKeys = new Set(['phone', 'email', 'address', 'password', 'customerPhone']);
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object') return;
    for (const [key, nested] of Object.entries(value)) {
      assert.equal(forbiddenKeys.has(key), false, `unexpected public field: ${key}`);
      visit(nested);
    }
  };
  visit(data);
  assert.ok(data.transactions.length > 0);
  assert.ok(data.services.length > 0);
  assert.ok(data.payrollRecords.length > 0);
  assert.equal(data.sheetsConfig.webhookUrl, '');
  assert.equal(data.sheetsConfig.autoSync, false);
  assert.ok(data.appointments.every((appointment) => appointment.code && Number.isFinite(appointment.totalAmount)));
  assert.ok(data.appointments.every((appointment) => appointment.customerName.includes('Contoh') || appointment.customerName.includes('Sampel')));
});
