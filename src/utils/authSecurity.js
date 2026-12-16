/**
 * Utilitas keamanan autentikasi & hashing password sisi klien.
 * Menggunakan Web Crypto SHA-256 dengan salt per-akun (fallback deterministik bila non-secure context).
 */

export const generateSalt = () => {
  const arr = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
};

export const hashPassword = async (password, salt) => {
  const input = `${salt}:${String(password || '')}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback FNV-1a 64-bit hex jika dijalankan di HTTP non-localhost
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
};

export const ROLE_ALLOWED_TABS = {
  owner: ['dashboard', 'analytics', 'finance', 'payroll', 'booking', 'pricelist', 'pos', 'crm', 'inventory', 'procurement', 'scm', 'users'],
  admin: ['dashboard', 'analytics', 'booking', 'pricelist', 'pos', 'crm', 'inventory', 'procurement', 'scm', 'users'],
  staff: ['dashboard', 'booking', 'pricelist']
};

export const PUBLIC_DEMO_CREDENTIALS = {
  email: 'demo@pusalon.co.id',
  password: 'demo-publik-01'
};

// Profil untuk masuk sekali klik sebagai peran tertentu tanpa membuat akun.
// Seluruhnya memakai data simulasi (mode demo publik), bukan akun server.
export const DEMO_ROLE_PROFILES = {
  owner: { id: 'public-demo-owner', email: 'owner-demo@pusalon.co.id', name: 'Owner Demo', label: 'Owner' },
  admin: { id: 'public-demo-admin', email: 'admin-demo@pusalon.co.id', name: 'Admin Demo', label: 'Admin' },
  staff: { id: 'public-demo-staff', email: 'staff-demo@pusalon.co.id', name: 'Staf Demo', label: 'Staf' }
};

export const isDemoRole = (role) => Object.hasOwn(DEMO_ROLE_PROFILES, role);

export const isPublicDemoLogin = (email, password) =>
  String(email || '').trim().toLowerCase() === PUBLIC_DEMO_CREDENTIALS.email &&
  password === PUBLIC_DEMO_CREDENTIALS.password;

export const canRoleAccessTab = (role, tabId) => {
  const allowed = ROLE_ALLOWED_TABS[role] || ROLE_ALLOWED_TABS.staff;
  return allowed.includes(tabId);
};
