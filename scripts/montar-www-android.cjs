'use strict';
// Monta o conteúdo web que vai DENTRO do APK de teste (assets/www): copia o app, baixa UMA vez as bibliotecas de CDN para um cache local
// e reescreve as referências para que o app abra sem internet e sem depender do site. Não altera os arquivos originais do repositório.
// Uso: node scripts/montar-www-android.cjs <pasta-destino www> <pasta-cache-vendor>
const fs = require('node:fs'), path = require('node:path');
const raiz = path.resolve(__dirname, '..'), [destino, cache] = process.argv.slice(2).map(p => path.resolve(p)); if (!destino || !cache) { console.error('uso: <destino> <cache>'); process.exit(1); }
const VENDOR = [ // [url, arquivo local, licença]
  ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js', 'pdf.min.js', 'Apache-2.0'], ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js', 'pdf.worker.min.js', 'Apache-2.0'],
  ['https://unpkg.com/html5-qrcode', 'html5-qrcode.min.js', 'Apache-2.0', 'https://unpkg.com/html5-qrcode@2.3.9/html5-qrcode.min.js'], ['https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js', 'qrcode.min.js', 'MIT'],
  ['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js', 'xlsx.full.min.js', 'Apache-2.0'], ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'jspdf.umd.min.js', 'MIT'],
  ['https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js', 'firebase-app-compat.js', 'Apache-2.0'], ['https://www.gstatic.com/firebasejs/9.22.1/firebase-auth-compat.js', 'firebase-auth-compat.js', 'Apache-2.0'],
  ['https://www.gstatic.com/firebasejs/9.22.1/firebase-firestore-compat.js', 'firebase-firestore-compat.js', 'Apache-2.0'],
  ['https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.js', 'maplibre-gl.js', 'BSD-3-Clause'], ['https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.css', 'maplibre-gl.css', 'BSD-3-Clause']];
