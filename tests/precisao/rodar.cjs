'use strict';
// Precisão do ponto: em que rua o ponto cai? Simulação com ruas REAIS do OpenStreetMap (3 cidades): sorteia um ponto sobre uma rua com nome (verdade),
// afasta como faria um geocodificador/GPS ruim (0, 15, 30, 50 m, direção aleatória) e confere a rua escolhida.
// Compara: (A) rua mais próxima, como era; (B) avaliarPonto sem nome (acusa dúvida); (C) avaliarPonto com o nome da rua do endereço; (D) nome ERRADO (deve acusar).
// Limite: a verdade é a rua do próprio mapa; não mede erros do mapa (rua que falta/nome desatualizado) nem endereços reais com número.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), E = require('../../js/engine/radian-engine.js');
const CIDADES = [['sp', 'São Paulo (Tatuapé)'], ['curitiba', 'Curitiba (centro)'], ['recife', 'Recife (centro)']], RUIDOS = [0, 15, 30, 50], N = +(process.env.N || 400);
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(rua|avenida|av|travessa|alameda|estrada|rodovia|praca|largo|beco|viela|de|da|do|das|dos)\b/g, ' ').replace(/\s+/g, ' ').trim();
const linhas = [];
for (const [id, nomeCidade] of CIDADES) {
  const g = E.abrirGrafo(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../otimizacao/dados', id + '.rgraph.gz')))), motor = E.criarMotorDeGrafo(g);
  const lat = i => g.lat[i] / 1e7, lon = i => g.lon[i] / 1e7, nomeDe = e => g.nomes[g.eNome[e]] || '';
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, cand = [];
  for (let e = 0; e < g.eDe.length; e++) if (g.forte[g.eDe[e]] && g.forte[g.ePara[e]] && nomeDe(e) && g.eLen[e] >= 30 && g.eLen[e] <= 250) cand.push(e);
  const verdades = []; for (let k = 0; k < N; k++) { const e = cand[Math.floor(rnd() * cand.length)], a = g.eDe[e], b = g.ePara[e], t = 0.2 + rnd() * 0.6; verdades.push({ lat: lat(a) + (lat(b) - lat(a)) * t, lon: lon(a) + (lon(b) - lon(a)) * t, nome: nomeDe(e) }); }
  const outroNome = verdades.map((v, k) => { for (let s = 1; s < 50; s++) { const w = verdades[(k + s * 7) % verdades.length]; if (norm(w.nome) !== norm(v.nome)) return w.nome; } return 'Rua Inexistente Zzz'; });
  for (const ruido of RUIDOS) {
    const r = { A: 0, B: 0, Bdup: 0, Bmedia_baixa_certa: 0, Berrada: 0, Berrada_avisada: 0, C: 0, Cerrada_avisada: 0, D_acusou: 0, distErroM: 0 };
    verdades.forEach((v, k) => {
      const ang = rnd() * 2 * Math.PI, la = v.lat + Math.sin(ang) * ruido / 110540, lo = v.lon + Math.cos(ang) * ruido / (111320 * Math.cos(v.lat * Math.PI / 180)), certo = x => norm(x) === norm(v.nome);
      const A = motor.projetar(la, lo, 120); if (A && certo(A.nome)) r.A++;
      const B = motor.avaliarPonto(la, lo, {}); if (certo(B.rua)) { r.B++; if (B.qualidade !== 'alta') r.Bmedia_baixa_certa++; } else { r.Berrada++; if (B.qualidade !== 'alta') r.Berrada_avisada++; }
      const C = motor.avaliarPonto(la, lo, { nome: v.nome }); if (certo(C.rua) && C.qualidade !== 'baixa') { r.C++; r.distErroM += Math.hypot((C.lat - v.lat) * 110540, (C.lon - v.lon) * 111320 * Math.cos(v.lat * Math.PI / 180)); } else r.Cerrada_avisada += C.qualidade !== 'alta' ? 1 : 0;
      const D = motor.avaliarPonto(la, lo, { nome: outroNome[k] }); if (D.qualidade !== 'alta') r.D_acusou++;
    });
    const p = x => (100 * x / N).toFixed(1) + '%';
    linhas.push({ cidade: nomeCidade, ruido, n: N, A_mais_proxima: p(r.A), B_sem_nome_certa: p(r.B), B_errada: r.Berrada, B_errada_avisada: r.Berrada_avisada, B_certa_mas_duvida: r.Bmedia_baixa_certa, C_com_nome_certa: p(r.C), C_erro_medio_m: r.C ? +(r.distErroM / r.C).toFixed(1) : null, D_nome_errado_acusado: p(r.D_acusou) });
  }
}
const md = ['| Cidade | Desvio | Rua mais próxima (antes) | Sem nome: certa | Sem nome: erradas / avisadas | Com nome: certa | Nome errado: acusado |', '|---|---|---|---|---|---|---|'];
for (const l of linhas) md.push(`| ${l.cidade} | ${l.ruido} m | ${l.A_mais_proxima} | ${l.B_sem_nome_certa} | ${l.B_errada} / ${l.B_errada_avisada} | ${l.C_com_nome_certa} | ${l.D_nome_errado_acusado} |`);
console.log(md.join('\n')); fs.mkdirSync(path.resolve(__dirname, '../../relatorios'), { recursive: true });
fs.writeFileSync(path.resolve(__dirname, '../../relatorios/precisao.md'), md.join('\n') + '\n'); fs.writeFileSync(path.resolve(__dirname, '../../relatorios/precisao.json'), JSON.stringify(linhas, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Precisão do ponto\n\n' + md.join('\n') + '\n');
