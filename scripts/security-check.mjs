/**
 * Pemindai secret sederhana untuk mencegah API key / kredensial
 * tidak sengaja ter-commit. Jalankan: npm run security:check
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const SCAN_DIRS = ['src', 'scripts', 'worker'];
const SCAN_FILES = ['index.html', 'vite.config.js', 'vercel.json', '.env.example'];
const TEXT_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.json', '.html', '.css', '.md', '.env', '.example']);

const PATTERNS = [
  { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z_-]{20,}/g },
  { name: 'Stripe Secret Key', regex: /sk_live_[0-9A-Za-z]{10,}/g },
  { name: 'OpenAI/API Secret Key', regex: /sk-[A-Za-z0-9_-]{20,}/g },
  { name: 'GitHub Token', regex: /gh[pousr]_[A-Za-z0-9]{30,}/g },
  { name: 'Slack Token', regex: /xox[baprs]-[0-9A-Za-z-]{10,}/g },
  { name: 'Private Key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Database URL with credentials', regex: /(?:postgres(?:ql)?|mongodb(?:\+srv)?):\/\/[^'"\s]+:[^'"\s]+@/g },
  { name: 'Slack Webhook', regex: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/]+/g },
  {
    name: 'Hardcoded credential',
    regex: /(?:api[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token)\s*[:=]\s*['"][^'"]{16,}['"]/gi,
  },
];

const findings = [];
const rel = (path) => relative(ROOT, path).replace(/\\/g, '/');

const scanFile = (path) => {
  let content;
  try {
    content = readFileSync(path, 'utf8');
  } catch {
    return;
  }
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    PATTERNS.forEach(({ name, regex }) => {
      regex.lastIndex = 0;
      if (regex.test(line)) {
        const preview = line.trim().replace(/(['"])[^'"]{8,}\1/g, '$1***$1').slice(0, 120);
        findings.push({ file: rel(path), line: index + 1, name, preview });
      }
    });
  });
};

const walk = (dir) => {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  entries.forEach((entry) => {
    const full = join(dir, entry);
    let info;
    try {
      info = statSync(full);
    } catch {
      return;
    }
    if (info.isDirectory()) {
      if (['node_modules', 'dist', 'dist-ssr', '.git'].includes(entry)) return;
      walk(full);
    } else if (TEXT_EXT.has(extname(entry)) || entry.startsWith('.env')) {
      scanFile(full);
    }
  });
};

SCAN_DIRS.forEach((dir) => walk(join(ROOT, dir)));
SCAN_FILES.forEach((file) => scanFile(join(ROOT, file)));

// Pastikan file environment tidak ikut ter-track git.
let gitChecked = false;
try {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
  gitChecked = true;
  tracked
    .filter((file) => /(^|\/)\.env($|\.)/.test(file) && !file.endsWith('.env.example'))
    .forEach((file) => {
      findings.push({
        file,
        line: 0,
        name: 'File environment ter-track git',
        preview: 'Pindahkan nilai rahasia ke backend dan hapus dari riwayat git.',
      });
    });
} catch {
  console.warn('Peringatan: git tidak tersedia, pemeriksaan file .env ter-track dilewati.');
}

if (findings.length > 0) {
  console.error('\n✖ Potensi secret ditemukan:\n');
  findings.forEach((f) => {
    const where = f.line ? `${f.file}:${f.line}` : f.file;
    console.error(`  [${f.name}] ${where}`);
    if (f.preview) console.error(`    ${f.preview}`);
  });
  console.error('\nHapus/rotasi secret tersebut, lalu jalankan ulang npm run security:check.\n');
  process.exit(1);
}

console.log('✔ Tidak ada API key atau kredensial ter-hardcode yang terdeteksi.');
if (gitChecked) console.log('✔ Tidak ada file .env yang ter-track git.');
