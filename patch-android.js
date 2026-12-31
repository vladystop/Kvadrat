const fs = require('fs');
const path = require('path');

const manifestPath = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  console.warn('[patch-android] AndroidManifest.xml not found, skipping:', manifestPath);
  process.exit(0);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS'
];

const features = [
  { name: 'android.hardware.camera', required: 'false' },
  { name: 'android.hardware.location.gps', required: 'false' }
];

const insertions = [];
for (const perm of permissions) {
  if (!xml.includes(perm)) {
    insertions.push(`    <uses-permission android:name="${perm}" />`);
  }
}
for (const feat of features) {
  if (!xml.includes(feat.name)) {
    insertions.push(`    <uses-feature android:name="${feat.name}" android:required="${feat.required}" />`);
  }
}

if (insertions.length > 0) {
  xml = xml.replace('</manifest>', insertions.join('\n') + '\n</manifest>');
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('[patch-android] Added', insertions.length, 'entries to AndroidManifest.xml');
} else {
  console.log('[patch-android] All permissions already present.');
}
