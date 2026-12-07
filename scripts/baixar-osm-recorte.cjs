'use strict';
// Baixa UM recorte pequeno do OpenStreetMap (ruas + restrições de conversão) via Overpass API, para a prova de conceito
// do Radian Engine. Uso: node scripts/baixar-osm-recorte.cjs <sul> <oeste> <norte> <leste> <saida.json>
// Boa-fé: uma única consulta, área pequena (<~10 km²). NÃO use para baixar regiões grandes nem em produção:
// para isso use extratos da Geofabrik. Dados © contribuidores do OpenStreetMap (ODbL) — atribuição obrigatória.
const fs = require('node:fs');
const [s, w, n, e, saida] = process.argv.slice(2);
if (![s, w, n, e, saida].every(Boolean)) { console.error('uso: <sul> <oeste> <norte> <leste> <saida.json>'); process.exit(1); }
const area = Math.abs((n - s) * 111) * Math.abs((e - w) * 102); if (area > 20) { console.error('área grande demais (' + area.toFixed(1) + ' km²); limite 20 km²'); process.exit(1); }
const q = `[out:json][timeout:60];(way["highway"](${s},${w},${n},${e});relation["type"="restriction"](${s},${w},${n},${e}););(._;>;);out body;`;
fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'RadianEngine-PoC/0.1', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) })
  .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(t => { fs.writeFileSync(saida, t); console.log('ok', (t.length / 1048576).toFixed(1) + ' MB'); }).catch(err => { console.error(err.message); process.exit(1); });
