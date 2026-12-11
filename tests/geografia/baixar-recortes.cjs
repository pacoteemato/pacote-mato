'use strict';
// Gera os recortes de teste (uma vez, à mão): quadrados pequenos do OpenStreetMap em várias regiões do mundo.
// Os arquivos ficam no repositório para o GitHub Actions NÃO consultar servidores públicos a cada execução.
// Uma consulta por local, em sequência e com pausa, como pede a política do Overpass.
// Dados © contribuidores do OpenStreetMap (ODbL). Uso: node tests/geografia/baixar-recortes.cjs [id...]
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const LOCAIS = require('./locais.json');
const pasta = path.join(__dirname, 'dados');
const TAGS = ['highway', 'oneway', 'name', 'ref', 'maxspeed', 'access', 'motor_vehicle', 'motorcycle', 'junction', 'area', 'toll'];
const espera = ms => new Promise(r => setTimeout(r, ms));

async function consultar(q) {
  for (let t = 1; t <= 4; t++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'RadianGeoTest/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }).catch(e => ({ ok: false, status: e.message }));
    if (r.ok) return r.json();
    console.log('  tentativa', t, 'falhou:', r.status); await espera(20000 * t);
  }
  throw new Error('sem resposta');
}

(async () => {
  fs.mkdirSync(pasta, { recursive: true });
  const pedidos = process.argv.slice(2);
  for (const l of LOCAIS) {
    const arq = path.join(pasta, l.id + '.json.gz');
    if (pedidos.length ? !pedidos.includes(l.id) : fs.existsSync(arq)) continue;
    const m = l.meio || 0.006, bb = `${l.lat - m},${l.lon - m},${l.lat + m},${l.lon + m}`;
    try {
      const j = await consultar(`[out:json][timeout:90][bbox:${bb}];(way["highway"];relation["type"="restriction"];);(._;>;);out body;nwr["addr:housenumber"]["addr:street"];out center tags 400;`);
      const nos = new Map(), vias = [], restr = [], end = [];
      for (const e of j.elements) {
        const t = e.tags || {};
        if (t['addr:housenumber'] && t['addr:street']) { const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la != null) end.push([t['addr:street'], t['addr:housenumber'], la, lo, t['addr:postcode'] || '', t['addr:city'] || '']); }
        if (e.type === 'node' && e.lat != null) nos.set(e.id, [e.lat, e.lon]);
        else if (e.type === 'way' && t.highway && e.nodes) vias.push([e.id, Object.fromEntries(TAGS.filter(k => t[k] !== undefined).map(k => [k, t[k]])), e.nodes]);
        else if (e.type === 'relation' && t.type === 'restriction') restr.push([e.id, { restriction: t.restriction || '', except: t.except || '' }, e.members.map(x => [x.type, x.ref, x.role])]);
      }
      const usados = new Set(vias.flatMap(v => v[2]));
      const saida = { id: l.id, nos: [...nos].filter(([id]) => usados.has(id)).map(([id, [a, o]]) => [id, a, o]), vias, restr, end };
      if (!saida.vias.length) throw new Error('recorte sem ruas');
      fs.writeFileSync(arq, zlib.gzipSync(JSON.stringify(saida), { level: 9 }));
      console.log(l.id, 'vias', vias.length, 'enderecos', end.length, 'kB', Math.round(fs.statSync(arq).size / 1024));
    } catch (e) { console.log(l.id, 'ERRO', e.message); }
    await espera(5000);
  }
})();
