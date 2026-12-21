import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'mobile-dist');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run "npm run build" first.');
  process.exit(1);
}

const mobileHtml = path.join(distDir, 'mobile.html');
if (!fs.existsSync(mobileHtml)) {
  console.error('dist/mobile.html not found.');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

fs.cpSync(distDir, outDir, { recursive: true });

// Promote mobile.html to index.html inside mobile-dist so Android APK boots directly into the mobile app
fs.copyFileSync(mobileHtml, path.join(outDir, 'index.html'));
fs.rmSync(path.join(outDir, 'mobile.html'), { force: true });

// Remove desktop-only manifest/SW references issues: keep mobile-sw.js safe or omit inside APK
const swInOut = path.join(outDir, 'mobile-sw.js');
if (fs.existsSync(swInOut)) {
  fs.rmSync(swInOut, { force: true });
}

console.log('Prepared mobile-dist/ for Android APK (index.html <- dist/mobile.html).');
