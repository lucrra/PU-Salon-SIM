import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoData } from '../src/data/demoData.js';
import { canRoleAccessTab, isPublicDemoLogin, PUBLIC_DEMO_CREDENTIALS } from '../src/utils/authSecurity.js';
import { createDemoVisitEvents } from '../src/utils/visitAnalytics.js';

test('public demo can access every application module', () => {
  const tabs = [
    'dashboard', 'analytics', 'finance', 'payroll', 'booking', 'pricelist',
    'pos', 'crm', 'inventory', 'procurement', 'scm', 'users'
  ];
  for (const tab of tabs) {
    assert.equal(canRoleAccessTab('demo', tab), true, `demo should access ${tab}`);
  }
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
