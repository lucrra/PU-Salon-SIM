import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoData } from '../src/data/demoData.js';
import { canRoleAccessTab, isPublicDemoLogin, PUBLIC_DEMO_CREDENTIALS } from '../src/utils/authSecurity.js';

test('public demo is limited to dashboard and read-only price list', () => {
  assert.equal(canRoleAccessTab('demo', 'dashboard'), true);
  assert.equal(canRoleAccessTab('demo', 'pricelist'), true);
  for (const tab of ['booking', 'pos', 'crm', 'inventory', 'finance', 'users', 'scm']) {
    assert.equal(canRoleAccessTab('demo', tab), false);
  }
});

test('public demo credentials only select the synthetic demo login', () => {
  assert.equal(isPublicDemoLogin(PUBLIC_DEMO_CREDENTIALS.email, PUBLIC_DEMO_CREDENTIALS.password), true);
  assert.equal(isPublicDemoLogin(` ${PUBLIC_DEMO_CREDENTIALS.email.toUpperCase()} `, PUBLIC_DEMO_CREDENTIALS.password), true);
  assert.equal(isPublicDemoLogin(PUBLIC_DEMO_CREDENTIALS.email, 'incorrect-password'), false);
  assert.equal(isPublicDemoLogin('owner@pusalon.co.id', PUBLIC_DEMO_CREDENTIALS.password), false);
});

test('public demo data is synthetic and contains no contact or account fields', () => {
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
  assert.ok(data.appointments.every((appointment) => appointment.customerName.includes('Contoh') || appointment.customerName.includes('Sampel')));
});
