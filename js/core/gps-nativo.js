/* Pipeline do GPS nativo: recebe fixes do serviço em primeiro plano (Android.iniciarGpsNativo), filtra, suaviza (Kalman),
 * "gruda" na via quando confiável e entrega aos consumidores no formato de navigator.geolocation. Puro (testável em Node). */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianGps = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const M_LAT = 110540;
  function criar(opc) {
    const o = Object.assign({ accMax: 60, accRuim: 120, silencioMaxMs: 10000, snapMax: 25, velMinSnap: 1.5, prazoSnapMs: 800 }, opc || {});
    let est = null, ultimoBom = 0, projetando = false; // est: {lat,lon,var(m²),t}
    function filtrar(fix, agora) {
      const acc = fix.acc > 0 ? fix.acc : 50;
      const bom = acc <= o.accMax || (agora - ultimoBom > o.silencioMaxMs && acc <= o.accRuim);
      if (!bom) return null; ultimoBom = agora;
      const kx = 111320 * Math.cos(fix.lat * Math.PI / 180);
      if (!est) { est = { lat: fix.lat, lon: fix.lon, v: acc * acc, t: fix.ts }; return { lat: fix.lat, lon: fix.lon, acc, spd: fix.spd, brg: fix.brg, ts: fix.ts, suave: false }; }
      const salto = Math.hypot((fix.lat - est.lat) * M_LAT, (fix.lon - est.lon) * kx), dtS = (fix.ts - est.t) / 1000;
      if (salto > Math.max(150, 4 * acc + (fix.spd > 0 ? fix.spd : 0) * Math.max(dtS, 1) * 2) || dtS > 30) { est = { lat: fix.lat, lon: fix.lon, v: acc * acc, t: fix.ts }; return { lat: fix.lat, lon: fix.lon, acc, spd: fix.spd, brg: fix.brg, ts: fix.ts, suave: false }; } // salto/lacuna grande: recomeça (não arrasta)
      const dt = Math.max(0, (fix.ts - est.t) / 1000), q = Math.pow(Math.max(fix.spd > 0 ? fix.spd : 0, 1) * 0.5, 2) * dt + 0.5 * dt; // ruído de processo cresce com a velocidade
      const v = est.v + q, K = v / (v + acc * acc); // ganho de Kalman (mesmo ganho p/ lat e lon)
      est = { lat: est.lat + K * (fix.lat - est.lat), lon: est.lon + K * (fix.lon - est.lon), v: (1 - K) * v, t: fix.ts };
      return { lat: est.lat, lon: est.lon, acc: Math.sqrt(est.v), spd: fix.spd, brg: fix.brg, ts: fix.ts, suave: true };
    }
    // projeta: async (lat,lon,raio,rumo)→{lat,lon,distM,nome,rumoVia}|null  (Engine, se houver malha aberta)
    async function processar(fix, agora, projetar) {
      const f = filtrar(fix, agora || Date.now()); if (!f) return null;
      // O ajuste à via é um enfeite: nunca pode segurar a posição. Com a tela bloqueada o motor pode demorar a responder
      // (as posições paravam de chegar e o desvio não era percebido). Passou do prazo, ou há um ajuste pendente: segue sem ajuste.
      if (projetar && !projetando && f.acc <= 30 && f.spd >= o.velMinSnap) {
        let prazo = null;
        try {
          projetando = true;
          const pedido = Promise.resolve(projetar(f.lat, f.lon, o.snapMax, f.brg)).catch(() => null).then(r => { projetando = false; return r; });
          const p = await Promise.race([pedido, new Promise(ok => { prazo = setTimeout(() => ok(null), o.prazoSnapMs); })]);
          if (p) return Object.assign({}, f, { lat: p.lat, lon: p.lon, via: p.nome, noMapa: true, rumoVia: p.rumoVia });
        } catch (_) { projetando = false; } finally { if (prazo !== null) clearTimeout(prazo); }
      }
      return f;
    }
    function aoFormatoGeolocation(f) { return { coords: { latitude: f.lat, longitude: f.lon, accuracy: f.acc, altitude: null, altitudeAccuracy: null, heading: f.brg >= 0 ? f.brg : (f.rumoVia ?? null), speed: f.spd >= 0 ? f.spd : null }, timestamp: f.ts, radian: { via: f.via || '', noMapa: !!f.noMapa } }; }
    return { filtrar, processar, aoFormatoGeolocation, reset: () => { est = null; ultimoBom = 0; projetando = false; } };
  }
  return Object.freeze({ criar });
});
