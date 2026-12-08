// Gera o conjunto de PARIDADE JS×Kotlin do Geocoder: índice .rgeo2 sintético determinístico + respostas do JS (referência).
// Uso: node tests/gerar-golden-geocoder.cjs   → android-teste/app/src/test/resources/geocoder/{indice.rgeo2,golden.json}
'use strict';
const fs = require('node:fs'), path = require('node:path'), G = require('../js/geocoder/radian-geocoder.js'), IC = require('../js/geocoder/indice-compacto.js');
let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const bases = ['Harmonia', 'Augusta', 'Rebouças', 'Paulista', 'Consolação', 'Faria Lima', 'Cardeal Arcoverde', 'Teodoro Sampaio', 'Fradique Coutinho', 'Oscar Freire', 'Henrique Schaumann', 'Mateus Grou', 'Capote Valente', 'Ferreira de Araujo', 'Cunha Gago', 'Pedroso de Moraes', 'Jaguaribe', 'Doutor Arnaldo', 'Joao Moura', 'Joao Mourao', 'Sao Gualter', 'Santa Isabel', 'Santo Amaro', 'Vergueiro', 'Domingos de Moraes', 'Brigadeiro Luis Antonio', 'Nove de Julho', 'Sete de Abril', 'Doze de Outubro', 'Marechal Deodoro', 'Coronel Melo Oliveira', 'Professor Alfonso Bovero', 'Padre Joao Manuel', 'Engenheiro Heitor Penteado', 'Pio XI', 'Dos Pinheiros', 'Das Flores', 'Da Paz', 'Sumare', 'Ibirapuera', 'Itapeva', 'Vila Nova Conceicao', 'Tabapua', 'Funchal', 'Gomes de Carvalho', 'Bandeirantes', 'Guarani', 'Tupi', 'Piratininga', 'Cerro Cora', 'Wizard', 'Zequinha de Abreu'];
const tipos = ['Rua', 'Avenida', 'Travessa', 'Alameda', 'Rua', 'Rua'], bairrosNome = ['Pinheiros', 'Vila Madalena', 'Moema', 'Itaim Bibi', 'Butantã', 'Santana', 'Mooca'];
const pontos = [], ruas = [];
bases.forEach((b, i) => {
  const nome = tipos[i % tipos.length] + ' ' + b, ncl = (i % 4 === 0) ? 2 : 1, cls = [];
  for (let c = 0; c < ncl; c++) { const lat0 = -23.55 + (rnd() - 0.5) * 0.12 + c * 0.07, lon0 = -46.67 + (rnd() - 0.5) * 0.12 + c * 0.05, bairro = bairrosNome[(i + c * 3) % bairrosNome.length], cep0 = 1000000 + ri(0, 80000) * 10 + 5000; // ~7 km entre trechos homônimos
    cls.push({ lat0, lon0, bairro, cep0 }); const passo = 6 + ri(0, 6), n = ri(14, 40);
    for (let k = 0; k < n; k++) { const num = 10 + k * (2 + (k % 2 ? 0 : 0)) * 2 + (rnd() < 0.2 ? 1 : 0) * 0, lado = k % 2 ? 1 : -1; pontos.push({ rua: nome, numero: num + (lado === 1 ? 1 : 0), lat: lat0 + k * 0.00009 * 1 + lado * 0.00002, lon: lon0 + k * 0.00005, cep: String(cep0 + Math.floor(k / 12) * 10).padStart(8, '0'), bairro, fonte: 'sintético' }); } }
  ruas.push({ nome, cls });
});
// agrupa por nucleo como o importador (ordenado por bairro, número)
const bairros = [...new Set(pontos.map(p => p.bairro))], mapa = new Map();
for (const p of pontos) { const n = G.normalizarLogradouro(p.rua); let g = mapa.get(n.nucleo); if (!g) mapa.set(n.nucleo, g = { nome: p.rua, nucleo: n.nucleo, tipo: n.tipo || '', pontos: [] }); g.pontos.push({ b: bairros.indexOf(p.bairro), num: p.numero, la: Math.round(p.lat * 1e6), lo: Math.round(p.lon * 1e6), cep: +p.cep }); }
const grupos = [...mapa.values()]; grupos.forEach(g => g.pontos.sort((a, b) => a.b - b.b || a.num - b.num));
const bin = IC.serializar(grupos, bairros, 'sintético (teste de paridade)'), idx = IC.abrir(bin); idx.municipio = 'São Paulo';
const erro = t => { if (t.length < 5) return t; const i = 1 + ri(0, t.length - 3); return t.slice(0, i) + t.slice(i + 1); }, troca = t => { if (t.length < 5) return t; const i = 1 + ri(0, t.length - 4); return t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2); };
const casos = [], add = (linha, opc) => casos.push({ linha, opc: opc || {} });
const reg = { lat: -23.55, lon: -46.67 };
for (const r of ruas) { const c = r.cls[0], base = pontos.filter(p => p.rua === r.nome && p.bairro === c.bairro), p = base[ri(0, base.length - 1)], cep = p.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  add(`${r.nome}, ${p.numero}`); add(`${r.nome}, ${p.numero} - ${c.bairro}`); add(`${r.nome}, ${p.numero}, ${cep}`); add(`${r.nome}, ${p.numero}`, { regiao: reg });
  add(`${erro(r.nome)}, ${p.numero}`); add(`${troca(r.nome)}, ${p.numero}, ${c.bairro}`); add(r.nome); add(`${r.nome}, ${p.numero + 3}`); add(`${r.nome}, ${p.numero + 1}`); add(`${r.nome}, ${p.numero}, 99999-000`); add(`${r.nome} ${p.numero + 100000 > 0 ? 9999 : 1}`);
  add(`${r.nome.replace(/^Rua/, 'R.').replace(/^Avenida/, 'Av.').replace(/^Travessa/, 'Tv.').replace(/^Alameda/, 'Al.')}, ${p.numero}`); add(`${r.nome}, s/n`); add(`${r.nome}, ${p.numero}`, { cidade: 'Sao Paulo' }); add(`${r.nome}, ${p.numero}`, { cidade: 'Santo André' }); }
