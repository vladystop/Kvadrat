const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const www = path.join(root, 'www');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const item of fs.readdirSync(src)) {
      copyRecursive(path.join(src, item), path.join(dest, item));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

if (fs.existsSync(www)) {
  fs.rmSync(www, { recursive: true, force: true });
}
fs.mkdirSync(www, { recursive: true });

['index.html', 'manifest.json', 'sw.js'].forEach((file) => {
  copyRecursive(path.join(root, file), path.join(www, file));
});
['css', 'js', 'icons'].forEach((dir) => {
  copyRecursive(path.join(root, dir), path.join(www, dir));
});

console.log('[prepare-www] Web assets copied to ./www');
