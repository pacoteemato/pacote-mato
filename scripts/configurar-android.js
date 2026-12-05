'use strict';
// Ajusta o projeto Android gerado: permissões (GPS, câmera, internet) e orientação.
const fs = require('node:fs');
const path = require('node:path');
const manifest = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
let xml = fs.readFileSync(manifest, 'utf8');
const permissoes = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.CAMERA',
  'android.permission.VIBRATE'
];
const linhas = permissoes.filter(p => !xml.includes(p)).map(p => `    <uses-permission android:name="${p}" />`).join('\n');
const recursos = ['android.hardware.camera', 'android.hardware.location.gps']
  .filter(r => !xml.includes(r)).map(r => `    <uses-feature android:name="${r}" android:required="false" />`).join('\n');
xml = xml.replace('</manifest>', `${linhas}\n${recursos}\n</manifest>`);
if (!xml.includes('screenOrientation')) xml = xml.replace('<activity', '<activity android:screenOrientation="portrait"');
fs.writeFileSync(manifest, xml);
console.log('AndroidManifest ajustado.');