const EXCLUIR = new Set(['relatorios-brasil', 'relatorios-estados', 'entrega-apk', '.claude', '.git', 'node_modules', 'dados-osm', 'docs', 'tests', 'scripts', 'cloudflare', 'android-teste', '.github', 'admin', 'saida', 'saida-loja', 'benchmarks']);
const copiar = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const n of fs.readdirSync(a)) { if ((EXCLUIR.has(n) || /^relatorios/.test(n)) && a === raiz) continue; const x = path.join(a, n), y = path.join(b, n), s = fs.statSync(x); if (s.isDirectory()) copiar(x, y); else fs.copyFileSync(x, y); } };
(async () => {
  fs.mkdirSync(cache, { recursive: true }); fs.rmSync(destino, { recursive: true, force: true }); copiar(raiz, destino);
  const vend = path.join(destino, 'vendor'); fs.mkdirSync(vend, { recursive: true });
  for (const [url, arq, , fixa] of VENDOR) { const c = path.join(cache, arq); if (!fs.existsSync(c) || fs.statSync(c).size < 1000) { const r = await fetch(fixa || url, { redirect: 'follow' }); if (!r.ok) throw new Error(url + ' → ' + r.status); fs.writeFileSync(c, Buffer.from(await r.arrayBuffer())); console.log('baixado', arq, fs.statSync(c).size); } fs.copyFileSync(c, path.join(vend, arq)); }
  const mapa = Object.fromEntries(VENDOR.map(([u, a]) => [u, 'vendor/' + a]));
  const troca = (txt) => { for (const [u, l] of Object.entries(mapa)) txt = txt.split(u).join(l); return txt; };
  let html = troca(fs.readFileSync(path.join(destino, 'index.html'), 'utf8'));
  html = html.replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, '').replace(/<link[^>]*(cdnjs\.cloudflare\.com|unpkg\.com|www\.gstatic\.com)[^>]*rel="preconnect"[^>]*>\s*/g, '');
  // Carga sob demanda (ver radian-teste/lazy-libs.js): tira do início as bibliotecas que só servem a importar/exportar/QR
  for (const arq of ['pdf.min.js', 'html5-qrcode.min.js', 'qrcode.min.js', 'xlsx.full.min.js', 'jspdf.umd.min.js']) html = html.replace(new RegExp(String.raw`\s*<script[^>]*vendor/` + arq.split('.').join(String.raw`\.`) + String.raw`[^>]*></script>`), '');
  html = html.replace('<head>', '<head>\n<script src="radian-teste/lazy-libs.js"></script>');
  fs.mkdirSync(path.join(destino, 'radian-teste'), { recursive: true }); fs.copyFileSync(path.join(raiz, 'android-teste', 'radian-teste', 'lazy-libs.js'), path.join(destino, 'radian-teste', 'lazy-libs.js'));
  html = html.replace('</body>', '<script src="radian-teste/radian-android-teste.js"></script>\n</body>'); fs.writeFileSync(path.join(destino, 'index.html'), html);
  if (process.env.RADIAN_SO_BIPAGEM === '1') { // variante só-bipagem (ver radian-teste/so-bipagem.js)
    fs.copyFileSync(path.join(raiz, 'android-teste', 'radian-teste', 'so-bipagem.js'), (fs.mkdirSync(path.join(destino, 'radian-teste'), { recursive: true }), path.join(destino, 'radian-teste', 'so-bipagem.js')));
    if (process.env.RADIAN_PRODUCAO === '1') { // versão da loja: sem botão de teste e com o endereço do servidor de assinatura
      const sb = path.join(destino, 'radian-teste', 'so-bipagem.js'); let t = fs.readFileSync(sb, 'utf8');
      t = t.replace('const MODO_TESTE = true;', 'const MODO_TESTE = false;').replace("const ASSINATURA_URL = '';", 'const ASSINATURA_URL = ' + JSON.stringify(process.env.RADIAN_ASSINATURA_URL || '') + ';');
      if (t.includes('MODO_TESTE = true')) throw new Error('MODO_TESTE nao foi desligado'); fs.writeFileSync(sb, t); }
    const ix = path.join(destino, 'index.html'); // sai tudo que a bipagem não usa (mapa, rota, navegação, GPS, motor local): abre mais rápido e não pede localização
    const fora = /\s*<(script|link)[^>]*(maplibre-gl|js\/geocoder\/|js\/mapa\/|js\/roteirizacao\/|js\/navegacao\/|js\/exportacao\/|js\/partilhas\/|js\/diagnosticos\/|diagnostico-sessao|js\/historico\/historico-rotas|js\/bipagem\/operacoes-pacotes|location-onboarding|radian-android-teste|css\/(mapa|navegacao|roteirizacao|operacoes-pacotes|partilhar-paradas)\.css)[^>]*>(<\/script>)?/g;
    fs.writeFileSync(ix, fs.readFileSync(ix, 'utf8').replace(fora, '').replace('</body>', '<script src="radian-teste/so-bipagem.js"></script>\n</body>')); }
  const js = (d) => { for (const n of fs.readdirSync(d)) { const x = path.join(d, n); if (fs.statSync(x).isDirectory()) js(x); else if (/\.js$/.test(n)) { const t = fs.readFileSync(x, 'utf8'), t2 = troca(t); if (t !== t2) { fs.writeFileSync(x, t2); console.log('reescrito', path.relative(destino, x)); } } } }; js(path.join(destino, 'js'));
  { const ap = path.join(destino, 'js', 'app.js'); let s = fs.readFileSync(ap, 'utf8'); const k = 'pdfjsLib.GlobalWorkerOptions.workerSrc ='; if (s.includes(k)) { s = s.split(k).join('window.__pdfWorkerSrc ='); fs.writeFileSync(ap, s); } } // PDF.js só carrega quando usado (lazy-libs.js ajusta o worker)
  fs.copyFileSync(path.join(raiz, 'android-teste', 'radian-teste', 'radian-android-teste.js'), (fs.mkdirSync(path.join(destino, 'radian-teste'), { recursive: true }), path.join(destino, 'radian-teste', 'radian-android-teste.js')));
  for (const f of ['radian-teste.html']) fs.copyFileSync(path.join(raiz, 'android-teste', 'radian-teste', f), path.join(destino, 'radian-teste', f));
  fs.cpSync(path.join(raiz, 'android-teste', 'radian-teste', 'fontes'), path.join(destino, 'radian-teste', 'fontes'), { recursive: true });
  const mod = path.join(destino, 'radian-teste', 'mod'); fs.mkdirSync(mod, { recursive: true });
  for (const f of ['js/engine/radian-engine.js', 'js/engine/engine-worker.js', 'js/engine/manobras.js', 'js/mapa/mvt-vias.js', 'js/mapa/rtiles.js', 'js/core/gps-nativo.js', 'js/geocoder/locales.js', 'js/geocoder/radian-geocoder.js', 'js/geocoder/indice-compacto.js', 'js/maps/radian-maps.js', 'js/core/perfil-dispositivo.js', 'js/core/diagnostico.js']) fs.copyFileSync(path.join(raiz, f), path.join(mod, path.basename(f)));
  if (process.env.RADIAN_SO_BIPAGEM === '1') { // app só de bipagem: APAGA os arquivos que ele não usa (antes só saíam da página, mas iam dentro do app)
    const lixo = ['vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'js/geocoder', 'js/mapa', 'js/roteirizacao', 'js/navegacao', 'js/exportacao', 'js/partilhas', 'js/diagnosticos', 'js/engine', 'js/maps',
      'radian-teste/mod', 'radian-teste/fontes', 'radian-teste/radian-android-teste.js', 'radian-teste/radian-teste.html',
      'css/mapa.css', 'css/navegacao.css', 'css/roteirizacao.css', 'css/operacoes-pacotes.css', 'css/partilhar-paradas.css'];
    let livre = 0; const tam = f => { const st = fs.statSync(f); return st.isDirectory() ? fs.readdirSync(f).reduce((t, n) => t + tam(path.join(f, n)), 0) : st.size; };
    for (const rel of lixo) { const f = path.join(destino, rel); if (fs.existsSync(f)) { livre += tam(f); fs.rmSync(f, { recursive: true, force: true }); } }
    for (const d of ['js', 'js/bipagem', 'js/historico', 'js/core']) { const pasta = path.join(destino, d); if (!fs.existsSync(pasta)) continue;
      for (const n of fs.readdirSync(pasta)) if (/^(operacoes-pacotes|historico-rotas|location-onboarding|diagnostico-sessao)/.test(n)) { const f = path.join(pasta, n); livre += tam(f); fs.rmSync(f, { recursive: true, force: true }); } }
    // segurança: a página não pode apontar para nada que foi apagado
    const html = fs.readFileSync(path.join(destino, 'index.html'), 'utf8'), refs = [...html.matchAll(/(?:src|href)="([^"#?]+)/g)].map(m => m[1]).filter(r => !/^(https?:|data:|mailto:|\/\/)/.test(r));
    const faltando = refs.filter(r => !fs.existsSync(path.join(destino, decodeURIComponent(r))));
    if (faltando.length) throw new Error('index.html aponta para arquivos apagados: ' + faltando.join(', '));
    console.log('só bipagem: ' + (livre / 1048576).toFixed(1) + ' MB de arquivos sem uso removidos');
  }
  console.log('www montado em', destino);
})().catch(e => { console.error(e); process.exit(1); });
