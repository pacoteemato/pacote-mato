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

// --- Login com Google: o plugin precisa que a MainActivity trate o retorno da tela do Google ---
const pastaJava = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'java');
const achar = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? achar(path.join(dir, d.name)) : [path.join(dir, d.name)]);
const mainActivity = achar(pastaJava).find(f => f.endsWith('MainActivity.java'));
if (!mainActivity) throw new Error('MainActivity.java não encontrada.');
const pacote = /package\s+([\w.]+);/.exec(fs.readFileSync(mainActivity, 'utf8'))[1];
fs.writeFileSync(mainActivity, `package ${pacote};

import android.content.Intent;
import android.util.Log;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {
    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN && requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");
            if (pluginHandle == null) { Log.i("PacoteEMato", "SocialLogin indisponivel"); return; }
            Plugin plugin = pluginHandle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) { Log.i("PacoteEMato", "Plugin SocialLogin invalido"); return; }
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    // Exigido pelo plugin: confirma que a MainActivity foi ajustada.
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}
`);
console.log('MainActivity ajustada para o login Google.');

// --- Assinatura fixa de teste: o SHA-1 não muda entre builds (necessário para o login Google) ---
const gradle = path.resolve(__dirname, '..', 'android', 'app', 'build.gradle');
let g = fs.readFileSync(gradle, 'utf8');
if (!g.includes('apk/debug.keystore')) {
  g = g.replace(/android\s*\{/, `android {
    signingConfigs {
        debug {
            storeFile file('../../apk/debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }`);
  fs.writeFileSync(gradle, g);
  console.log('build.gradle: assinatura fixa de teste aplicada.');
}

// --- androidx.browser 1.9 exige API 36 / AGP 8.9; fixa a 1.8.0, compatível com o projeto atual ---
if (!g.includes("androidx.browser:browser:1.8.0")) {
  g = fs.readFileSync(gradle, 'utf8') + `
configurations.all {
    resolutionStrategy {
        force 'androidx.browser:browser:1.8.0'
    }
}
`;
  fs.writeFileSync(gradle, g);
  console.log('build.gradle: androidx.browser fixado em 1.8.0.');
}
