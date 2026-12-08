'use strict';
// Servidor HTTP local (SÓ para testes na sua rede Wi-Fi) que entrega pacotes regionais ao app "Radian Teste", com suporte a Range (pausar/retomar).
// Uso: node scripts/servir-mapas-teste.cjs <pasta-com-pacotes> [porta]
// A pasta deve ter um catalogo.json (gerado por scripts/gerar-manifesto-mapas.cjs). Nada sai da sua rede; nenhum serviço externo é usado.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const dir = path.resolve(process.argv[2] || '.'), porta = +(process.argv[3] || 8765);
http.createServer((req, res) => {
  const f = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname)); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Range'); res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length'); res.setHeader('Accept-Ranges', 'bytes');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end('nao encontrado'); }
  const tam = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], tam - 1) : tam - 1; res.writeHead(206, { 'Content-Range': `bytes ${a}-${b}/${tam}`, 'Content-Length': b - a + 1, 'Content-Type': 'application/octet-stream' }); fs.createReadStream(f, { start: a, end: b }).pipe(res); }
  else { res.writeHead(200, { 'Content-Length': tam, 'Content-Type': f.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }
}).listen(porta, '0.0.0.0', () => { console.log('Servindo', dir, 'na porta', porta);
  const priv = a => /^(192.168.|10.|172.(1[6-9]|2d|3[01]).)/.test(a); const todos = []; for (const [n, l] of Object.entries(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal) todos.push({ n, a: i.address });
  const certos = todos.filter(x => priv(x.a)), url = a => 'http://' + a + ':' + porta + '/catalogo.json';
  console.log('');
  console.log('  ===== NO CELULAR, no app Radian Teste (painel R > campo do catalogo), digite: =====');
  for (const x of (certos.length ? certos : todos)) console.log('     ' + url(x.a) + '    [' + x.n + ']');
  if (certos.length > 1) console.log('  (varias redes: use a do seu Wi-Fi; normalmente comeca com 192.168)');
  if (certos.length) { try { require('node:child_process').spawnSync('clip', { input: url(certos[0].a) }); console.log('  O primeiro endereco ja foi copiado (Ctrl+V).'); } catch (_) {} }
  console.log('  emulador: http://10.0.2.2:' + porta + '/catalogo.json');
  console.log('  Deixe esta janela aberta durante o teste; feche para parar o servidor.'); });
