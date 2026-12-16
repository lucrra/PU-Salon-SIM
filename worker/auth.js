const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 100000;

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromHex = (value) => {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) throw new Error('Invalid salt');
  return Uint8Array.from(value.match(/.{2}/g), (byte) => parseInt(byte, 16));
};

const constantTimeEqual = (left, right) => {
  const a = encoder.encode(String(left));
  const b = encoder.encode(String(right));
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    difference |= (a[i % (a.length || 1)] || 0) ^ (b[i % (b.length || 1)] || 0);
  }
  return difference === 0;
};

export const AUTH_DDL = [
  `CREATE TABLE IF NOT EXISTS auth_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'staff')),
    staff_id TEXT,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    token_version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS auth_login_attempts (
    email TEXT PRIMARY KEY COLLATE NOCASE,
    failures INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_single_active_owner
    ON auth_users(role) WHERE role = 'owner' AND is_active = 1`
];

export const isValidEmail = (email) =>
  typeof email === 'string' &&
  email.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export const validatePassword = (password) =>
  typeof password === 'string' && password.length >= 12 && password.length <= 128;

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return {
    salt: Array.from(salt, (byte) => byte.toString(16).padStart(2, '0')).join(''),
    hash: toBase64Url(bits)
  };
}

export async function verifyPassword(password, saltHex, expectedHash) {
  try {
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: fromHex(saltHex), iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' },
      key,
      256
    );
    return constantTimeEqual(toBase64Url(bits), expectedHash);
  } catch {
    return false;
  }
}

export const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  staffId: user.staff_id || null
});

export const isManager = (session) => session?.role === 'owner' || session?.role === 'admin';
export const isOwner = (session) => session?.role === 'owner';

export function filterStateForUser(state, user) {
  if (user?.role === 'staff') {
    const staff = user.staff_id
      ? state.staff?.filter((member) => member.id === user.staff_id) || []
      : [];
    const appointments = (state.appointments || [])
      .filter((appointment) => appointment.staffId === user.staff_id)
      .map((appointment) => ({
        ...appointment,
        customerId: null,
        customerPhone: '',
        notes: ''
      }));
    return {
      staff,
      services: state.services || [],
      appointments
    };
  }
  if (user?.role === 'admin') {
    const safeState = { ...state };
    delete safeState.finances;
    return safeState;
  }
  if (user?.role === 'owner') return state;
  return {};
}

export function canAccessApi(session, method, pathname) {
  if (!session || !['owner', 'admin', 'staff'].includes(session.role)) return false;
  if (pathname === '/api/auth/me' && method === 'GET') return true;
  if (pathname === '/api/auth/password' && method === 'PUT') return true;
  if (pathname === '/api/auth/users' || pathname.startsWith('/api/auth/users/')) return isOwner(session);
  if (pathname === '/api/auth/audit' && method === 'GET') return isManager(session);
  if (pathname === '/api/state' && method === 'GET') return true;
  if (pathname === '/api/state/bulk' && method === 'POST') return isManager(session);
  if (pathname === '/api/state/reset' && method === 'POST') return isOwner(session);
  if (pathname.startsWith('/api/state/') && method === 'PUT') {
    if (!isManager(session)) return false;
    return pathname !== '/api/state/finances' || isOwner(session);
  }
  if (
    pathname === '/api/pos/checkout' ||
    pathname.startsWith('/api/stock/')
  ) return isManager(session);
  if (pathname === '/api/appointments' && method === 'POST') return true;
  if (pathname.startsWith('/api/appointments/') && method === 'PATCH') return true;
  return false;
}

export const constantTimeSecretEqual = constantTimeEqual;
