const fs = require('fs');
const path = require('path');

const root = __dirname;
const www = path.join(root, 'www');

if (fs.existsSync(www)) {
  fs.rmSync(www, { recursive: true, force: true });
}
fs.mkdirSync(www, { recursive: true });

const files = [
  'index.html',
  'manifest.json',
  'sw.js',
  'styles.css',
  'data.js',
  'db.js',
  'alerts.js',
  'parser.js',
  'charts.js',
  'excel.js',
  'app.js',
  'icon-192.png',
  'icon-512.png',
  'icon.svg'
];

let copied = 0;
for (const file of files) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) {
    throw new Error(`[prepare-www] Missing required file: ${file}`);
  }
  fs.copyFileSync(src, path.join(www, file));
  copied++;
}

console.log(`[prepare-www] Copied ${copied} flat web assets to ./www`);