['', '   ', 'xyz', '12345', 'Rua', 'Rua Inexistente Total, 10', 'Av Paulista 1000', 'avenida paulista, 1000 - bela vista', 'R Dr Arnaldo 100', 'Rua Joao Mour, 50', 'Rua Jaoo Moura, 20', 'RuaHarmonia, 40', 'Av. Brig. Luis Antonio, 200', 'Rua 9 de Julho, 100', 'Rua Sao Gualter 50, 05455-000'].forEach(l => add(l)); add('Rua Joao Moura, 50', { regiao: reg }); add('12 Main Street, 90210', { localidade: 'en' }); add('Calle Mayor 5, 28013', { localidade: 'es' }); add('10 rue de la Paix, 75002', { localidade: 'fr' }); add('Via Roma 10, 00100', { localidade: 'it' });
const golden = { municipio: 'São Paulo', casos: casos.map(c => ({ linha: c.linha, opc: c.opc, res: JSON.parse(JSON.stringify(G.geocodificar(idx, c.linha, c.opc))) })),
  norm: casos.map(c => c.linha).concat(['Rua Dr. João da Silva', 'AV. N. S. DA PAZ', 'R. S/N', 'Estr. do M\'Boi Mirim, 100']).filter((v, i, a) => a.indexOf(v) === i).map(l => ({ linha: l, n: G.normalizarLogradouro(l), e: G.interpretarEndereco(l) })) };
const dir = path.join(__dirname, '..', 'android-teste', 'app', 'src', 'test', 'resources', 'geocoder'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'indice.rgeo2'), bin); fs.writeFileSync(path.join(dir, 'golden.json'), JSON.stringify(golden));
const nok = golden.casos.filter(c => c.res.ok).length; console.log(`ruas=${grupos.length} pontos=${pontos.length} casos=${casos.length} ok=${nok} bin=${bin.length}B`, [...new Set(golden.casos.map(c => c.res.motivo || 'ok'))].join(','));
