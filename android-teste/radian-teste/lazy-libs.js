/* Radian Teste — carregamento sob demanda de bibliotecas pesadas (só no APK; o site não muda).
 * XLSX, jsPDF, PDF.js, QRCode e leitor de QR só são lidas do pacote do app quando o código as usa pela primeira vez
 * (leitura síncrona de arquivo LOCAL do APK: sem rede). Firebase e MapLibre continuam no início: o login e o mapa precisam deles. */
(function () {
  'use strict';
  // Isolamento (só no APK de teste): o servidor de rotas de PRODUÇÃO nem chega a ser chamado. O bloqueio nativo
  // (MainActivity) continua; aqui a recusa acontece antes de o navegador criar o pedido ou a sua verificação prévia.
  const PRODUCAO = /^https?:\/\/holy-frog-272c\.joaovitor250p\.workers\.dev([/:?#]|$)/i, buscar = window.fetch;
  if (buscar) window.fetch = function (alvo, opcoes) {
    if (PRODUCAO.test(String((alvo && alvo.url) || alvo))) return Promise.reject(new TypeError('Failed to fetch (produção bloqueada no Radian Teste)'));
    return buscar.call(this, alvo, opcoes);
  };
  const LIBS = { XLSX: 'vendor/xlsx.full.min.js', jspdf: 'vendor/jspdf.umd.min.js', pdfjsLib: 'vendor/pdf.min.js', QRCode: 'vendor/qrcode.min.js', Html5Qrcode: 'vendor/html5-qrcode.min.js' };
  const carregados = new Set(); window.__radianLibs = { tempos: {}, carregados: () => [...carregados] };
  function carregar(arq) { const x = new XMLHttpRequest(); x.open('GET', arq, false); x.send(); if (x.status !== 200 && x.status !== 0) throw new Error('lib ' + arq + ' → ' + x.status); return x.responseText; }
  for (const [nome, arq] of Object.entries(LIBS)) {
    let busy = false;
    Object.defineProperty(window, nome, { configurable: true, enumerable: false,
      get() { if (busy) return undefined; busy = true; const t = performance.now();
        try { delete window[nome]; (0, eval)(carregar(arq) + '\n//# sourceURL=' + arq); carregados.add(nome); window.__radianLibs.tempos[nome] = Math.round(performance.now() - t);
          if (nome === 'pdfjsLib' && window.pdfjsLib && pdfjsLib.GlobalWorkerOptions) pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
        } catch (e) { console.error('lazy-libs', nome, e); } finally { busy = false; }
        return window[nome]; },
      set(v) { delete window[nome]; window[nome] = v; } });
  }
})();
