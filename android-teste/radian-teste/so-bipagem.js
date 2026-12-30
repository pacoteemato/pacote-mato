/* Radian Bipagem: variante do APK só de bipagem. O layout é o do app original (topo, menu, abas, importar PDF, contadores,
 * câmera, histórico e configurações). Aqui só se esconde o que é rota/mapa, abre direto a bipagem e mantém a tela de entrada.
 * Só entra no APK com RADIAN_SO_BIPAGEM=1. */
(function (global) {
  'use strict';
  /* Endereço do servidor de assinatura (cloudflare/radian-assinatura-worker.js). Vazio enquanto ele não for publicado. */
  const ASSINATURA_URL = '';
  /* true: mostra "Entrar sem conta" (APK de teste). Na versão da loja deve ser false. */
  const MODO_TESTE = true;
  const doc = document, $ = id => doc.getElementById(id), LS = global.localStorage;
  const css = doc.createElement('style');
  css.textContent = `
    #moduloRoteirizacao,#moduloInicio,#areaPlanosRenovacao,#rt-fab,.bipagem-close-route,
    #sidebar [data-pemato-nav],.bipagem-tabs,.bipagem-area-head,.sidebar-version{display:none!important}
    #moduloBipagem #boxAviso,#activeRouteBipagemCard{display:none!important}
    #soLogo{display:block;width:100px;height:100px;margin:0 auto 6px;animation:so-gira3d 3.6s cubic-bezier(.2,.8,.2,1) infinite;filter:drop-shadow(0 12px 22px rgba(52,211,153,.55))}
    /* o mesmo movimento 3D da abertura do app (rotate3dBox), repetindo com uma pausa */
    @keyframes so-gira3d{0%{transform:perspective(600px) rotateY(-180deg) scale(.2);opacity:0}33%{transform:perspective(600px) rotateY(30deg) scale(1.15);opacity:1}50%{transform:perspective(600px) rotateY(-10deg) scale(.95)}66%,92%{transform:perspective(600px) rotateY(0) scale(1);opacity:1}100%{transform:perspective(600px) rotateY(180deg) scale(.2);opacity:0}}

    /* Câmera fixa: a tela não rola e o cartão do pacote tem altura reservada, então nada desce quando se bipa */
    /* nada de rolar a tela: só libera enquanto o teclado está aberto no campo do código */
    html:has(body.so-trava:not(.so-digitando)),body.so-trava:not(.so-digitando){overflow:hidden!important;overscroll-behavior:none}
    body.so-trava:not(.so-digitando){height:100dvh!important}
    body.so-digitando #areaExecucao{padding-bottom:50vh} /* espaço para o campo do código subir acima do teclado */
    body.so-trava #bipagemScannerView,body.so-trava #elCameraViewport,body.so-trava #reader{touch-action:none}
    body:not(.so-cam) #soLogo{display:none}
    /* tela de boas-vindas antes de carregar a rota */
    #pdfLoadingScreen:not(.error) #soAjuda{display:none!important}
    #soBoasVindas{text-align:center;padding:4px 2px 0}
    body.so-cam #soBoasVindas{display:none}
    #soBoasVindas img{width:92px;height:92px;display:block;margin:0 auto 2px;filter:drop-shadow(0 12px 22px rgba(5,128,58,.28))}
    #soBoasVindas h1{margin:0;font:900 1.4rem system-ui,Roboto,sans-serif;letter-spacing:.26em;color:#05803a!important;text-indent:.26em}
    #soBoasVindas p{margin:4px auto 14px;max-width:270px;color:#5c6f64;font:500 .92rem/1.4 system-ui,Roboto,sans-serif}
    .so-passos{display:grid;gap:8px;text-align:left;margin-bottom:14px}
    .so-passo{display:flex;align-items:center;gap:14px;background:#f4faf6;border:1px solid #dcebe2;border-radius:14px;padding:9px 12px}
    .so-passo i{flex:none;width:32px;height:32px;border-radius:10px;background:#05803a;color:#fff;display:flex;align-items:center;justify-content:center;font:900 1rem system-ui,Roboto,sans-serif;font-style:normal}
    .so-passo b{display:block;font:800 .92rem system-ui,Roboto,sans-serif;color:#10241a}
    .so-passo span{display:block;font:500 .78rem system-ui,Roboto,sans-serif;color:#5c6f64;margin-top:1px}
    body.so-cam .bipagem-area-head,body.so-cam .hero-banner{display:none!important}
    body.so-cam #soLogo{width:64px;height:64px;margin:0 auto 2px}
    body.so-cam #cardResult{display:none!important;height:128px;padding:8px 12px!important;overflow:hidden;margin-bottom:8px!important;box-sizing:border-box}
    body.so-cam #cardResult.so-visto{display:block!important}
    body.so-cam #cardResult.so-visto ~ #soEspera,body:not(.so-cam) #soEspera{display:none}
    body.so-cam #cardResult .stop-number{font-size:2rem!important;line-height:1.1!important;margin:0!important}
    body.so-cam #cardResult .stop-address{font-size:.9rem!important;margin:2px 0!important}
    body.so-cam #cardResult .stop-package-id{font-size:.72rem!important;margin:0!important}
    body.so-cam #cardResult .route-focus-card{margin-top:4px!important;padding:5px 8px!important}
    body.so-cam #cardResult{position:relative}
    /* parada múltipla: um aviso só, na própria linha de progresso (sem mudar cor nem layout do cartão) */
    #cardResult.so-multi .route-focus-title{font-size:.78rem!important;line-height:1!important;font-weight:900!important;letter-spacing:.04em!important;color:#10241a!important}
    #cardResult.so-multi #progressoParadaContador{font-size:.95rem!important;font-weight:900!important;line-height:1!important}
    #soEspera{height:128px;margin-bottom:8px;border:1.5px dashed #bfe0cd;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#05803a;font:800 .9rem system-ui,Roboto,sans-serif;background:#f6fbf8}
    /* leitura no sol e com luva: número escuro, botões altos, letra maior */
    #cardResult:not(.error-state) .stop-number{color:#05803a!important}
    #cardResult .stop-address,#cardResult .stop-package-id{color:#10241a!important}
    #elMetricsBoard .metric-val,#elMetricsBoard .metric-val *{color:#05803a!important}#elMetricsBoard .metric-cell:first-child .metric-val,#elMetricsBoard .metric-cell:first-child .metric-val *{color:#10241a!important}
    #cardResult #progressoParadaContador{color:#05803a!important}#cardResult .route-focus-title,#cardResult #progressoParadaTexto{color:#40524a!important}
    body.so-cam .cam-overlay-btn{transform:none!important;min-width:48px!important;min-height:48px!important}
    #sidebar .sidebar-close{width:48px!important;min-width:48px!important;height:48px!important;font-size:28px!important;color:#10241a!important}
    #sidebar .sidebar-support{display:none!important}
    #soSemCod{display:block;width:100%;margin:0 0 10px;padding:12px 14px;border:1.5px solid #f3dfb3;border-radius:14px;background:#fff7e6;color:#6b4d0c;font:700 .85rem/1.4 system-ui,Roboto,sans-serif;text-align:left}
    #soEntrar .so-pe{margin:14px 0 0;text-align:center;font:600 .85rem/1.5 system-ui,Roboto,sans-serif;color:#5c6f64}
    #soEntrar .so-pe button{min-height:44px;padding:8px 10px;border:0;background:none;color:#05803a;font:700 .88rem system-ui,Roboto,sans-serif;text-decoration:underline}
    #soPolit{position:fixed;inset:0;z-index:2147483080;display:flex;flex-direction:column;background:#fff;color:#10241a;font-family:system-ui,Roboto,sans-serif}
    #soPolit header{flex:none;display:flex;align-items:center;justify-content:space-between;padding:max(10px,env(safe-area-inset-top)) 12px 10px 18px;border-bottom:1px solid #dcebe2;font:800 1rem system-ui,Roboto,sans-serif}
    #soPolit header button{width:48px;height:48px;border:0;border-radius:50%;background:#f1f6f3;color:#10241a;font-size:26px}
    #soPolit article{flex:1;overflow-y:auto;padding:14px 18px 40px;font:500 .92rem/1.55 system-ui,Roboto,sans-serif}#soPolit h1{font-size:1.2rem}#soPolit h2{font-size:1.02rem;color:#05803a;margin:18px 0 6px}#soPolit p,#soPolit ul{margin:0 0 10px}#soPolit ul{padding-left:20px}
    #soCfg .so-lk{display:block;width:100%;min-height:48px;margin-top:10px;border:1.5px solid #bfe0cd;border-radius:14px;background:#fff;color:#05803a;font:800 .88rem system-ui,Roboto,sans-serif}
    #soEspera small{color:#5c6f64;font-weight:600;font-size:.74rem}
    /* contadores iguais */
    #elMetricsBoard{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:0!important;padding:10px 0!important}
    #elMetricsBoard .metric-cell{display:flex!important;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:4px 6px!important;min-width:0}
    #elMetricsBoard .metric-cell+.metric-cell{border-left:1px solid #e1eee6}
    #elMetricsBoard .metric-val{font-size:1.45rem!important;line-height:1.15!important;white-space:nowrap}
    #elMetricsBoard .metric-lbl{font-size:.75rem!important;letter-spacing:0;color:#40524a!important;margin-top:2px!important;white-space:nowrap}
    /* barra de ações: discreta, só texto pequeno com ícone */
    #toolbarRotaAtiva{display:flex!important;justify-content:space-between;align-items:center;gap:8px!important;margin:0 0 6px!important;padding:0 2px}
    #toolbarRotaAtiva[style*="display: none"],#toolbarRotaAtiva[style*="display:none"]{display:none!important}
    #toolbarRotaAtiva .toolbar-rota-btn{display:inline-flex;align-items:center;gap:5px;min-height:48px!important;height:48px;width:auto!important;flex:none;padding:0 10px!important;border:0!important;border-radius:10px!important;background:transparent!important;box-shadow:none!important;color:#40524a!important;font:700 .85rem system-ui,Roboto,sans-serif!important;white-space:nowrap}
    #toolbarRotaAtiva .toolbar-rota-btn:active{background:#eef5f0!important}
    #toolbarRotaAtiva .toolbar-rota-btn svg{width:15px;height:15px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    body.so-cam #elCameraViewport{height:var(--so-h,320px)!important;margin-bottom:8px!important;overflow:hidden;position:relative}
    body.so-cam #reader{height:100%!important;border:0!important}
    body.so-cam #reader video{width:100%!important;height:100%!important;object-fit:cover!important}
    body.so-cam #reader__scan_region{height:100%!important}
    /* lista de paradas: abas e cartões todos iguais */
    #modalVisualizarRota .segmented-btn{min-height:40px!important;border-radius:12px!important;border:0!important;background:#eef4f0!important;color:#4a5f53!important;font:700 .78rem system-ui,Roboto,sans-serif!important;box-shadow:none!important;padding:0 8px!important}
    #modalVisualizarRota .segmented-btn.active{background:#05803a!important;color:#fff!important}
    #modalVisualizarRota .segmented-btn span{color:inherit!important}
    #listaParadasModal{display:flex!important;flex-direction:column;gap:10px}
    #listaParadasModal .parada-box-pro{margin:0!important;padding:14px!important;height:114px;box-sizing:border-box;border:1.5px solid #dcebe2!important;border-radius:14px!important;background:#fff!important;box-shadow:none!important;display:flex;flex-direction:column;justify-content:center;gap:5px}
    #listaParadasModal .parada-box-pro.so-ok{background:#f0faf4!important;border-color:#05803a!important}
    .so-top{display:flex;align-items:center;gap:8px}.so-top b{font:900 .86rem system-ui,Roboto,sans-serif;color:var(--text-main);letter-spacing:.01em;white-space:nowrap}
    .so-top code{flex:1;min-width:0;font:600 .7rem ui-monospace,Consolas,monospace;color:#6b7f73;overflow:hidden;text-overflow:ellipsis}
    .so-chk{flex:none;width:24px;height:24px;border-radius:50%;border:2px solid #c3d6cb;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:.78rem}
    .so-ok .so-chk{background:#05803a;border-color:#05803a}
    .so-end{font:600 .92rem system-ui,Roboto,sans-serif;color:var(--text-main)}
    .so-grupo{display:flex;flex-direction:column;gap:8px;border:2px solid #05803a;border-radius:20px;padding:8px 8px 2px;background:#f2f9f5;margin:0 0 14px}
    .so-grupo .parada-box-pro{margin:0!important}.so-grupo{padding-bottom:8px}
    .so-gh{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:2px 6px 8px;font-family:system-ui,Roboto,sans-serif}
    .so-gh b{font-weight:900;font-size:.78rem;letter-spacing:.05em;color:#05803a}.so-gh span{font-weight:700;font-size:.78rem;color:#2c4036}
    .so-unica{margin:0 0 14px}.so-unica .parada-box-pro{margin:0!important}
    .bipagem-history-open{display:block;width:100%;margin-top:10px;padding:11px;border:0;border-radius:12px;background:#05803a;color:#fff;font:800 .86rem system-ui,Roboto,sans-serif}
    .bipagem-history-open:disabled{opacity:.6}
    .so-junto{align-self:flex-start;background:#fff3d6;color:#8a5a00;border-radius:8px;padding:3px 9px;font:700 .72rem system-ui,Roboto,sans-serif}
    .so-seta{display:flex;flex-direction:column;align-items:center;line-height:1;margin:-6px 0;color:#05803a!important}
    .so-seta i{display:block;width:3px;height:8px;background:#05803a!important;border-radius:2px}.so-seta b{font-size:1.15rem;font-weight:900;color:#05803a!important;-webkit-text-fill-color:#05803a!important}
    .so-plano{margin:18px auto 0;max-width:300px;border:1.5px solid #bfe0cd;border-radius:18px;padding:16px 18px;text-align:left;background:#f6fbf8}
    .so-plano .so-pt{font:800 .8rem system-ui,Roboto,sans-serif;letter-spacing:.08em;color:#05803a}
    .so-preco{margin:4px 0 8px;color:#10241a}.so-preco b{font:900 2rem system-ui,Roboto,sans-serif}.so-preco span{font:600 .95rem system-ui,Roboto,sans-serif;color:#5c6f64}
    .so-plano ul{list-style:none;margin:0;padding:0;font:500 .86rem/1.9 system-ui,Roboto,sans-serif;color:#2c4036}.so-plano li:before{content:'✓';color:#05803a;font-weight:900;margin-right:8px}
    .so-legal{margin:14px auto 0;max-width:310px;font:500 .72rem/1.5 system-ui,Roboto,sans-serif;color:#6b7f73;text-align:center}
    /* o login antigo (WhatsApp + senha) não existe mais no Radian */
    #telaBloqueio{display:none!important}
    /* conta no topo da tela principal (no lugar do selo "Acesso Ativo") */
    #diasRestantes{display:none!important}
    .so-av{position:relative;flex:0 0 auto;width:34px;height:34px;border-radius:50%;overflow:hidden;background:#05803a;color:#fff;display:flex;align-items:center;justify-content:center;font:800 .95rem system-ui,Roboto,sans-serif}
    .so-av span{color:#fff!important;position:relative}
    .so-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1}
    .so-av img + span{visibility:hidden}
    #soPainel{position:fixed;inset:0;z-index:2147483200;background:#f4f8f5;overflow-y:auto;font-family:system-ui,Roboto,sans-serif;color:#10241a}
    #soPainel .so-pn{max-width:560px;margin:0 auto;padding:0 14px 40px}
    #soPainel .so-pt{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;padding:16px 2px 12px;background:#f4f8f5;font-size:1.1rem}
    #soPainel .so-pt button{width:38px;height:38px;border-radius:50%;border:0;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.12);font-size:1.4rem;line-height:1}
    #soPainel .so-pg{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
    #soPainel .so-pc{background:#fff;border:1px solid #dcebe2;border-radius:14px;padding:12px 8px;text-align:center}
    #soPainel .so-pc b{display:block;font:900 1.5rem/1.1 system-ui,Roboto,sans-serif}
    #soPainel .so-pc span{display:block;margin-top:4px;font:600 .66rem/1.2 system-ui,Roboto,sans-serif;color:#5c6f64}
    #soPainel .so-pc.so-ok b{color:#05803a}#soPainel .so-pc.so-ruim b{color:#b3261e}
    #soPainel h4{margin:20px 0 8px;font:800 .95rem system-ui,Roboto,sans-serif}
    #soPainel .so-pl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
    #soPainel .so-pl li{background:#fff;border:1px solid #dcebe2;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px;font:500 .8rem/1.35 system-ui,Roboto,sans-serif}
    #soPainel .so-l1{display:flex;justify-content:space-between;gap:8px;align-items:center}#soPainel .so-l1 b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #soPainel .so-st{flex:none;font:800 .66rem system-ui,Roboto,sans-serif;background:#eef7f1;color:#05803a;border-radius:999px;padding:3px 8px}
    #soPainel small{color:#5c6f64;font-size:.72rem}#soPainel small.so-vm{color:#b3261e;font-weight:700}
    #soPainel em{font-style:normal;color:#5c6f64;font-size:.7rem}
    #soPainel .so-av-cancelou b,#soPainel .so-av-venceu b{color:#b3261e}#soPainel .so-av-assinou b{color:#05803a}
    #soPainel input{width:100%;box-sizing:border-box;margin:0 0 8px;padding:11px 12px;border:1px solid #cfe0d5;border-radius:12px;font:500 .9rem system-ui,Roboto,sans-serif}
    #soPainel .so-pvazio{color:#5c6f64;font:500 .8rem system-ui,Roboto,sans-serif;text-align:center;margin:14px 0}
    #soPainel .so-cort{display:flex;flex-direction:column;gap:8px;background:#fff;border:1px solid #dcebe2;border-radius:12px;padding:12px;margin-bottom:8px}
    #soPainel .so-cort select{padding:11px 12px;border:1px solid #cfe0d5;border-radius:12px;font:500 .9rem system-ui,Roboto,sans-serif;background:#fff}
    #soPainel .so-cort button,#soPainel .so-rm{border:0;border-radius:12px;background:#05803a;color:#fff;font:800 .9rem system-ui,Roboto,sans-serif;padding:12px}
    #soPainel .so-rm{background:#fdecea;color:#b3261e;padding:6px 10px;font-size:.72rem;border-radius:999px}
    #soPainel .so-abas{display:flex;gap:6px;overflow-x:auto;margin:0 0 8px}
    #soPainel .so-abas button{flex:none;border:1px solid #cfe0d5;background:#fff;color:#2c4036;border-radius:999px;padding:7px 12px;font:700 .74rem system-ui,Roboto,sans-serif}
    #soPainel .so-abas button.on{background:#05803a;border-color:#05803a;color:#fff}
    #soPainel textarea{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #cfe0d5;border-radius:12px;font:500 .9rem system-ui,Roboto,sans-serif;resize:vertical}
    #soPainel .so-clk{cursor:pointer;-webkit-tap-highlight-color:transparent;transition:box-shadow .15s,border-color .15s}
    #soPainel .so-clk:active{transform:scale(.98)}#soPainel .so-clk.on{border-color:#05803a;box-shadow:0 0 0 2px #bfe0cd}
    #soPainel .so-filtro{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#eef7f1;border:1px solid #bfe0cd;border-radius:12px;padding:8px 12px;margin:0 0 8px;font:600 .8rem system-ui,Roboto,sans-serif;color:#10241a}
    #soPainel .so-filtro[hidden]{display:none}
    #soPainel .so-filtro button{border:0;background:#05803a;color:#fff;border-radius:999px;padding:6px 12px;font:800 .72rem system-ui,Roboto,sans-serif}
    #soPainel li.so-cli{cursor:pointer;position:relative}#soPainel li.so-cli.aberto{border-color:#05803a}
    #soPainel li.so-cli .so-l1 b::after{content:'';display:inline-block;width:7px;height:7px;margin-left:8px;border-right:2px solid #8aa496;border-bottom:2px solid #8aa496;transform:rotate(45deg) translateY(-3px);transition:transform .15s}
    #soPainel li.so-cli.aberto .so-l1 b::after{transform:rotate(-135deg) translateY(-1px)}
    #soPainel .so-det{margin:6px 0 2px;padding:8px;background:#f6fbf8;border-radius:10px}
    #soPainel .so-tb{width:100%;border-collapse:collapse;font:600 .74rem system-ui,Roboto,sans-serif;color:#10241a}
    #soPainel .so-tb th{text-align:left;color:#5c6f64;font-weight:800;padding:4px 6px;border-bottom:1px solid #dcebe2}#soPainel .so-tb td{padding:5px 6px;border-bottom:1px solid #eef5f0}
    #soPainel .so-acoes{display:flex;gap:8px;margin-top:6px}
    #soPainel .so-ac{border:1px solid #f0c9c5;background:#fff;color:#b3261e;border-radius:999px;font:700 .72rem system-ui,Roboto,sans-serif;padding:7px 12px}
    #soPainel .so-lb{font:700 .8rem system-ui,Roboto,sans-serif;color:#5c6f64;margin:2px 0 -4px}#soPainel .so-atalhos{display:flex;flex-wrap:wrap;gap:6px}#soPainel .so-cort .so-atalhos button{width:auto;flex:1 0 auto;background:#f1f6f3;color:#05803a;border:1px solid #bfe0cd;border-radius:999px;padding:8px 11px;font:700 .78rem system-ui,Roboto,sans-serif;box-shadow:none}#soPainel .so-duplo{display:flex;gap:8px}#soPainel .so-cort .so-duplo button{flex:1;background:#fff;color:#05803a;border:1px solid #bfe0cd;box-shadow:none}#soPainel .so-cort #soCortTirar{color:#b3261e;border-color:#f0c9c5}
    #soPainel .so-acoes{flex-wrap:wrap}#soPainel .so-ac{white-space:nowrap}#soPainel .so-rm.so-mexer{background:#e8f6ed;color:#05803a}
    #soPainel .so-ac.so-ok{border-color:#bfe0cd;color:#05803a}
    #soPainel .so-topo{position:sticky;top:0;z-index:2;background:#f4f8f5;padding-bottom:10px}#soPainel .so-topo .so-pt{position:static}
    #soEnvPdf{display:none;width:100%;box-sizing:border-box;margin:14px 0 0;padding:14px;border:0;border-radius:14px;background:#05803a;color:#fff;font:800 .95rem system-ui,Roboto,sans-serif}#pdfLoadingScreen.error #soEnvPdf{display:block}#soEnvPdf:disabled{background:#e8f6ed;color:#05803a}
    #soVerPdf{position:fixed;inset:0;z-index:2147483300;background:#dfe6e2;display:flex;flex-direction:column;font-family:system-ui,Roboto,sans-serif}
    #soVerPdf .so-vt{display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top)) 12px 12px;background:#fff}#soVerPdf .so-vt b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #soVerPdf button{border:0;border-radius:999px;background:#e8f6ed;color:#05803a;font:800 .9rem system-ui,Roboto,sans-serif;padding:0 16px;height:40px}#soVerPdf .so-vx{width:40px;padding:0;font-size:1.4rem}#soVerPdf button[hidden]{display:none}
    #soVerPdf .so-vp{flex:1;overflow:auto;padding:10px}#soVerPdf canvas{display:block;width:100%;margin:0 0 10px;background:#fff}#soVerPdf p{text-align:center;color:#2c4036;padding:30px 16px}
    #soPainel .so-quadros{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:4px}
    #soPainel .so-q{display:flex;flex-direction:column;align-items:flex-start;text-align:left;min-height:140px;min-width:0;padding:14px;border:1px solid #dcebe2;border-radius:18px;background:#fff;color:#10241a;cursor:pointer;-webkit-tap-highlight-color:transparent}
    #soPainel .so-q:active{transform:scale(.98);border-color:#05803a}
    #soPainel .so-q svg{box-sizing:border-box;width:40px;height:40px;padding:8px;border-radius:12px;background:#e8f6ed;fill:none;stroke:#05803a;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    #soPainel .so-q span{margin-top:10px;font:700 .84rem/1.2 system-ui,Roboto,sans-serif;color:#2c4036}
    #soPainel .so-q b{margin-top:auto;padding-top:6px;font:900 1.45rem/1.1 system-ui,Roboto,sans-serif}
    #soPainel .so-q small{margin-top:3px;font-size:.74rem}
    #soPainel .so-q.so-alerta small{color:#b3261e;font-weight:800}
    #soPainel #soPnV{margin-right:10px}#soPainel #soPnV[hidden]{display:none}#soPainel #soPnT{flex:1}
    #soPainel .so-aba[hidden]{display:none}#soPainel .so-aba h4:first-child{margin-top:8px}
    #soPainel .so-st.s-ruim{background:#fdecea;color:#b3261e}#soPainel .so-st.s-aviso{background:#fff0c4;color:#5f3d00}#soPainel .so-st.s-neutro{background:#edf0ee;color:#40554a}
    #soPainel .so-din{background:#fff;border:1px solid #dcebe2;border-radius:14px;padding:14px;margin-bottom:8px}#soPainel .so-din span{display:block;font:600 .8rem system-ui,Roboto,sans-serif;color:#40554a}#soPainel .so-din b{display:block;font:900 1.9rem/1.2 system-ui,Roboto,sans-serif;color:#05803a}
    #soSheet .so-adm{border:1.5px solid #bfe0cd;background:#eef7f1;color:#05803a;margin-bottom:10px}
    #soChip{display:none;align-items:center;gap:9px;margin-left:auto;max-width:60%;padding:4px 13px 4px 4px;border:1px solid #cfe7d8;border-radius:999px;background:#fff;color:#10241a;text-align:left;box-shadow:0 2px 8px rgba(16,36,26,.08);font-family:system-ui,Roboto,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
    #soChip .so-cn{display:flex;flex-direction:column;min-width:0;line-height:1.15}
    #soChip .so-cn b{font:800 .82rem/1.15 system-ui,Roboto,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #soChip .so-cn small{font:700 .66rem/1.2 system-ui,Roboto,sans-serif;color:#05803a;white-space:nowrap}
    #soSheet{position:fixed;inset:0;z-index:2147483050;display:flex;align-items:flex-end;justify-content:center;background:rgba(16,36,26,.5);font-family:system-ui,Roboto,sans-serif}
    #soSheet .so-sh{width:100%;max-width:440px;background:#fff;color:#10241a;border-radius:26px 26px 0 0;padding:26px 22px calc(18px + env(safe-area-inset-bottom));text-align:center;box-shadow:0 -12px 40px rgba(0,0,0,.25)}
    #soSheet .so-av{width:72px;height:72px;margin:0 auto 10px;font-size:1.8rem;box-shadow:0 0 0 3px #fff,0 4px 14px rgba(5,128,58,.3)}
    #soSheet h3{margin:0;font:900 1.2rem/1.25 system-ui,Roboto,sans-serif}
    #soSheet .so-em{margin:2px 0 12px;color:#5c6f64;font:500 .85rem system-ui,Roboto,sans-serif;word-break:break-all}
    #soSheet .so-pill{display:inline-block;padding:6px 14px;border-radius:999px;background:#eef7f1;border:1px solid #bfe0cd;color:#05803a;font:800 .8rem system-ui,Roboto,sans-serif}
    #soSheet .so-det{margin:12px 6px 18px;color:#5c6f64;font:500 .8rem/1.5 system-ui,Roboto,sans-serif}
    #soSheet button{display:block;width:100%;padding:14px;border-radius:14px;font:800 .95rem system-ui,Roboto,sans-serif;cursor:pointer}
    #soSheet .so-excluir{display:block;width:100%;margin:12px 0 0;padding:6px;border:0;background:none;color:#8a1c14;font:600 .8rem system-ui,Roboto,sans-serif;text-decoration:underline}
    #soSheet .so-sair{border:1.5px solid #e7c4c0;background:#fff;color:#b3261e;margin-bottom:10px}
    #soSheet .so-fechar{border:0;background:#05803a;color:#fff}
    #soConf{position:fixed;inset:0;z-index:2147483400;display:flex;align-items:flex-end;justify-content:center;background:rgba(16,36,26,.55);font-family:system-ui,Roboto,sans-serif;animation:so-cf .18s ease-out}
    #soConf .so-cx{width:100%;max-width:440px;max-height:92vh;overflow-y:auto;box-sizing:border-box;background:#fff;color:#10241a;border-radius:26px 26px 0 0;padding:24px 22px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -12px 40px rgba(0,0,0,.25);animation:so-cs .24s cubic-bezier(.2,.8,.3,1)}
    #soConf .so-ic{width:60px;height:60px;margin:0 auto 12px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#eef7f1;color:#05803a}
    #soConf .so-ic svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    #soConf.so-perigo .so-ic{background:#fdeceb;color:#b3261e}
    #soConf h3{margin:0 0 6px;text-align:center;font:900 1.25rem/1.25 system-ui,Roboto,sans-serif}
    #soConf .so-tx{margin:0 0 14px;text-align:center;color:#5c6f64;font:500 .9rem/1.5 system-ui,Roboto,sans-serif}
    #soConf .so-bl{margin:0 0 10px;padding:12px 14px;border:1px solid #e3ece6;border-radius:16px;background:#f8fbf9}
    #soConf .so-bl b{display:block;margin:0 0 6px;font:800 .82rem system-ui,Roboto,sans-serif}
    #soConf .so-bl ul{margin:0;padding:0 0 0 18px;color:#40524a;font:500 .82rem/1.55 system-ui,Roboto,sans-serif}
    #soConf .so-nt{margin:0 0 14px;padding:11px 14px;border-radius:16px;background:#fff7e6;border:1px solid #f3dfb3;color:#6b4d0c;font:600 .82rem/1.5 system-ui,Roboto,sans-serif}
    #soConf button{display:block;width:100%;padding:14px;border-radius:14px;font:800 .95rem system-ui,Roboto,sans-serif;cursor:pointer}
    #soConf .so-nao{border:0;background:#05803a;color:#fff;margin-bottom:10px}
    #soConf .so-sim{border:1.5px solid #bfe0cd;background:#fff;color:#05803a}
    #soConf.so-perigo .so-sim{border-color:#e7c4c0;color:#b3261e}
    @keyframes so-cf{from{opacity:0}}@keyframes so-cs{from{transform:translateY(40px)}}@media (prefers-reduced-motion:reduce){#soConf,#soConf .so-cx{animation:none}}
    #soBkSalvar,#soBkRest,#soBkApagar,#soSugAbrir{border:1.5px solid #bfe0cd;background:#fff;color:#05803a;border-radius:14px;padding:12px;font:800 .88rem system-ui,Roboto,sans-serif}#soBkApagar{border-color:#e7c4c0;color:#b3261e}
    #soCfg{display:grid;gap:14px;margin-top:14px;padding-bottom:40px}#soCfg .settings-card{margin:0;padding:18px;border:1px solid #dcebe4;border-radius:22px;background:#fff;min-width:0}
    #soCfg .settings-card-head strong{font-size:1rem;color:#10241a}#soCfg .settings-card-head span{font-size:.82rem;color:#475569}#soCfg label{font-size:.82rem;color:#475569}#soCfg .segmented-btn{min-height:48px;font-size:.92rem;font-weight:700}
    #soVozes .so-vg{margin:14px 2px 8px;color:#5c6f64;font:700 .78rem system-ui,Roboto,sans-serif}
    #soVozes .so-vl{border:1px solid #dbe8e0;border-radius:16px;overflow:hidden;background:#fff}#soVozes [role=radiogroup]{margin-bottom:16px}
    #soVozes .so-vz{border-radius:0!important;display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;padding:12px 14px;border:0;border-top:1px solid #edf3ef;background:#fff;color:#10241a;text-align:left;font-family:system-ui,Roboto,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
    #soVozes .so-vz:first-child{border-top:0}#soVozes .so-vz:active{background:#f4f9f6}
    #soVozes .so-vz i{flex:none;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#eef7f1;color:#05803a}#soVozes .so-vz i svg{width:18px;height:18px;fill:currentColor}
    #soVozes .so-vz span{flex:1;min-width:0}#soVozes .so-vz b{display:block;font:700 .95rem/1.25 system-ui,Roboto,sans-serif}#soVozes .so-vz small{color:#5c6f64;font:500 .76rem/1.35 system-ui,Roboto,sans-serif}
    #soVozes .so-vz em{flex:none;width:22px;height:22px;box-sizing:border-box;border-radius:50%;border:2px solid #b9cbc0}
    #soVozes .so-vz.on{background:#f1f9f4}#soVozes .so-vz.on i{background:#05803a;color:#fff}#soVozes .so-vz.on em{border:7px solid #05803a}
    .so-chamada{display:block;color:#10241a;font:900 1.6rem/1.2 system-ui,Roboto,sans-serif;margin:2px 0 4px}
    .so-depois{display:block;margin:4px 0 0;color:#40524a;font:600 .95rem/1.4 system-ui,Roboto,sans-serif}
    .so-pts{display:flex;justify-content:center;gap:9px;margin:6px auto 14px}.so-pts i{width:12px;height:12px;border-radius:50%;background:#05803a;animation:so-pt 1s ease-in-out infinite}.so-pts i:nth-child(2){animation-delay:.15s}.so-pts i:nth-child(3){animation-delay:.3s}@keyframes so-pt{0%,80%,100%{transform:scale(.5);opacity:.35}40%{transform:scale(1);opacity:1}}
    #soSino{position:fixed;top:max(14px,env(safe-area-inset-top));left:64px;z-index:1000;width:42px;height:42px;border-radius:50%;border:0;background:#f1f6f3;color:#10241a;display:none;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent}
    #soSino svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}
    #soSino i{display:none;position:absolute;top:8px;right:9px;width:10px;height:10px;border-radius:50%;background:#e53935;border:2px solid #f1f6f3}#soSino.novo i{display:block}
    #soVoltar{position:absolute;top:max(14px,env(safe-area-inset-top));left:12px;width:44px;height:44px;border-radius:50%;border:0;background:#f1f6f3;color:#10241a;display:none;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
    #soVoltar:active{background:#e1ece5}#soVoltar svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
    .so-spin{display:block;width:30px;height:30px;margin:0 auto 12px;border:3px solid #cfe7d8;border-top-color:#05803a;border-radius:50%;animation:so-roda .8s linear infinite}@keyframes so-roda{to{transform:rotate(360deg)}}
    #soEntrar #soMsg:empty{display:none}
    /* boas-vindas depois do login */
    #soBoas{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;padding:22px;background:rgba(16,36,26,.55);font-family:system-ui,Roboto,sans-serif}
    #soBoas .so-bc{width:100%;max-width:360px;background:#fff;color:#10241a;border-radius:24px;padding:26px 22px 20px;box-shadow:0 24px 60px rgba(0,0,0,.35);text-align:center}
    #soBoas .so-bi{width:56px;height:56px;margin:0 auto 10px;border-radius:50%;background:#05803a;display:flex;align-items:center;justify-content:center}
    #soBoas .so-bi svg{width:30px;height:30px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
    #soBoas h2{margin:0 0 6px;font:900 1.35rem/1.25 system-ui,Roboto,sans-serif}
    #soBoas .so-b1{margin:0 0 12px;color:#2c4036;font:500 .95rem/1.45 system-ui,Roboto,sans-serif}
    #soBoas ul{list-style:none;margin:0 0 16px;padding:12px 14px;text-align:left;background:#f6fbf8;border:1px solid #dcebe2;border-radius:14px;font:500 .82rem/1.5 system-ui,Roboto,sans-serif;color:#2c4036}
    #soBoas li{padding:4px 0 4px 20px;position:relative}#soBoas li:before{content:'';position:absolute;left:2px;top:11px;width:8px;height:8px;border-radius:50%;background:#05803a}
    #soBoas button{display:block;width:100%;padding:15px;border:0;border-radius:14px;background:#05803a;color:#fff;font:800 1rem system-ui,Roboto,sans-serif;box-shadow:0 6px 16px rgba(5,128,58,.25)}
    #soEntrar{position:fixed;inset:0;z-index:2147483001;display:none;flex-direction:column;padding:28px 24px;background:#fff;color:#10241a;font:16px/1.45 system-ui,Roboto,sans-serif}
    #soEntrar *{box-sizing:border-box}#soEntrar button{margin:0;text-transform:none;cursor:pointer;font-family:inherit}
    .so-marca{font-weight:900;letter-spacing:.24em;color:#05803a}.so-sub{margin:0 0 20px;color:#5c6f64}
    .so-botao{display:block;width:100%;padding:17px;border:0;border-radius:14px;background:#05803a;color:#fff;font-weight:800;font-size:1rem;box-shadow:0 6px 16px rgba(5,128,58,.22)}
    .so-botao.so-fraco{background:#fff;color:#05803a;border:1.5px solid #bfe0cd;box-shadow:none;margin-top:12px!important}`;
  doc.head.appendChild(css);

  /* Nome RADIAN desenhado no mesmo estilo da marca: traço grosso, pontas redondas, letras abertas */
  const LETRAS = { R: ['M8 56V6H28A14 14 0 0 1 28 34H8M26 34L42 56', 46], A: ['M4 56L24 6L44 56M12 38H36', 48], D: ['M8 56V6H24A25 25 0 0 1 24 56', 50], I: ['M8 56V6', 16], N: ['M8 56V6L40 56V6', 48] };
  function nomeRadian(largura, cor) {
    let x = 0, p = '';
    'RADIAN'.split('').forEach(c => { const [d, w] = LETRAS[c]; p += '<path transform="translate(' + x + ' 0)" d="' + d + '"/>'; x += w + 12; });
    x -= 12;
    return '<svg viewBox="-6 -2 ' + (x + 12) + ' 64" width="' + largura + '" aria-label="RADIAN" role="img" fill="none" stroke="' + cor + '" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }

  /* o app abre em "Minha rota" (mapa): nesta variante, qualquer ida para lá volta para a Bipagem */
  function soBipagem() {
    if (doc.body.dataset.pematoModule !== 'bipagem') global.PacoteEMatoAppShell?.abrirModulo?.('bipagem');
  }

  /* Menu lateral: Bipar pacotes, Histórico e Configurações saem das abas e vão para a barra lateral */
  function menuLateral() {
    const nav = doc.querySelector('#sidebar .sidebar-nav'), modelo = nav && nav.querySelector('[data-pemato-nav=bipagem]');
    if (!modelo) return;
    [['scanner', 'Bipar pacotes', 'Conferir e bipar pacotes', 'M5 5h14v14H5zM8 8h8v3H8zM8 14h3M14 14h2M8 17h8'],
     ['historico', 'Histórico', 'Pacotes já bipados', 'M4 10a8 8 0 1 1 1 8M4 5v5h5M12 7v5l3 2'],
     ['config', 'Configurações', 'Voz, som e preferências', 'M4 7h16M4 17h16M8 4v6M16 14v6']].forEach(([vista, nome, sub, d]) => {
      const b = modelo.cloneNode(true); b.removeAttribute('data-pemato-nav'); b.dataset.so = vista;
      b.querySelector('strong').textContent = nome; b.querySelector('small').textContent = sub; b.querySelector('path').setAttribute('d', d);
      b.onclick = () => {
        global.PacoteEMatoBipagemArea?.abrir?.(vista);
        if ($('sidebar').classList.contains('active')) global.toggleSidebar?.();
        nav.querySelectorAll('[data-so]').forEach(x => x.classList.toggle('active', x === b));
        setTimeout(ajustar, 150);
      };
      nav.appendChild(b);
    });
    const aj = modelo.cloneNode(true); aj.removeAttribute('data-pemato-nav'); aj.classList.remove('active'); aj.id = 'soMenuZap';
    aj.querySelector('strong').textContent = 'Ajuda pelo WhatsApp'; aj.querySelector('small').textContent = 'Fale com o suporte'; aj.querySelector('path').setAttribute('d', 'M4 20l1.3-4A8 8 0 1 1 8 18.7L4 20zM9 9.5c0 3 2.5 5.5 5.5 5.5');
    aj.onclick = () => { if ($('sidebar').classList.contains('active')) global.toggleSidebar?.(); abrirZap(); };
    nav.appendChild(aj);
    nav.querySelector('[data-so=scanner]').classList.add('active');
  }
  /* Botão Voltar do Android: fecha o que está aberto por cima, depois volta para a bipagem e só então pergunta se quer sair.
     Devolve 'sair' (fecha o app) ou 'ok' (já resolvido aqui). */
  global.radianVoltar = function () {
    const vis = id => { const e = $(id); return e && getComputedStyle(e).display !== 'none' ? e : null; };
    let e;
    if ((e = $('soConf'))) { e.fim(false); return 'ok'; }
    if ((e = $('soVerPdf'))) { e.remove(); return 'ok'; }
    if ((e = $('soPolit'))) { e.remove(); return 'ok'; }
    if ((e = $('soBoas'))) { const b = $('soSugFechar') || $('soBoasOk'); if (b) b.click(); else e.remove(); return 'ok'; }
    if ((e = $('soPainel'))) { if (e.voltar && e.voltar()) return 'ok'; e.remove(); return 'ok'; }
    if ((e = $('soSheet'))) { e.remove(); return 'ok'; }
    if (vis('soEntrar') || vis('splashScreenPs2')) return 'sair';
    if ((e = vis('pdfLoadingScreen'))) { if (e.classList.contains('error')) e.querySelector('button.pdf-loading-back')?.click(); return 'ok'; } // lendo o PDF: espera terminar
    if (vis('modalVisualizarRota')) { global.fecharModalRota(); return 'ok'; }
    if (vis('modalResumoFinalRota')) { global.fecharResumoFinalRota(); return 'ok'; }
    if ($('sidebar')?.classList.contains('active')) { global.toggleSidebar?.(); return 'ok'; }
    if (!vis('bipagemScannerView')) { doc.querySelector('#sidebar [data-so=scanner]')?.click(); return 'ok'; }
    perguntar({ titulo: 'Sair do Radian?', texto: 'Sua rota fica guardada. É só abrir o app para continuar.', nao: 'Continuar no app', sim: 'Sair' }).then(ok => { if (ok && nativo('fecharRadian')) global.Android.fecharRadian(); });
    return 'ok';
  };

  /* Câmera fixa */
  const cam = () => doc.body.dataset.pematoModule === 'bipagem' && $('bipagemScannerView')?.offsetParent !== null && $('areaExecucao')?.style.display !== 'none';
  function ajustar() {
    const vistaScanner = doc.body.dataset.pematoModule === 'bipagem' && $('bipagemScannerView')?.offsetParent !== null;
    doc.body.classList.toggle('so-trava', vistaScanner);
    const on = cam(); doc.body.classList.toggle('so-cam', on);
    if (!on) return;
    if (doc.activeElement === $('inputManual')) return; // teclado aberto não mexe na câmera
    global.scrollTo(0, 0);
    const v = $('elCameraViewport'), i = $('inputManual'); if (!v || !i) return;
    const h = Math.max(150, Math.floor(global.innerHeight - v.getBoundingClientRect().top - i.offsetHeight - 24));
    doc.body.style.setProperty('--so-h', h + 'px');
  }
  let ultimo = 0, falhas = 0, tempoVisto = -1, parados = 0;
  /* variáveis globais do app (algumas são let, então não ficam em window) */
  const _g = nome => { try { switch (nome) {
    case 'mapaRotas': return typeof mapaRotas === 'undefined' ? undefined : mapaRotas;
    case 'entregasOriginaisPorEndereco': return typeof entregasOriginaisPorEndereco === 'undefined' ? undefined : entregasOriginaisPorEndereco;
    case 'nomeExibicao': return typeof nomeExibicao === 'undefined' ? undefined : nomeExibicao;
    case 'entregaOriginalPorPacote': return typeof entregaOriginalPorPacote === 'undefined' ? undefined : entregaOriginalPorPacote;
    case 'stopCorrespondente': return typeof stopCorrespondente === 'undefined' ? undefined : stopCorrespondente;
    case 'pacotesBipados': return typeof pacotesBipados === 'undefined' ? undefined : pacotesBipados;
    case 'todosPacotes': return typeof todosPacotes === 'undefined' ? undefined : todosPacotes;
    case 'resumoFinalJaExibido': return typeof resumoFinalJaExibido === 'undefined' ? undefined : resumoFinalJaExibido;
    case 'filtroAtualModal': return typeof filtroAtualModal === 'undefined' ? undefined : filtroAtualModal;
    case 'processandoTroca': return typeof processandoTroca === 'undefined' ? undefined : processandoTroca;
  } } catch (_) {} };
  function videoVivo() {
    const v = doc.querySelector('#reader video'); if (!v) return false;
    const trilhas = v.srcObject && v.srcObject.getTracks ? v.srcObject.getTracks() : [];
    if (!trilhas.length || trilhas.some(t => t.readyState !== 'live')) return false;
    if (v.paused) { v.play && v.play().catch(() => {}); return false; }
    if (v.currentTime === tempoVisto) { if (++parados >= 3) return false; } else { parados = 0; tempoVisto = v.currentTime; }
    return true;
  }
  async function vigia() {
    ajustar();
    const quer = cam() && !doc.hidden;
    if (!quer) { if (doc.querySelector('#reader video') && typeof global.finalizarCameraHardware === 'function') { try { await global.finalizarCameraHardware(); } catch (_) {} } return; }
    if (_g('processandoTroca') === true) return;
    if (videoVivo()) { falhas = 0; return; }
    if (Date.now() - ultimo < 4000 || falhas > 6) return;
    ultimo = Date.now(); falhas++; parados = 0; tempoVisto = -1;
    try { await global.iniciarScanner(); } catch (_) {}
  }
  function cameraFixa() {
    const c = $('cardResult');
    if (c) new MutationObserver(() => c.classList.toggle('so-visto', c.style.display !== 'none')).observe(c, { attributes: true, attributeFilter: ['style'] });
    if (c) c.classList.toggle('so-visto', c.style.display === 'block');
    /* Parada múltipla: o aviso original fica escondido nesta tela, então mostramos uma faixa dentro do cartão do pacote */
    const av = $('boxAviso');
    if (c && av) {
      const tit = c.querySelector('.route-focus-title');
      const atualiza = () => { const multi = av.style.display !== 'none' && /(\d+)\s+entrega/.test(av.textContent) && c.style.display !== 'none'; c.classList.toggle('so-multi', multi); if (tit) tit.textContent = multi ? 'PARADA MÚLTIPLA' : 'Progresso desta parada'; };
      new MutationObserver(atualiza).observe(av, { attributes: true, attributeFilter: ['style'], childList: true, characterData: true, subtree: true });
      new MutationObserver(atualiza).observe(c, { attributes: true, attributeFilter: ['style'] });
    }
    const voltou = () => { falhas = 0; ultimo = 0; parados = 0; setTimeout(vigia, doc.hidden ? 0 : 300); };
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) vigia(); else voltou(); });
    global.addEventListener('pageshow', voltou); global.addEventListener('focus', voltou); global.addEventListener('pemato:resume', voltou);
    global.addEventListener('resize', ajustar); global.addEventListener('orientationchange', () => setTimeout(ajustar, 300));
    setInterval(vigia, 1000); vigia();
  }

  /* Visualizar paradas: uma entrega por cartão, na ordem, com check; as do mesmo endereço ligadas por seta */
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function itensParadas() {
    const mapa = _g('mapaRotas') || {}, nomes = _g('nomeExibicao') || {}, ent = _g('entregaOriginalPorPacote') || {}, stop = _g('stopCorrespondente') || {};
    const bip = _g('pacotesBipados'), feito = c => !!bip && (bip.has ? bip.has(c) : bip.includes(c));
    const itens = [];
    Object.keys(mapa).forEach((chave, g) => (mapa[chave] || []).forEach((codigo, i) => {
      const n = Number(ent[codigo]) || Number(stop[codigo]) || g + 1;
      itens.push({ codigo, chave, g, i, n, endereco: nomes[chave] || chave, feito: feito(codigo) });
    }));
    itens.sort((a, b) => a.n - b.n || a.g - b.g || a.i - b.i);
    return itens;
  }
  /* Mesmo modal do app ("Paradas & Endereços", mesmos cartões): só troca a lista por uma entrega por cartão, com check e setas */
  function desenharParadas() {
    const box = $('listaParadasModal'); if (!box || !$('modalVisualizarRota') || getComputedStyle($('modalVisualizarRota')).display === 'none') return;
    const itens = itensParadas(), ok = itens.filter(x => x.feito).length, porChave = {};
    itens.forEach(x => (porChave[x.chave] = porChave[x.chave] || []).push(x));
    /* entregas do endereço no PDF, contando as que vieram sem código */
    const doPdf = _g('entregasOriginaisPorEndereco') || {}, multipla = ch => porChave[ch].length > 1 || (doPdf[ch] || []).length > 1;
    const so2 = _g('filtroAtualModal') === 'duplos';
    let vis = so2 ? itens.filter(x => multipla(x.chave)) : itens;
    const q = '';
    const cont = $('rotaModalContagem'); if (cont) cont.textContent = ok + ' de ' + itens.length + ' pacotes bipados';
    let h = '';
    const cartao = x => '<div class="parada-box-pro' + (x.feito ? ' so-ok' : '') + '"><div class="so-top"><b>ENTREGA ' + x.n + '</b><code>' + esc(x.codigo) + '</code><div class="so-chk">' + (x.feito ? '&#10003;' : '') + '</div></div><div class="so-end">' + esc(x.endereco) + '</div></div>';
    /* Entregas do mesmo endereço ficam juntas dentro de UMA moldura; paradas diferentes ficam separadas, sem seta entre elas */
    for (let k = 0; k < vis.length;) {
      let e = k + 1; while (e < vis.length && vis[e].chave === vis[k].chave) e++;
      const bloco = vis.slice(k, e);
      if (multipla(vis[k].chave)) h += '<div class="so-grupo"><div class="so-gh"><b>PARADA MÚLTIPLA</b><span>entregas ' + bloco.map(y => y.n).concat((doPdf[vis[k].chave] || []).filter(n => !porChave[vis[k].chave].some(y => y.n === Number(n))).map(n => n + ' (sem código)')).join(' · ') + '</span></div>' + bloco.map(cartao).join('') + '</div>';
      else h += '<div class="so-unica">' + cartao(bloco[0]) + '</div>';
      k = e;
    }
    const novo = h || "<div style='font-size:0.8rem;color:var(--text-muted);text-align:center;'>" + (q ? 'Nenhum pacote encontrado.' : 'Nenhuma rota carregada no momento.') + '</div>';
    if (box.dataset.so !== novo) { box.innerHTML = novo; box.dataset.so = novo; }
    const l = semCodigo(); let f = $('soSemCod');
    if (!l.length) { if (f) f.remove(); return; }
    if (!f) { f = doc.createElement('button'); f.type = 'button'; f.id = 'soSemCod'; f.onclick = avisoSemCodigo; box.before(f); }
    const tx = 'Sem código no PDF: ' + (l.length === 1 ? 'entrega ' : 'entregas ') + l.map(x => x.numero).join(', ') + '. Toque para ver.'; if (f.textContent !== tx) f.textContent = tx;
  }
  function modalParadas() {
    /* o app desenha a lista dele ao abrir; logo depois trocamos pela nossa e mantemos atualizada enquanto aberto */
    doc.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('button[onclick*="abrirModalRota"],#filtroTabTodos,#filtroTabDuplos')) { setTimeout(() => { const b = $('listaParadasModal'); if (b) delete b.dataset.so; desenharParadas(); }, 60); }
    }, true);
    setInterval(desenharParadas, 800);
  }

  /* Campo "Digite o código": aceita o código inteiro ou só os últimos números (4 ou mais) */
  /* ===== Escolha de voz da bipagem (vozes em português que o aparelho tem + velocidade) ===== */
  /* Sua opinião: fica em Configurações, para não encher o menu lateral */
  /* ===== Backup na nuvem (do próprio cliente; grátis) ===== */
  const b64 = u8 => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
  const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function compactar(txt) { const s = new Blob([txt]).stream().pipeThrough(new CompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }
  async function descompactar(u8) { const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip')); return await new Response(s).text(); }
  let fazendoBackup = false;
  async function fazerBackup(silencioso) {
    if (fazendoBackup || !sessao() || !global.exportarHistoricoRadian || typeof CompressionStream === 'undefined') return false;
    if (silencioso && LS.getItem('so_backup_off') === '1') return false; // a pessoa apagou o backup: só volta se ela tocar em "Salvar agora"
    fazendoBackup = true;
    try {
      /* Antes de gravar, olha a nuvem: se o backup de lá não foi feito por este aparelho (celular novo, outro celular), junta com o daqui. Nunca grava por cima do que não viu. */
      const conta = contaId(), nuvem = await api('/backup');
      if (nuvem.existe && nuvem.dados && Number(nuvem.em) !== Number(LS.getItem('so_backup_em') || 0)) {
        const r = await global.importarHistoricoRadian(JSON.parse(await descompactar(deB64(nuvem.dados))));
        if (r.rotas) { if (global.notificar) global.notificar(r.rotas === 1 ? '1 rota do seu backup voltou para o histórico.' : r.rotas + ' rotas do seu backup voltaram para o histórico.'); if (global.PacoteEMatoBipagemArea) global.PacoteEMatoBipagemArea.renderHistorico(); }
      }
      const b = await global.exportarHistoricoRadian();
      if (b.incompleto) throw new Error('leitura');
      if (contaId() !== conta) throw new Error('conta');
      if (!b.historico.length && !b.guardadas.length) { if (!silencioso) aviso('Ainda não há rotas para guardar.'); return false; } // nunca envia vazio
      // Se ficar grande, guarda as cópias das rotas mais recentes (a lista de rotas vai inteira)
      b.guardadas.sort((x, y) => (y.salvoEm || 0) - (x.salvoEm || 0));
      let dados = '';
      for (;;) { dados = b64(await compactar(JSON.stringify(b))); if (dados.length <= 850000 || !b.guardadas.length) break; b.guardadas.splice(Math.ceil(b.guardadas.length / 2)); }
      if (dados.length > 850000) throw new Error('grande');
      if (contaId() !== conta) throw new Error('conta'); // trocou de conta no meio: não manda as rotas de uma para a outra
      const j = await api('/backup', { dados }, 'PUT'); LS.setItem('so_backup_em', String(j.em || Date.now())); LS.setItem('so_backup_hash', String(dados.length)); LS.removeItem('so_backup_off');
      if (!silencioso) aviso('Backup salvo na nuvem.'); return true;
    } catch (e) { if (!silencioso) aviso('Não consegui salvar o backup agora. Tente de novo com internet.'); return false; }
    finally { fazendoBackup = false; }
  }
  async function restaurarBackup() {
    try {
      const j = await api('/backup');
      if (!j.existe || !j.dados) { aviso('Ainda não existe backup nesta conta.'); return; }
      const r = await global.importarHistoricoRadian(JSON.parse(await descompactar(deB64(j.dados))));
      aviso('Backup restaurado: ' + r.rotas + (r.rotas === 1 ? ' rota recuperada.' : ' rotas recuperadas.'));
      if (global.PacoteEMatoBipagemArea && global.PacoteEMatoBipagemArea.abrir) global.PacoteEMatoBipagemArea.abrir('historico');
    } catch (e) { aviso('Não consegui restaurar agora. Tente de novo com internet.'); }
  }
  /* Excluir a conta pelo app (exigência da Google Play). Duas confirmações; apaga no servidor e sai da conta. */
  const IC_LIXO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>', IC_PERG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>';
  /* Aviso no estilo do app, no lugar da caixinha do Android. Tocar fora = não. "corpo" é HTML nosso; texto de fora entra em "texto", que é escapado. */
  function perguntar(o) {
    return new Promise(res => {
      const velho = $('soConf'); if (velho) velho.fim(false);
      const m = doc.createElement('div'); m.id = 'soConf'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', o.titulo); if (o.perigo) m.className = 'so-perigo';
      m.innerHTML = '<div class="so-cx"><div class="so-ic">' + (o.lixo ? IC_LIXO : IC_PERG) + '</div><h3>' + esc(o.titulo) + '</h3>' + (o.texto ? '<p class="so-tx">' + esc(o.texto) + '</p>' : '') + (o.corpo || '') + '<button type="button" class="so-nao">' + esc(o.nao || 'Cancelar') + '</button>' + (o.unico ? '' : '<button type="button" class="so-sim">' + esc(o.sim || 'Confirmar') + '</button>') + '</div>';
      m.fim = v => { m.remove(); res(v); };
      m.onclick = ev => { if (ev.target === m) m.fim(false); };
      m.querySelector('.so-nao').onclick = () => m.fim(false); if (!o.unico) m.querySelector('.so-sim').onclick = () => m.fim(true);
      doc.body.appendChild(m); m.querySelector('.so-nao').focus();
    });
  }
  async function excluirConta() {
    if (!await perguntar({ perigo: true, lixo: true, titulo: 'Excluir sua conta?', texto: 'Veja o que acontece antes de continuar.', nao: 'Manter minha conta', sim: 'Continuar',
      corpo: '<div class="so-bl"><b>O que será apagado</b><ul><li>Seu e-mail, telefone e identificador</li><li>Datas de entrada e do teste</li><li>Contadores de uso</li><li>Backup do histórico, sugestões e PDFs enviados ao suporte</li><li>As rotas guardadas neste aparelho</li></ul></div><div class="so-bl"><b>O que fica guardado</b><ul><li>Que este aparelho já usou o teste grátis (sem e-mail)</li><li>Registro mínimo da compra, exigido por lei</li></ul></div><div class="so-nt">Isso não cancela a assinatura. Cancele também na Google Play.</div>' })) return;
    if (!await perguntar({ perigo: true, lixo: true, titulo: 'Tem certeza?', texto: 'Depois de excluir, não dá para desfazer.', nao: 'Não, manter minha conta', sim: 'Sim, excluir para sempre' })) return;
    try { await api('/conta/excluir', { confirmar: 'EXCLUIR' }); } catch (e) { aviso('Não consegui excluir agora. Tente de novo com internet.'); return; }
    try { await global.apagarRotasDaContaRadian(contaId()); } catch (_) {}
    ['so_backup_em', 'so_backup_hash', 'so_aviso_visto', 'so_acesso', 'so_admin', 'so_tel', 'so_tel_dep'].forEach(k => LS.removeItem(k));
    aviso('Conta excluída. Para cancelar a assinatura: Google Play > Pagamentos e assinaturas > Assinaturas.');
    setTimeout(() => { try { global.sairDoApp(); } catch (_) {} setTimeout(() => global.location.reload(), 300); }, 2500);
  }
  async function apagarBackup() {
    if (!await perguntar({ perigo: true, lixo: true, titulo: 'Apagar o backup da nuvem?', texto: 'Os dados deste aparelho continuam aqui.', nao: 'Manter o backup', sim: 'Apagar backup' })) return;
    try { await api('/backup', null, 'DELETE'); LS.removeItem('so_backup_em'); LS.setItem('so_backup_off', '1'); aviso('Backup apagado da nuvem. O backup automático foi desligado.'); desenharBackup(); } catch (_) { aviso('Não consegui apagar agora. Tente de novo com internet.'); }
  }
  function desenharBackup() {
    const el = $('soBkInfo'); if (!el) return; const em = Number(LS.getItem('so_backup_em') || 0);
    el.textContent = em ? 'Último backup: ' + new Date(em).toLocaleString('pt-BR') : LS.getItem('so_backup_off') === '1' ? 'Backup automático desligado. Toque em "Salvar agora" para ligar de novo.' : 'Ainda não há backup feito neste aparelho.';
  }
  /* Os cartões ficam na tela que o menu lateral abre em "Configurações" (#bipagemConfigView); #moduloConfiguracoes não abre nesta versão. */
  function areaConfig() {
    let area = $('soCfg'); if (area) return area;
    const vista = $('bipagemConfigView'); if (!vista) return null;
    vista.querySelector('.bipagem-config-note')?.remove();
    area = doc.createElement('div'); area.id = 'soCfg'; vista.appendChild(area);
    /* número da versão no fim da tela, para saber se o celular já atualizou */
    let versao = ''; try { versao = global.Android?.versaoDoApp?.() || ''; } catch (_) {}
    const lk = doc.createElement('button'); lk.type = 'button'; lk.className = 'so-lk'; lk.id = 'soLkPolit'; lk.textContent = 'Política de privacidade'; lk.onclick = abrirPolitica; area.appendChild(lk);
    if (versao) { const p = doc.createElement('p'); p.id = 'soVersao'; p.textContent = 'Radian · versão ' + versao; p.style.cssText = 'text-align:center;color:#5c6f64;font:600 .82rem system-ui,Roboto,sans-serif;margin:4px 0 0'; area.appendChild(p); }
    return area;
  }
  const ZAP = 'https://wa.me/5511990059547?text=' + encodeURIComponent('Olá, preciso de ajuda com o app Radian.');
  const abrirZap = () => { const a = doc.createElement('a'); a.href = ZAP; a.target = '_self'; doc.body.appendChild(a); a.click(); a.remove(); };
  /* A política vai dentro do app: abre sem internet e sem sair da tela */
  async function abrirPolitica() {
    if ($('soPolit')) return;
    const m = doc.createElement('div'); m.id = 'soPolit'; m.innerHTML = '<header><span>Política de privacidade</span><button type="button" aria-label="Fechar">×</button></header><article>Carregando…</article>';
    doc.body.appendChild(m); m.querySelector('button').onclick = () => m.remove();
    try { const t = await (await fetch('politica-privacidade.html')).text(), d = new DOMParser().parseFromString(t, 'text/html'); m.querySelector('article').innerHTML = d.body.innerHTML; }
    catch (_) { m.querySelector('article').textContent = 'Não consegui abrir a política agora.'; }
  }
  /* Entregas do PDF cujo código não deu para ler: avisa quais são, para conferir à mão */
  const semCodigo = () => { try { return global.entregasSemCodigoRadian ? global.entregasSemCodigoRadian() : []; } catch (_) { return []; } };
  function avisoSemCodigo() {
    const l = semCodigo(); if (!l.length || $('soConf')) return;
    perguntar({ titulo: l.length === 1 ? '1 entrega sem código no PDF' : l.length + ' entregas sem código no PDF', texto: 'O código não deu para ler no arquivo. A câmera não vai reconhecer ' + (l.length === 1 ? 'esse pacote: confira ele' : 'esses pacotes: confira eles') + ' pelo endereço.',
      corpo: '<div class="so-bl"><ul>' + l.slice(0, 40).map(x => '<li><b style="display:inline">Entrega ' + esc(x.numero) + '</b>: ' + esc(x.endereco) + '</li>').join('') + '</ul></div>', unico: true, nao: 'Entendi' });
  }
  function cartaoBackup() {
    const area = areaConfig(); if (!area || $('soBkCard')) return;
    const card = doc.createElement('section'); card.className = 'settings-card'; card.id = 'soBkCard';
    card.innerHTML = '<div class="settings-card-head"><strong>Backup na nuvem</strong><span>Guarda seu histórico na sua conta Google do Radian. Útil se trocar de celular. Salva sozinho uma vez por dia; inclui os endereços das suas rotas.</span></div><div id="soBkInfo" style="font-size:.82rem;color:#5b6b61;margin:0 0 10px"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="soBkSalvar" class="segmented-btn" style="flex:1">Salvar agora</button><button type="button" id="soBkRest" class="segmented-btn" style="flex:1">Restaurar</button></div><button type="button" id="soBkApagar" class="segmented-btn" style="width:100%;margin-top:8px">Apagar backup da nuvem</button>';
    area.prepend(card); $('soBkSalvar').onclick = async () => { await fazerBackup(false); desenharBackup(); }; $('soBkRest').onclick = restaurarBackup; $('soBkApagar').onclick = apagarBackup; desenharBackup();
  }
  /* Backup automático: no máximo 1 vez por dia, quando o app abre */
  function backupAutomatico() { setTimeout(() => { if (Date.now() - Number(LS.getItem('so_backup_em') || 0) > 24 * 3600 * 1000) fazerBackup(true); }, 20000); }
  function cartaoSugestao() {
    const area = areaConfig(); if (!area || $('soSugCard')) return;
    const card = doc.createElement('section'); card.className = 'settings-card'; card.id = 'soSugCard';
    card.innerHTML = '<div class="settings-card-head"><strong>Sua opinião</strong><span>Conte o que podemos melhorar no Radian</span></div><button type="button" id="soSugAbrir" class="segmented-btn" style="width:100%">Enviar sugestão</button>';
    const bk = $('soBkCard'); if (bk) bk.after(card); else area.prepend(card); $('soSugAbrir').onclick = abrirSugestao;
  }
  /* Lista curta: uma linha por voz de verdade, no máximo 2 de mulher e 2 de homem. O nome segue o som da voz (mulher ou homem). */
  const NOMES_VOZ = { Feminina: ['Helena', 'Clarice', 'Marina'], Masculina: ['Ricardo', 'Augusto', 'Heitor'] };
  function opcoesDeVoz(lista) {
    const genero = v => (/^(Feminina|Masculina)/.exec(String(v.r || '')) || [])[1] || 'Outra', cabem = { Feminina: 2, Masculina: 2, Outra: 0 };
    if (!lista.some(v => genero(v) !== 'Outra')) cabem.Outra = 2; // aparelho que não diz se a voz é de homem ou de mulher
    const ordem = lista.slice().sort((x, y) => (y.p ? 1 : 0) - (x.p ? 1 : 0)), fica = new Set(ordem.filter(v => v.p || v.a)); // a principal e a que está em uso sempre aparecem
    fica.forEach(v => { cabem[genero(v)]--; });
    ordem.forEach(v => { if (!fica.has(v) && cabem[genero(v)] > 0) { cabem[genero(v)]--; fica.add(v); } });
    const usados = {};
    return ordem.filter(v => fica.has(v)).map(v => {
      const g = genero(v), k = usados[g] = (usados[g] || 0) + 1, principal = !!v.p;
      return { n: v.n, a: !!v.a, principal, grupo: principal ? 'Principal' : g, nome: (NOMES_VOZ[g] || [])[k - 1] || (principal ? 'Voz padrão' : 'Voz ' + k), sub: g === 'Outra' ? 'Português do Brasil' : 'Voz ' + g.toLowerCase() };
    });
  }
  function escolhaDeVoz() {
    if (!global.Android || typeof global.Android.listarVozesRadian !== 'function') return;
    const area = areaConfig(); if (!area) return;
    const velho = $('soVozes');
    let lista = []; try { lista = JSON.parse(global.Android.listarVozesRadian() || '[]'); } catch (_) {}
    if (!lista.length) { if ((escolhaDeVoz.t = (escolhaDeVoz.t || 0) + 1) < 10) setTimeout(escolhaDeVoz, 2000); return; } /* a voz do aparelho pode demorar a ficar pronta */
    if (velho && velho.dataset.q === String(lista.length)) return; /* só refaz se apareceram vozes novas */
    const vel = Number(LS.getItem('so_voz_vel')) || 1, tom = Number(LS.getItem('so_voz_tom')) || 1, ops = opcoesDeVoz(lista);
    const card = doc.createElement('section'); card.className = 'settings-card'; card.id = 'soVozes'; card.dataset.q = String(lista.length);
    const opt = (v, t, at) => '<option value="' + v + '"' + (Math.abs(at - v) < 0.01 ? ' selected' : '') + '>' + t + '</option>';
    let sel = Math.max(0, ops.findIndex(o => o.a));
    card.innerHTML = '<div class="settings-card-head"><strong>Voz da bipagem</strong><span>Toque para ouvir. A voz marcada é a que o app usa.</span></div>' +
      '<div role="radiogroup" aria-label="Voz da bipagem">' + [['Principal', 'Voz principal'], ['Feminina', 'Vozes femininas'], ['Masculina', 'Vozes masculinas'], ['Outra', 'Outras vozes']].map(g => { const l = ops.map((o, k) => o.grupo !== g[0] ? '' : '<button type="button" class="so-vz' + (k === sel ? ' on' : '') + '" role="radio" aria-checked="' + (k === sel) + '" data-k="' + k + '"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg></i><span><b>' + esc(o.nome) + '</b><small>' + esc(o.sub) + '</small></span><em aria-hidden="true"></em></button>').join(''); return l && '<h4 class="so-vg">' + g[1] + '</h4><div class="so-vl">' + l + '</div>'; }).join('') + '</div>' +
      (ops.length ? '<label for="soVozVel">Velocidade</label><select id="soVozVel" class="pemato-field">' + opt(0.8, 'Lenta', vel) + opt(1, 'Normal', vel) + opt(1.25, 'Rápida', vel) + '</select>' : '') +
      (ops.length ? '<label for="soVozTom" style="display:block;margin-top:10px">Tom</label><select id="soVozTom" class="pemato-field">' + opt(0.8, 'Grave', tom) + opt(1, 'Normal', tom) + opt(1.2, 'Agudo', tom) + '</select>' : '');
    if (velho) velho.replaceWith(card); else area.prepend(card);
    const aplicar = () => { const o = ops[sel]; if (!o) return; const v = Number($('soVozVel').value) || 1, t = Number($('soVozTom').value) || 1; LS.setItem('so_voz_vel', String(v)); LS.setItem('so_voz_tom', String(t)); try { global.Android.escolherVozRadian(o.n, v, t); } catch (_) {} };
    card.querySelectorAll('.so-vz').forEach(b => { b.onclick = () => { sel = Number(b.dataset.k); card.querySelectorAll('.so-vz').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); aplicar(); }; });
    ['soVozVel', 'soVozTom'].forEach(id => { if ($(id)) $(id).onchange = aplicar; });
  }
  function buscaManual() {
    const campo = $('inputManual'); if (!campo) return;
    campo.placeholder = 'Digite o código ou os 4 últimos números';
    campo.setAttribute('inputmode', 'text');
    // o campo fica abaixo da câmera; com o teclado aberto a tela sobe para ele continuar à vista
    const subir = () => { if (doc.activeElement === campo) campo.scrollIntoView({ block: 'center' }); };
    campo.addEventListener('focus', () => { doc.body.classList.add('so-digitando'); [60, 350, 700].forEach(t => setTimeout(subir, t)); });
    // Enter (ou "Ir" do teclado): fecha o teclado e a tela volta ao normal sozinha, sem precisar tocar nela
    const fechar = () => setTimeout(() => campo.blur(), 0);
    campo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.keyCode === 13) fechar(); });
    // teclado fechado pelo botão voltar do celular: o campo continua com foco, então solta quando a tela volta à altura toda
    const altura = () => (global.visualViewport ? global.visualViewport.height : global.innerHeight); let cheia = 0, abriu = false;
    campo.addEventListener('focus', () => { cheia = altura(); abriu = false; });
    (global.visualViewport || global).addEventListener('resize', () => {
      if (doc.activeElement !== campo) return;
      const h = altura(); if (h < cheia - 120) abriu = true; else if (abriu && h > cheia - 60) { campo.blur(); return; }
      subir();
    });
    campo.addEventListener('blur', () => { doc.body.classList.remove('so-digitando'); [0, 250, 600].forEach(t => setTimeout(() => { if (doc.activeElement === campo) return; global.scrollTo(0, 0); ajustar(); }, t)); });
    campo.addEventListener('change', e => {
      const v = campo.value.trim().toUpperCase().replace(/\s+/g, '');
      if (!v || /^BR\d{12}[A-Z0-9]$/.test(v) || v.length < 4) return; // código inteiro: segue o fluxo normal do app
      const todos = _g('todosPacotes'); if (!todos) return;
      const achados = [...todos].filter(c => String(c).toUpperCase().endsWith(v));
      e.stopImmediatePropagation();
      if (achados.length === 1) { campo.value = ''; global.processarCodigo(achados[0], true); }
      else global.notificar && global.notificar(achados.length ? 'Mais de um pacote termina com ' + v + '. Digite mais números.' : 'Nenhum pacote termina com ' + v + '.');
    }, true);
  }

  /* Fim da rota: ao bipar o último pacote só aparece o aviso; o resumo e o histórico só entram depois que a pessoa confirma */
  function fimDeRota() {
    const original = global.verificarConclusaoRota; if (typeof original !== 'function') return;
    const barra = doc.createElement('div'); barra.id = 'soFim';
    barra.innerHTML = '<div class="so-fim-t"><div class="so-fim-i"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><div><b>Bipagem concluída</b><span class="so-fim-s">Todos os pacotes foram bipados. Confirme para encerrar a rota.</span></div></div><button type="button">Finalizar rota</button>';
    doc.body.appendChild(barra);
    const css2 = doc.createElement('style');
    css2.textContent = '#soFim{position:fixed;left:14px;right:14px;bottom:14px;z-index:2147482000;display:none;flex-direction:column;gap:12px;background:#fff;color:#10241a;border:1px solid #dcebe2;border-radius:20px;padding:16px;box-shadow:0 14px 34px rgba(16,36,26,.18);font-family:system-ui,Roboto,sans-serif}#soFim .so-fim-t{display:flex;align-items:center;gap:12px}#soFim .so-fim-i{flex:none;width:38px;height:38px;border-radius:50%;background:#e8f6ed;color:#05803a;display:flex;align-items:center;justify-content:center}#soFim .so-fim-i svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}#soFim b{display:block;font-size:.98rem;font-weight:800}#soFim span.so-fim-s{display:block;font-size:.8rem;color:#5c6f64;margin-top:1px}#soFim button{width:100%;border:0;background:#05803a;color:#fff;border-radius:14px;padding:14px;font:700 .92rem system-ui,Roboto,sans-serif;letter-spacing:.01em}#soFim button:active{background:#046b31}';
    doc.head.appendChild(css2);
    const faltaConfirmar = () => { const t = _g('todosPacotes'), b = _g('pacotesBipados'); return !_g('resumoFinalJaExibido') && t && t.size > 0 && b && b.size >= t.size; };
    global.verificarConclusaoRota = function () { if (faltaConfirmar()) barra.style.display = 'flex'; };
    barra.querySelector('button').onclick = () => { barra.style.display = 'none'; original(); };
    setInterval(() => { if (barra.style.display !== 'none' && (!faltaConfirmar() || $('areaExecucao').style.display === 'none')) barra.style.display = 'none'; }, 800);
  }

  function montar() {
    if ($('soLogo')) return;
    const logo = doc.createElement('img'); logo.id = 'soLogo'; logo.src = 'assets/brand/radian-mark-green.png'; logo.alt = 'Radian';
    ($('toolbarRotaAtiva') || $('elMetricsBoard')).before(logo);
    const esp = doc.createElement('div'); esp.id = 'soEspera'; esp.innerHTML = '<span>Aguardando bipagem</span><small>Aponte a câmera para o código do pacote</small>'; $('cardResult').after(esp);
    const ico = (d, t) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg><span>' + t + '</span>';
    const bs = doc.querySelectorAll('#toolbarRotaAtiva .toolbar-rota-btn');
    if (bs[0]) bs[0].innerHTML = ico('<path d="M15 18l-6-6 6-6"/>', 'Voltar ao início');
    if (bs[1]) bs[1].innerHTML = ico('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', 'Visualizar paradas');
    const bv = doc.createElement('div'); bv.id = 'soBoasVindas';
    bv.innerHTML = '<img src="assets/brand/radian-mark-green.png" alt="Radian"><div style="margin:2px 0 0">' + nomeRadian(150, '#07a31a') + '</div><p>Bipagem rápida, seu corre mais rápido.</p><div class="so-passos">' +
      '<div class="so-passo"><i>1</i><div><b>Carregue a rota</b><span>Escolha o PDF da sua rota</span></div></div>' +
      '<div class="so-passo"><i>2</i><div><b>Bipe os pacotes</b><span>Câmera ou código, com aviso de parada múltipla</span></div></div>' +
      '<div class="so-passo"><i>3</i><div><b>Confira as paradas</b><span>Cada entrega com o check de bipado</span></div></div></div>';
    $('elSecaoUpload').before(bv);
    const tel = $('pdfLoadingScreen');
    if (tel) {
      const aj = doc.createElement('a'); aj.id = 'soAjuda'; aj.className = 'pdf-loading-back';
      aj.href = 'https://wa.me/5511990059547?text=' + encodeURIComponent('Olá, não consegui carregar minha rota no app Radian. Preciso de ajuda.');
      aj.textContent = 'Preciso de ajuda (WhatsApp)'; aj.target = '_blank'; aj.rel = 'noopener';
      aj.style.cssText = 'display:block;text-align:center;text-decoration:none;margin-top:10px';
      (tel.querySelector('.pdf-loading-back') || tel.firstElementChild).after(aj);
    }
    const pdf = $('btnUploadTxt'); if (pdf) pdf.textContent = 'Escolher PDF da rota';
    contarUso(); cartaoBackup(); backupAutomatico(); cartaoSugestao(); escolhaDeVoz(); [2500, 6000, 15000].forEach(t => setTimeout(escolhaDeVoz, t)); menuLateral(); cameraFixa(); modalParadas(); buscaManual(); fimDeRota();
    /* Sair da conta: volta direto para a tela de entrada do Radian (o login antigo foi removido) */
    global.sairDoApp = function () {
      ['rt_local', 'so_sessao', 'so_acesso', 'so_perfil', 'so_admin'].forEach(k => LS.removeItem(k));
      entrando = false; aviso('');
      try { const sb = $('sidebar'); if (sb) sb.classList.remove('active'); const ov = $('overlay'); if (ov) ov.style.display = 'none'; } catch (_) {}
      try { if (typeof global.finalizarCameraHardware === 'function') global.finalizarCameraHardware(); } catch (_) {}
      const bo = $('soBoas'); if (bo) bo.remove();
      ver();
      if (typeof global.notificar === 'function') global.notificar('Você saiu da conta.');
    };
    const btSair = doc.querySelector('#sidebar .sidebar-signout'); if (btSair) btSair.textContent = 'Sair da conta';
    new MutationObserver(soBipagem).observe(doc.body, { attributes: true, attributeFilter: ['data-pemato-module'] });
    soBipagem(); setTimeout(soBipagem, 1500);
    telaDeEntrada();
  }

  /* ===== Conta Google + assinatura pelo Google Play =====
   Login: o Android abre a seleção de conta Google e devolve o token; o servidor confere com o Google e devolve uma sessão.
   Assinatura: o app abre a compra do Google Play; o servidor confere a compra no Google e só ele libera o acesso. */
  const aviso = m => { const el = doc.getElementById('soMsg'); if (el) el.textContent = m || ''; if (global.notificar) global.notificar(m); else console.log(m); };
  const sessao = () => LS.getItem('so_sessao') || '';
  const contaId = () => (sessao().split('.')[1] || '');
  /* O acesso guardado no aparelho só vale se foi confirmado pelo servidor há menos de 3 dias e o relógio não foi voltado para trás */
  const acessoValido = () => {
    try {
      const a = JSON.parse(LS.getItem('so_acesso') || 'null'), visto = Number(LS.getItem('so_visto')) || 0;
      if (Date.now() < visto - 3600000) return false; // relógio voltado: exige nova confirmação do servidor
      /* quem paga tem 48 h de folga depois do vencimento: a renovação pode demorar a chegar ou o celular estar sem internet (o servidor continua mandando: se ele disser não, bloqueia na hora) */
      return !!(a && a.ativo && a.expiraEm + (a.pago ? 48 * 3600000 : 0) > Date.now() && Date.now() - a.em < 3 * 86400000);
    } catch (_) { return false; }
  };
  const marcarRelogio = () => { const v = Number(LS.getItem('so_visto')) || 0; if (Date.now() > v) LS.setItem('so_visto', String(Date.now())); };
  let esperaIntegridade = null;
  global.PEMATO_INTEGRIDADE = { resultado(r) { if (esperaIntegridade) esperaIntegridade(r); } };
  function pedirIntegridade() {
    if (!global.Android || typeof global.Android.obterIntegridadeRadian !== 'function') return Promise.resolve(null);
    const bytes = crypto.getRandomValues(new Uint8Array(24)), nonce = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return new Promise(res => { const t = setTimeout(() => { esperaIntegridade = null; res(null); }, 12000); esperaIntegridade = r => { clearTimeout(t); esperaIntegridade = null; res(r && r.token ? { token: r.token, nonce } : null); }; global.Android.obterIntegridadeRadian(nonce); });
  }
  const nativo = n => global.Android && typeof global.Android[n] === 'function';
  async function api(caminho, corpo, metodo) {
    if (!ASSINATURA_URL) throw new Error('semservidor');
    const r = await fetch(ASSINATURA_URL + caminho, { method: metodo || (corpo ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(sessao() ? { Authorization: 'Bearer ' + sessao() } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { LS.removeItem('so_sessao'); LS.removeItem('so_acesso'); throw new Error('sessaoexpirada'); }
    if (!r.ok) throw new Error(j.erro || 'falha');
    return j;
  }
  const guardarAcesso = j => { if (j.bloqueado) LS.setItem('so_bloq', '1'); else LS.removeItem('so_bloq'); LS.setItem('so_admin', j.admin ? '1' : '0'); if (typeof j.telefone === 'string') LS.setItem('so_tel', JSON.stringify({ c: contaId(), t: j.telefone })); if (j.aviso && j.aviso.id) LS.setItem('so_aviso', JSON.stringify(j.aviso)); else LS.removeItem('so_aviso'); if (j.cortesia) LS.setItem('so_tc', '1'); else if (j.pago) LS.removeItem('so_tc'); LS.setItem('so_acesso', JSON.stringify({ ativo: !!j.acesso, expiraEm: Number(j.validoAte) || 0, pago: !!j.pago, teste: !!j.teste, cortesia: !!j.cortesia, testeJaUsado: !!j.testeJaUsado, testeNegado: !!j.testeNegado, em: Date.now() })); };
  const lerAcesso = () => { try { return JSON.parse(LS.getItem('so_acesso') || 'null') || {}; } catch (_) { return {}; } };
  /* A compra é procurada na Google Play sozinha: ao abrir, ao voltar para o app, quando a internet volta e enquanto a tela de assinar está aberta.
     "restaurandoManual" = a pessoa tocou em "Já assinei": aí a resposta aparece na tela; sozinha, só aparece se der certo. */
  let restaurandoManual = false, restaurandoSozinho = false, ultimaConferida = 0, conferidas = 0;
  function restaurar(manual) { if (!nativo('restaurarAssinaturaRadian')) return; restaurandoManual = !!manual; restaurandoSozinho = !manual; global.Android.restaurarAssinaturaRadian(); }
  function tentarLiberar() {
    if (!sessao() || entrando || doc.hidden || acessoValido()) { conferidas = 0; return; }
    const espera = conferidas < 10 ? 60000 : 600000; if (Date.now() - ultimaConferida < espera) return;
    conferidas++; conferirAssinatura(true).then(() => ver());
  }
  async function conferirAssinatura(tentarRestaurar) {
    if (!sessao()) return false;
    ultimaConferida = Date.now();
    try {
      const j = await api('/assinatura/estado'); guardarAcesso(j); if (j.bloqueado) { aviso('Sua conta está bloqueada. Fale com o suporte.'); return false; }
      if (j.acesso) return true;
      if (tentarRestaurar) restaurar(false);
      return false;
    } catch (e) { return acessoValido(); } // sem internet: vale o último estado confirmado, até o vencimento
  }
  async function verificarCompra(token, sozinho) {
    try { const j = await api('/assinatura/verificar', { purchaseToken: token }); guardarAcesso(j); if (j.acesso) aviso('Assinatura ativa. Bem-vindo ao Radian!'); else if (!sozinho) aviso('Essa assinatura não está ativa.'); }
    catch (e) { if (!sozinho) aviso(e.message === 'compra_de_outra_conta' ? 'Essa assinatura foi feita com outra conta Google. Saia e entre com a conta que assinou.' : 'Sua compra está guardada na Google Play. Não consegui confirmar agora e vou tentar de novo sozinho.'); }
    ver();
  }
  global.PEMATO_ASSINATURA = {
    async resultado(r) {
      const st = r && r.status, manual = restaurandoManual, sozinho = restaurandoSozinho; restaurandoManual = restaurandoSozinho = false;
      if (st === 'COMPRADA' && r.purchaseToken) return verificarCompra(r.purchaseToken, sozinho);
      if (sozinho) return;
      if ((st === 'FALHOU' || st === 'INICIO_COMPRA_FALHOU') && Number(r.codigoPlay) === 7) { aviso('Você já tem a assinatura. Liberando seu acesso…'); return restaurar(true); } // 7 = "já possui"
      if (manual && st === 'SEM_ASSINATURA') return aviso('Não achei assinatura ativa na conta da Google Play deste celular.');
      if (manual) return aviso('Não consegui falar com a Google Play agora. Confira a internet e tente de novo.');
      if (st === 'CANCELADA') return aviso('Assinatura cancelada. Você pode assinar quando quiser.');
      if (st === 'PENDENTE') return aviso('Pagamento pendente. Assim que o Google confirmar, o acesso é liberado.');
      if (st === 'SEM_ASSINATURA') return;
      aviso('Não foi possível abrir a assinatura agora (' + (st || 'erro') + ').');
    }
  };
  /* O Android devolve aqui o token da conta Google escolhida */
  global.PEMATO_LOGIN_GOOGLE_V81 = {
    async receberToken(token) {
      aviso(''); abrindo = false; entrando = true; ver();
      try {
        try { const p = JSON.parse(decodeURIComponent(escape(atob(String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); LS.setItem('so_perfil', JSON.stringify({ nome: String(p.name || p.given_name || '').slice(0, 60), foto: String(p.picture || ''), email: String(p.email || '') })); } catch (_) {}
        const dispositivo = nativo('idDispositivoRadian') ? String(global.Android.idDispositivoRadian() || '') : '';
        const j = await api('/sessao', { idToken: token, dispositivo, integridade: await pedirIntegridade() });
        LS.setItem('so_sessao', j.sessao);
        const dono = LS.getItem('so_dono'), eu = contaId();
        if ((dono && dono !== eu) || LS.getItem('so_troca')) { // outra pessoa neste celular: guarda as rotas da conta anterior e abre as desta
          try { let agora = await global.trocarContaRadian(dono, eu); if (agora !== eu) await global.trocarContaRadian(agora, eu); }
          catch (_) { LS.removeItem('so_sessao'); throw new Error('nao separei as rotas deste celular'); }
          LS.setItem('so_pos_login', '1'); await conferirAssinatura(true); global.location.reload(); return;
        }
        LS.setItem('so_dono', eu);
        await conferirAssinatura(true); setTimeout(backupAutomatico, 0);
      } catch (e) { entrando = false; aviso(e.message === 'semservidor' ? 'A assinatura ainda não está configurada neste aplicativo.' : 'Não consegui entrar com o Google (' + String((e && e.message) || e).slice(0, 60) + '). Tente de novo.'); return ver(); }
      entrando = false; ver();
      const a = lerAcesso(); if (a.ativo && a.teste && !a.pago) boasVindas();
    },
    erro(m) { aviso(m || 'Login com Google cancelado.'); }
  };
  async function sha256(t) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }

  let ver = () => {};
  let entrando = false, abrindo = false;
  const perfil = () => { try { return JSON.parse(LS.getItem('so_perfil') || 'null') || {}; } catch (_) { return {}; } };
  /* ===== Contadores de uso (só números, nunca códigos de pacote, endereços ou PDFs) ===== */
  const fila = {}; let ultimoErro = '';
  global.radianEvento = (tipo, erro) => { fila[tipo] = (fila[tipo] || 0) + 1; if (erro) ultimoErro = String(erro).slice(0, 60); };
  async function enviarFila() {
    const c = { ...fila }, e = ultimoErro; if (!sessao() || !Object.keys(c).length || !ASSINATURA_URL) return;
    Object.keys(fila).forEach(k => delete fila[k]); ultimoErro = '';
    try { await api('/eventos', { contagens: c, erro: e }); } catch (_) { for (const k in c) fila[k] = (fila[k] || 0) + c[k]; }
  }
  setInterval(enviarFila, 30000);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) enviarFila(); });
  function contarUso() {
    const envolver = (nome, fn) => { const o = global[nome]; if (typeof o !== 'function' || o.__radian) return; const w = function () { try { fn.apply(null, arguments); } catch (_) {} return o.apply(this, arguments); }; w.__radian = 1; global[nome] = w; };
    envolver('playBeepSucesso', () => global.radianEvento('bipagem_ok'));
    envolver('playBeepErro', () => global.radianEvento('bipagem_erro'));
    envolver('concluirTelaCarregamentoPdf', () => global.radianEvento('pdf_ok'));
    const pronto = global.concluirTelaCarregamentoPdf; if (typeof pronto === 'function') global.concluirTelaCarregamentoPdf = function () { const r = pronto.apply(this, arguments); setTimeout(avisoSemCodigo, 700); return r; };
    envolver('mostrarErroTelaCarregamentoPdf', m => { global.radianEvento('pdf_erro', m); botaoEnviarPdf(m); });
  }
  /* ===== PDF que deu erro: o cliente decide se manda o arquivo para o suporte (nada sai do celular sem o toque dele) ===== */
  let pdfAtual = null;
  doc.addEventListener('change', e => { if (e.target && e.target.id === 'pdfInput' && e.target.files && e.target.files[0]) { pdfAtual = { arquivo: e.target.files[0], erro: '', enviado: false }; const b = $('soEnvPdf'); if (b) b.remove(); } }, true);
  const PARTE_BYTES = 660000, PDF_MAX = PARTE_BYTES * 6; // múltiplo de 3: cada pedaço vira base64 sem sobra
  async function mandarPdf(p, andamento) {
    const u8 = new Uint8Array(await p.arquivo.arrayBuffer()), partes = Math.ceil(u8.length / PARTE_BYTES), versao = nativo('versaoDoApp') ? String(global.Android.versaoDoApp()) : '';
    let id;
    for (let i = 0; i < partes; i++) {
      const j = await api('/pdf-erro', { nome: p.arquivo.name, erro: p.erro, versao, partes, parte: i, id, dados: b64(u8.subarray(i * PARTE_BYTES, (i + 1) * PARTE_BYTES)) });
      id = j.id; andamento(Math.round((i + 1) / partes * 100));
    }
  }
  function botaoEnviarPdf(mensagem) {
    const tela = $('pdfLoadingScreen'); if (!tela || !pdfAtual || !ASSINATURA_URL || !sessao()) return;
    pdfAtual.erro = String(mensagem || '').slice(0, 300);
    let b = $('soEnvPdf'); if (b) b.remove();
    if (!pdfAtual.arquivo.size || pdfAtual.arquivo.size > PDF_MAX) return;
    b = doc.createElement('button'); b.type = 'button'; b.id = 'soEnvPdf'; b.textContent = 'Enviar este PDF para o suporte';
    b.onclick = async () => {
      const p = pdfAtual; if (!p || p.enviado || b.disabled) return;
      if (!await perguntar({ titulo: 'Enviar este PDF para o suporte?', texto: 'O arquivo tem nomes e endereços das suas entregas. Só o suporte do Radian abre, para consertar a leitura. Ele se apaga sozinho em 30 dias.', nao: 'Não enviar', sim: 'Enviar PDF' })) return;
      b.disabled = true; b.textContent = 'Enviando…';
      try { await mandarPdf(p, n => { b.textContent = 'Enviando… ' + n + '%'; }); p.enviado = true; b.textContent = 'PDF enviado. Obrigado!'; }
      catch (er) { b.disabled = false; b.textContent = er.message === 'muitos_hoje' ? 'Limite de 5 PDFs por dia. Tente amanhã.' : er.message === 'cheio' ? 'O suporte está cheio agora. Tente mais tarde.' : 'Não foi. Toque para tentar de novo'; }
    };
    tela.querySelector('.pdf-loading-back').before(b);
  }
  /* ===== Painel do administrador (só abre para o e-mail do dono, conferido pelo servidor) ===== */
  const dataCurta = t => t ? new Date(t).toLocaleDateString('pt-BR') + ' ' + new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
  function historicoDias(x) {
    const d = x.dias || {}, chaves = Object.keys(d).sort().reverse().slice(0, 14);
    if (!chaves.length) return '<small>Sem histórico por dia ainda. Os dias aparecem a partir da versão 2.0.17.</small>';
    return '<table class="so-tb"><tr><th>Dia</th><th>Bipagens</th><th>Erros</th><th>PDFs</th></tr>' + chaves.map(k => '<tr><td>' + k.slice(6) + '/' + k.slice(4, 6) + '</td><td>' + (d[k].bipagem_ok || 0) + '</td><td>' + (d[k].bipagem_erro || 0) + '</td><td>' + (d[k].pdf_ok || 0) + (d[k].pdf_erro ? ' <b style="color:#b3261e">(' + d[k].pdf_erro + ' erro)</b>' : '') + '</td></tr>').join('') + '</table>';
  }
  async function baixarPdfEnviado(x) {
    const u = []; for (let i = 0; i < x.partes; i++) u.push(deB64((await api('/admin/pdf?id=' + encodeURIComponent(x.id) + '&parte=' + i)).dados));
    const t = new Uint8Array(u.reduce((n, a) => n + a.length, 0)); let o = 0; u.forEach(a => { t.set(a, o); o += a.length; }); return t;
  }
  /* Mostra as páginas do PDF por cima do painel, sem depender de outro aplicativo */
  async function verPdf(x) {
    const v = doc.createElement('div'); v.id = 'soVerPdf';
    v.innerHTML = '<div class="so-vt"><button type="button" class="so-vx" aria-label="Fechar">‹</button><b>' + esc(x.nome) + '</b>' + (nativo('salvarPdfBase64') ? '<button type="button" class="so-vb" hidden>Salvar</button>' : '') + '</div><div class="so-vp"><p>Abrindo…</p></div>';
    doc.body.appendChild(v); v.querySelector('.so-vx').onclick = () => v.remove(); const area = v.querySelector('.so-vp');
    try {
      const bytes = await baixarPdfEnviado(x), bs = v.querySelector('.so-vb');
      if (bs) { const copia = b64(bytes); bs.hidden = false; bs.onclick = () => global.Android.salvarPdfBase64(x.nome, copia); }
      const pdf = await global.pdfjsLib.getDocument(bytes).promise; area.innerHTML = '';
      for (let i = 1; i <= Math.min(pdf.numPages, 40) && v.isConnected; i++) {
        const pg = await pdf.getPage(i), b1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(1600, area.clientWidth * 2) / b1.width }), c = doc.createElement('canvas');
        c.width = vp.width; c.height = vp.height; area.appendChild(c); await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      }
    } catch (e) { area.innerHTML = '<p>' + (e.message === 'pdf_apagado' ? 'Este PDF já foi apagado.' : e.name === 'PasswordException' ? 'Este PDF tem senha. Toque em Salvar para guardar o arquivo.' : 'Não consegui mostrar este PDF' + (v.querySelector('.so-vb:not([hidden])') ? ', o arquivo pode estar com defeito. Toque em Salvar para guardar.' : ' agora.')) + '</p>'; }
  }
  let abaPainel = 'inicio';
  async function abrirPainel(manter) {
    if (manter !== true) abaPainel = 'inicio';
    if ($('soPainel')) return;
    const p = doc.createElement('div'); p.id = 'soPainel';
    p.innerHTML = '<div class="so-pn"><div class="so-topo"><div class="so-pt"><button type="button" id="soPnV" aria-label="Voltar aos quadrados" hidden>‹</button><b id="soPnT">Painel do administrador</b><button type="button" id="soPnX" aria-label="Fechar">×</button></div></div><div id="soPnC" class="so-pcorpo"><p class="so-pvazio">Carregando…</p></div></div>';
    doc.body.appendChild(p); $('soPnX').onclick = () => p.remove();
    try {
      const j = await api('/admin/resumo'), t = j.total;
      const card = (n, r, cl, fk) => '<div class="so-pc so-clk ' + (cl || '') + '" data-f="' + (fk || '') + '" role="button"><b>' + n + '</b><span>' + r + '</span></div>';
      const avisos = j.avisos.length ? j.avisos.map(a => '<li class="so-av-' + esc(a.tipo) + '"><b>' + ({ assinou: 'Assinou', cancelou: 'Cancelou', venceu: 'Venceu', cortesia: 'Acesso liberado', cortesia_removida: 'Acesso removido', bloqueado: 'Bloqueado', desbloqueado: 'Desbloqueado' }[a.tipo] || esc(a.tipo)) + '</b> ' + esc(a.email) + (a.motivo ? '<small>' + esc(a.motivo) + '</small>' : '') + '<em>' + dataCurta(a.em) + '</em></li>').join('') : '<li class="so-pvazio">Nenhum aviso ainda.</li>';
      const grupo = x => /^(Pagando|Cancelou|Assinatura vencida)/.test(x.situacao) ? 'ass' : /^(No teste|Teste acabou|Sem teste)/.test(x.situacao) ? 'teste' : /^Acesso liberado/.test(x.situacao) ? 'lib' : 'outro';
      const cnt = { ass: 0, teste: 0, lib: 0 }; j.pessoas.forEach(x => { const g = grupo(x); if (cnt[g] !== undefined) cnt[g]++; });
      const cor = x => /^(Cancelou|Assinatura vencida|Bloqueado)|problema/.test(x) ? ' s-ruim' : /^No teste/.test(x) ? ' s-aviso' : /^(Teste acabou|Sem teste)/.test(x) ? ' s-neutro' : '';
      const agora = Date.now(), reais = n => 'R$ ' + (n * 9.99).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      const acabando = j.pessoas.filter(x => x.validoAte > agora && x.validoAte < agora + 3 * 86400000 && /^(No teste|Cancelou|Acesso liberado)/.test(x.situacao)).sort((a, b) => a.validoAte - b.validoAte);
      const falta = ms => { const d = Math.floor((new Date(ms).setHours(0, 0, 0, 0) - new Date(agora).setHours(0, 0, 0, 0)) / 86400000 + .5); return d <= 0 ? 'Acaba hoje' : d === 1 ? 'Acaba amanhã' : 'Acaba em ' + d + ' dias'; };
      const lista = j.pessoas.map(x => '<li class="so-cli" data-g="' + grupo(x) + '" data-sit="' + esc(x.situacao) + '" data-pe="' + (x.pdfErro || 0) + '" data-ua="' + (x.ultimaAtividade || 0) + '" data-b="' + esc((x.email + ' ' + x.situacao).toLowerCase()) + '"><div class="so-l1"><b>' + esc(x.email) + '</b><span class="so-st' + cor(x.situacao) + '">' + esc(x.situacao) + '</span></div>' +
        '<small>Válido até ' + (x.validoAte ? dataCurta(x.validoAte) : '—') + ' · Entrou em ' + dataCurta(x.criadoEm) + ' · Última atividade ' + dataCurta(x.ultimaAtividade) + '</small>' +
        '<small>Bipagens: <b>' + x.bipagens + '</b> certas, <b>' + x.bipagensErro + '</b> com erro · PDFs: <b>' + x.pdf + '</b> abertos, <b>' + x.pdfErro + '</b> com erro' + (x.cameraErro ? ' · Câmera com erro: <b>' + x.cameraErro + '</b>' : '') + '</small>' +
        (x.cancelamento ? '<small class="so-vm">' + esc(x.cancelamento) + '</small>' : '') + (x.ultimoErro ? '<small class="so-vm">Último erro: ' + esc(x.ultimoErro) + '</small>' : '') + '<div class="so-det" hidden>' + historicoDias(x) + '</div><div class="so-acoes">' + (x.telefone ? '<button type="button" class="so-ac so-ok" data-w="' + esc(x.telefone) + '">WhatsApp ' + esc(telBonito(x.telefone)) + '</button>' : '') + '<button type="button" class="so-ac so-ok" data-dias="' + esc(x.email) + '">Dias</button>' + (/^Pagando/.test(x.situacao) ? '<button type="button" class="so-ac" data-a="cancelar" data-e="' + esc(x.email) + '">Cancelar assinatura</button>' : '') + (x.situacao === 'Bloqueado' ? '<button type="button" class="so-ac so-ok" data-a="desbloquear" data-e="' + esc(x.email) + '">Desbloquear</button>' : '<button type="button" class="so-ac" data-a="bloquear" data-e="' + esc(x.email) + '">Bloquear</button>') + '</div></li>').join('');
      const secResumo = '<div class="so-din"><span>Entra por mês (valor cheio)</span><b>' + reais(t.pagando) + '</b><small>' + t.pagando + (t.pagando === 1 ? ' pessoa pagando' : ' pessoas pagando') + ' × R$ 9,99. A Google desconta a parte dela.</small></div><div class="so-pg">' + card(t.pagando, 'Pagando', 'so-ok', 'pag') + card(t.noTeste, 'No teste grátis', '', 'teste') + card(t.cancelaramComAcesso, 'Cancelaram (ainda com acesso)', 'so-ruim', 'canc') + card(t.assinaturaVencida, 'Assinatura vencida', 'so-ruim', 'venc') + card(t.testeAcabou, 'Teste acabou, não assinou', '', 'acabou') + card(t.ativos7dias, 'Usaram nos últimos 7 dias', '', 'ativos') + '</div><h4>Acabando nos próximos 3 dias</h4><ul class="so-pl">' + (acabando.length ? acabando.map(x => '<li><div class="so-l1"><b>' + esc(x.email) + '</b><span class="so-st s-aviso">' + falta(x.validoAte) + '</span></div><small>' + esc(x.situacao) + '</small></li>').join('') : '<li class="so-pvazio">Ninguém por enquanto.</li>') + '</ul>';
      const secAcesso = '<h4>Dar acesso grátis</h4><div class="so-cort"><input id="soCortEmail" type="email" placeholder="E-mail Google da pessoa" autocomplete="off" autocapitalize="none"><label class="so-lb" for="soCortDias">Quantos dias?</label><input id="soCortDias" type="number" inputmode="numeric" min="1" max="3650" value="30"><div class="so-atalhos">' + [7, 15, 30, 90, 365].map(d => '<button type="button" data-d="' + d + '">' + (d === 365 ? '1 ano' : d + ' dias') + '</button>').join('') + '</div><button type="button" id="soCortOk">Dar dias</button><div class="so-duplo"><button type="button" id="soCortTirar">Tirar dias</button><button type="button" id="soCortLivre">Sem limite</button></div><p id="soCortMsg" class="so-pvazio"></p></div>' + (j.cortesias && j.cortesias.length ? '<ul class="so-pl">' + j.cortesias.map(c => '<li><div class="so-l1"><b>' + esc(c.email) + '</b><span><button type="button" class="so-rm so-mexer" data-m="' + esc(c.email) + '">Mudar dias</button> <button type="button" class="so-rm" data-e="' + esc(c.email) + '">Remover</button></span></div><small>' + (c.ateEm > Date.now() + 3000 * 86400000 ? 'Sem limite' : 'Até ' + dataCurta(c.ateEm)) + '</small></li>').join('') + '</ul>' : '');
      const secEntrou = '<h4>Quem assinou e quem saiu</h4><ul class="so-pl">' + avisos + '</ul>';
      const secSug = '<h4>Sugestões dos clientes (' + ((j.sugestoes || []).length) + ')</h4><ul class="so-pl">' + ((j.sugestoes || []).length ? j.sugestoes.map(x => '<li><div class="so-l1"><b>' + esc(x.email) + '</b><em>' + dataCurta(x.em) + '</em></div><small style="white-space:pre-line;color:#10241a;font-size:.82rem">' + esc(x.texto) + '</small></li>').join('') : '<li class="so-pvazio">Nenhuma sugestão ainda.</li>') + '</ul>';
      const secAviso = '<h4>Aviso para todos no app</h4><div class="so-cort"><input id="soAvT" maxlength="60" placeholder="Título (opcional)" autocomplete="off"><textarea id="soAvX" maxlength="600" rows="3" placeholder="Mensagem que aparece uma vez para cada pessoa"></textarea><button type="button" id="soAvOk">Publicar aviso</button>' + (j.avisoApp ? '<button type="button" class="so-rm" id="soAvOff" style="padding:10px">Tirar o aviso atual do ar</button><p class="so-pvazio" style="margin:4px 0">No ar agora: ' + esc((j.avisoApp.titulo ? j.avisoApp.titulo + ' — ' : '') + j.avisoApp.texto) + '</p>' : '<p class="so-pvazio" style="margin:4px 0">Nenhum aviso no ar.</p>') + '<p id="soAvMsg" class="so-pvazio" style="margin:4px 0"></p></div>';
      const secPessoas = '<h4>Pessoas (' + t.contas + ')</h4><div id="soFiltro" class="so-filtro" hidden></div><div class="so-abas" id="soAbas"><button type="button" data-g="todos" class="on">Todos</button><button type="button" data-g="ass">Assinantes (' + cnt.ass + ')</button><button type="button" data-g="teste">Teste grátis (' + cnt.teste + ')</button><button type="button" data-g="lib">Liberados (' + cnt.lib + ')</button></div><input id="soPnB" type="search" placeholder="Buscar por e-mail ou situação" autocomplete="off"><ul class="so-pl" id="soPnL">' + lista + '</ul>';
      const rodape = '<p class="so-pvazio">Atualizado em ' + dataCurta(j.geradoEm) + '. O Google Play informa cancelamentos a cada poucas horas.</p>';
      /* PDFs e bipagens por pessoa (só contagens: o arquivo do cliente não sai do celular dele) */
      const semana = tipo => { let n = 0; const lim = new Date(agora - 7 * 86400000 - 3 * 3600000).toISOString().slice(0, 10).replace(/-/g, ''); j.pessoas.forEach(x => Object.entries(x.dias || {}).forEach(([d, v]) => { if (d > lim) n += v[tipo] || 0; })); return n; };
      const totPdf = j.pessoas.reduce((n, x) => n + (x.pdf || 0), 0), num = (n, r, cl) => '<div class="so-pc ' + (cl || '') + '"><b>' + n + '</b><span>' + r + '</span></div>';
      const zap = x => x.telefone ? '<div class="so-acoes"><button type="button" class="so-ac so-ok" data-w="' + esc(x.telefone) + '">WhatsApp ' + esc(telBonito(x.telefone)) + '</button></div>' : '';
      const comPdf = j.pessoas.filter(x => x.pdf || x.pdfErro), comErroPdf = comPdf.filter(x => x.pdfErro).sort((a, b) => b.pdfErro - a.pdfErro);
      const linhaPdf = x => '<li><div class="so-l1"><b>' + esc(x.email) + '</b><span class="so-st' + (x.pdfErro ? ' s-ruim' : '') + '">' + (x.pdfErro ? x.pdfErro + ' com erro' : 'Tudo certo') + '</span></div><small>Abriu <b>' + x.pdf + '</b>' + (x.pdf === 1 ? ' PDF' : ' PDFs') + ' · Última atividade ' + dataCurta(x.ultimaAtividade) + '</small>' + (x.pdfErro && x.ultimoErro ? '<small class="so-vm">Último erro: ' + esc(x.ultimoErro) + '</small>' : '') + (x.pdfErro ? zap(x) : '') + '</li>';
      const recebidos = j.pdfsEnviados || [], telDe = e => (j.pessoas.find(x => x.email === e) || {}).telefone;
      const listaReceb = '<h4>PDFs que os clientes enviaram (' + recebidos.length + ')</h4><ul class="so-pl">' + (recebidos.length ? recebidos.map((x, i) => '<li><div class="so-l1"><b>' + esc(x.nome) + '</b><em>' + dataCurta(x.em) + '</em></div><small>' + esc(x.email) + (x.versao ? ' · Radian ' + esc(x.versao) : '') + '</small>' + (x.erro ? '<small class="so-vm">' + esc(x.erro) + '</small>' : '') + '<div class="so-acoes"><button type="button" class="so-ac so-ok" data-vp="' + i + '">Abrir PDF</button>' + (telDe(x.email) ? '<button type="button" class="so-ac so-ok" data-w="' + esc(telDe(x.email)) + '">WhatsApp</button>' : '') + '<button type="button" class="so-ac" data-xp="' + i + '">Apagar</button></div></li>').join('') : '<li class="so-pvazio">Nenhum por enquanto. Quando um PDF der erro, o cliente pode enviar e ele aparece aqui.</li>') + '</ul>';
      const secPdf = '<div class="so-pg">' + num(totPdf, 'PDFs abertos', 'so-ok') + num(t.pdfErro, 'PDFs com erro', t.pdfErro ? 'so-ruim' : '') + num(semana('pdf_ok'), 'Abertos em 7 dias') + '</div>' + listaReceb + '<h4>Quem teve erro (' + comErroPdf.length + ')</h4><ul class="so-pl">' + (comErroPdf.length ? comErroPdf.map(linhaPdf).join('') : '<li class="so-pvazio">Nenhum PDF deu erro.</li>') + '</ul><h4>Quem abriu sem erro</h4><ul class="so-pl">' + (comPdf.filter(x => !x.pdfErro).sort((a, b) => b.pdf - a.pdf).map(linhaPdf).join('') || '<li class="so-pvazio">Ninguém ainda.</li>') + '</ul>';
      const comBip = j.pessoas.filter(x => x.bipagens || x.bipagensErro || x.cameraErro).sort((a, b) => b.bipagens - a.bipagens);
      const secBip = '<div class="so-pg">' + num(t.bipagens, 'Bipagens certas', 'so-ok') + num(t.bipagensErro, 'Com erro', t.bipagensErro ? 'so-ruim' : '') + num(semana('bipagem_ok'), 'Certas em 7 dias') + '</div><h4>Quem mais bipou</h4><ul class="so-pl">' + (comBip.map((x, i) => '<li><div class="so-l1"><b>' + (i + 1) + '. ' + esc(x.email) + '</b><span class="so-st">' + x.bipagens + '</span></div><small>' + x.bipagensErro + ' com erro' + (x.cameraErro ? ' · Câmera com erro: ' + x.cameraErro : '') + ' · Última atividade ' + dataCurta(x.ultimaAtividade) + '</small></li>').join('') || '<li class="so-pvazio">Ninguém bipou ainda.</li>') + '</ul>';
      const nSug = (j.sugestoes || []).length, nLib = (j.cortesias || []).length;
      /* [chave, título, conteúdo, número, legenda, ícone, alerta] */
      const abas = [
        ['resumo', 'Assinaturas', secResumo, reais(t.pagando), t.pagando + (t.pagando === 1 ? ' pagando' : ' pagando') + (acabando.length ? ' · ' + acabando.length + ' acabando' : ''), 'M3 7h18v11H3zM3 11h18M7 15h3'],
        ['pessoas', 'Pessoas', secPessoas, t.contas, t.ativos7dias + ' usaram em 7 dias', 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.200.8 3.5 2.800 3.5 5.5'],
        ['pdf', 'PDFs', secPdf, totPdf, recebidos.length ? recebidos.length + (recebidos.length === 1 ? ' recebido' : ' recebidos') : t.pdfErro ? t.pdfErro + ' com erro' : 'Nenhum erro', 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', recebidos.length > 0 || t.pdfErro > 0],
        ['bip', 'Bipagens', secBip, t.bipagens, t.bipagensErro + ' com erro', 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8'],
        ['dias', 'Dar ou tirar dias', secAcesso, nLib, nLib === 1 ? 'pessoa liberada' : 'pessoas liberadas', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 12.5v5M9.5 15h5'],
        ['entrou', 'Entrou e saiu', secEntrou, j.avisos.length, j.avisos.length ? 'último: ' + dataCurta(j.avisos[0].em).slice(0, 5) : 'nada ainda', 'M4 9h13l-3-3M20 15H7l3 3'],
        ['avisos', 'Avisar todos', secAviso, j.avisoApp ? 'No ar' : 'Nenhum', j.avisoApp ? 'toque para ver' : 'mensagem no app', 'M4 10v4h3l7 4V6L7 10zM17.5 9a4 4 0 0 1 0 6'],
        ['sug', 'Sugestões', secSug, nSug, nSug === 1 ? 'mensagem' : 'mensagens', 'M4 5h16v11H10l-4 4v-4H4z']
      ];
      const quadros = '<div class="so-quadros">' + abas.map(a => '<button type="button" class="so-q' + (a[6] ? ' so-alerta' : '') + '" data-ir="' + a[0] + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + a[5] + '"/></svg><span>' + a[1] + '</span><b>' + a[3] + '</b><small>' + esc(a[4]) + '</small></button>').join('') + '</div>';
      $('soPnC').innerHTML = '<div class="so-aba" data-aba="inicio">' + quadros + rodape + '</div>' + abas.map(a => '<div class="so-aba" data-aba="' + a[0] + '" hidden>' + a[2] + '</div>').join('');
      let rolagem = 0;
      const irAba = k => { if (abaPainel === 'inicio') rolagem = p.scrollTop; abaPainel = k; const a = abas.find(x => x[0] === k); doc.querySelectorAll('#soPainel .so-aba').forEach(x => { x.hidden = x.dataset.aba !== k; }); $('soPnT').textContent = a ? a[1] : 'Painel do administrador'; $('soPnV').hidden = !a; p.scrollTop = a ? 0 : rolagem; };
      p.voltar = () => { if (abaPainel === 'inicio') return false; irAba('inicio'); return true; };
      $('soPnV').onclick = () => p.voltar();
      doc.querySelectorAll('#soPainel .so-q').forEach(b => { b.onclick = () => irAba(b.dataset.ir); });
      irAba(abaPainel);
      const enviarCort = async (corpo, msg) => { const m = $('soCortMsg'); m.textContent = 'Enviando…'; try { await api('/admin/conceder', corpo); m.textContent = msg; setTimeout(() => { const p = $('soPainel'); if (p) p.remove(); abrirPainel(true); }, 900); } catch (e) { m.textContent = e.message === 'email_invalido' ? 'E-mail inválido.' : e.message === 'sem_dias' ? 'Essa pessoa não tem dias dados por você. O teste grátis e a assinatura paga não mudam por aqui.' : e.message === 'sem_limite' ? 'Essa pessoa está sem limite. Toque em Remover e depois dê os dias que quiser.' : 'Não consegui agora (' + e.message + ').'; } };
      const quantos = () => { const d = Number($('soCortDias').value); if (!Number.isInteger(d) || d < 1 || d > 3650) { $('soCortMsg').textContent = 'Digite de 1 a 3650 dias.'; return 0; } if (!$('soCortEmail').value.trim()) { $('soCortMsg').textContent = 'Digite o e-mail da pessoa.'; return 0; } return d; }, nd = d => d + (d === 1 ? ' dia' : ' dias');
      $('soCortOk').onclick = () => { const d = quantos(); if (d) enviarCort({ email: $('soCortEmail').value.trim(), dias: d }, 'Pronto: mais ' + nd(d) + '!'); };
      $('soCortTirar').onclick = async () => { const d = quantos(), email = $('soCortEmail').value.trim(); if (d && await perguntar({ titulo: 'Tirar ' + nd(d) + '?', texto: email, nao: 'Cancelar', sim: 'Tirar dias' })) enviarCort({ email, tirar: d }, 'Pronto: menos ' + nd(d) + '.'); };
      $('soCortLivre').onclick = async () => { const email = $('soCortEmail').value.trim(); if (!email) { $('soCortMsg').textContent = 'Digite o e-mail da pessoa.'; return; } if (await perguntar({ titulo: 'Dar acesso sem limite?', texto: email, nao: 'Cancelar', sim: 'Sem limite' })) enviarCort({ email, dias: 0 }, 'Acesso sem limite!'); };
      doc.querySelectorAll('#soPainel .so-atalhos button').forEach(b => { b.onclick = () => { $('soCortDias').value = b.dataset.d; }; });
      const mexer = email => { $('soCortEmail').value = email; $('soCortMsg').textContent = 'Escolha os dias e toque em Dar ou Tirar.'; $('soCortEmail').scrollIntoView({ block: 'center' }); $('soCortDias').select(); };
      doc.querySelectorAll('#soPainel .so-mexer').forEach(b => { b.onclick = () => mexer(b.dataset.m); });
      doc.querySelectorAll('#soPainel .so-rm[data-e]').forEach(b => { b.onclick = () => enviarCort({ email: b.dataset.e, remover: true }, 'Acesso removido.'); });
      doc.querySelectorAll('#soPainel .so-ac[data-w]').forEach(b => { b.onclick = () => { const a = doc.createElement('a'); a.href = 'https://wa.me/55' + b.dataset.w; a.target = '_self'; doc.body.appendChild(a); a.click(); a.remove(); }; });
      doc.querySelectorAll('#soPainel .so-ac[data-vp]').forEach(b => { b.onclick = () => verPdf(recebidos[b.dataset.vp]); });
      doc.querySelectorAll('#soPainel .so-ac[data-xp]').forEach(b => { b.onclick = async () => {
        const x = recebidos[b.dataset.xp]; if (!await perguntar({ perigo: true, lixo: true, titulo: 'Apagar este PDF?', texto: x.nome + '. Não dá para desfazer.', nao: 'Manter', sim: 'Apagar' })) return;
        b.disabled = true; b.textContent = 'Apagando…'; try { await api('/admin/pdf/apagar', { id: x.id }); const p = $('soPainel'); if (p) p.remove(); abrirPainel(true); } catch (er) { b.disabled = false; b.textContent = 'Não deu. Tentar de novo'; }
      }; });
      doc.querySelectorAll('#soPainel .so-ac[data-dias]').forEach(b => { b.onclick = () => { irAba('dias'); mexer(b.dataset.dias); }; });
      doc.querySelectorAll('#soPainel .so-ac[data-a]').forEach(b => { b.onclick = async () => {
        const e = b.dataset.e, a = b.dataset.a;
        const txt = { cancelar: 'Cancelar a assinatura de ' + e + '? A cobrança para; a pessoa mantém o acesso até o fim do período já pago.', bloquear: 'Bloquear ' + e + '? Ela perde o acesso ao app na hora, mesmo se estiver pagando.', desbloquear: 'Desbloquear ' + e + '?' }[a];
        if (!await perguntar({ perigo: a !== 'desbloquear', titulo: { cancelar: 'Cancelar assinatura?', bloquear: 'Bloquear pessoa?', desbloquear: 'Desbloquear pessoa?' }[a], texto: txt, nao: 'Voltar', sim: { cancelar: 'Cancelar assinatura', bloquear: 'Bloquear', desbloquear: 'Desbloquear' }[a] })) return;
        b.disabled = true; b.textContent = 'Aguarde…';
        try { if (a === 'cancelar') await api('/admin/cancelar', { email: e }); else await api('/admin/bloquear', { email: e, desbloquear: a === 'desbloquear' }); const p = $('soPainel'); if (p) p.remove(); abrirPainel(true); }
        catch (er) { b.disabled = false; b.textContent = 'Não deu (' + er.message + ')'; }
      }; });
      let grupoSel = 'todos', cardSel = '';
      const testes = { pag: li => /^Pagando/.test(li.dataset.sit), teste: li => /^No teste/.test(li.dataset.sit), canc: li => /^Cancelou/.test(li.dataset.sit), venc: li => /^Assinatura vencida/.test(li.dataset.sit), acabou: li => /^Teste acabou/.test(li.dataset.sit), ativos: li => Number(li.dataset.ua) > Date.now() - 7 * 86400000, pdferro: li => Number(li.dataset.pe) > 0 };
      const filtrar = () => { const q = ($('soPnB').value || '').toLowerCase().trim(); let n = 0; doc.querySelectorAll('#soPnL li').forEach(li => { const ok = (grupoSel === 'todos' || li.dataset.g === grupoSel) && (!cardSel || testes[cardSel](li)) && (!q || li.dataset.b.includes(q)); li.style.display = ok ? '' : 'none'; if (ok) n++; });
        const fl = $('soFiltro'); if (cardSel) { const c = doc.querySelector('#soPainel .so-clk[data-f="' + cardSel + '"] span'); fl.hidden = false; fl.innerHTML = '<span>Mostrando: <b>' + esc(c ? c.textContent : '') + '</b> (' + n + ')</span><button type="button" id="soFiltroX">Limpar</button>'; $('soFiltroX').onclick = () => { cardSel = ''; doc.querySelectorAll('#soPainel .so-clk').forEach(x => x.classList.remove('on')); filtrar(); }; } else fl.hidden = true; };
      doc.querySelectorAll('#soPainel .so-clk').forEach(c => { c.onclick = () => { cardSel = cardSel === c.dataset.f ? '' : c.dataset.f; grupoSel = 'todos'; doc.querySelectorAll('#soAbas button').forEach(x => x.classList.toggle('on', x.dataset.g === 'todos')); doc.querySelectorAll('#soPainel .so-clk').forEach(x => x.classList.toggle('on', x === c && !!cardSel)); filtrar(); if (cardSel) irAba('pessoas'); }; });
      doc.querySelectorAll('#soPnL li.so-cli').forEach(li => { li.onclick = e => { if (e.target.closest('button')) return; const d = li.querySelector('.so-det'); d.hidden = !d.hidden; li.classList.toggle('aberto', !d.hidden); }; });
      $('soPnB').oninput = filtrar;
      doc.querySelectorAll('#soAbas button').forEach(b => { b.onclick = () => { grupoSel = b.dataset.g; doc.querySelectorAll('#soAbas button').forEach(x => x.classList.toggle('on', x === b)); filtrar(); }; });
      const enviarAviso = async (corpo, msg) => { const m = $('soAvMsg'); m.textContent = 'Enviando…'; try { await api('/admin/aviso-app', corpo); m.textContent = msg; setTimeout(() => { const p = $('soPainel'); if (p) p.remove(); abrirPainel(true); }, 900); } catch (e) { m.textContent = e.message === 'texto_invalido' ? 'Escreva a mensagem (de 3 a 600 letras).' : 'Não consegui agora (' + e.message + ').'; } };
      $('soAvOk').onclick = () => enviarAviso({ titulo: $('soAvT').value, texto: $('soAvX').value }, 'Aviso publicado! Cada pessoa vê uma vez ao abrir o app.');
      if ($('soAvOff')) $('soAvOff').onclick = () => enviarAviso({ desligar: true }, 'Aviso tirado do ar.');
    } catch (e) { $('soPnC').innerHTML = '<p class="so-pvazio">Não consegui abrir o painel agora (' + esc(e.message) + ').</p>'; }
  }
  /* Dados da conta Google para o topo da tela e para a folha "Minha conta" */
  function dadosConta() {
    const a = lerAcesso(), p = perfil(), nome = p.nome || (p.email || 'Minha conta').split('@')[0];
    let curto, longo, detalhe, fim = false;
    if (a.cortesia && !a.pago) { const livre = a.expiraEm > Date.now() + 3000 * 86400000; curto = 'Acesso liberado'; longo = 'Acesso liberado'; detalhe = livre ? 'Seu acesso foi liberado sem custo.' : 'Seu acesso foi liberado sem custo até ' + new Date(a.expiraEm).toLocaleDateString('pt-BR') + '.'; }
    else if (a.pago) { curto = 'Assinatura ativa'; longo = 'Assinatura ativa'; detalhe = 'R$ 9,99 por mês, cobrado automaticamente pela Google Play. Cancele quando quiser em Play Store → Pagamentos e assinaturas → Assinaturas.'; }
    else {
      const dias = Math.max(1, Math.ceil((a.expiraEm - Date.now()) / 86400000)); fim = dias <= 3;
      curto = 'Teste · ' + dias + (dias === 1 ? ' dia' : ' dias'); longo = 'Teste grátis · ' + dias + (dias === 1 ? ' dia restante' : ' dias restantes');
      detalhe = 'Seu teste grátis vai até ' + new Date(a.expiraEm).toLocaleDateString('pt-BR') + '. Depois, para continuar, assine por R$ 9,99 por mês, cobrado automaticamente pela Google Play.';
    }
    const pn = nome.trim().split(/\s+/)[0] || nome;
    return { nome, primeiro: pn, ini: (nome.trim()[0] || 'R').toUpperCase(), foto: p.foto || '', email: p.email || '', curto, longo, detalhe, fim };
  }
  const avatar = d => '<div class="so-av">' + (d.foto ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(d.foto) + '">' : '') + '<span>' + esc(d.ini) + '</span></div>';
  function semFoto(raiz) { const im = raiz.querySelector('img'); if (im) im.onerror = () => im.remove(); }
  /* Conta no topo da tela principal: foto + nome + situação do plano */
  function plano() {
    const barra = $('elTopNav'); if (!barra) return;
    const velho = $('soPlano'); if (velho) velho.remove();
    let el = $('soChip'); if (!el) { el = doc.createElement('button'); el.id = 'soChip'; el.type = 'button'; el.setAttribute('aria-label', 'Minha conta'); el.onclick = abrirConta; barra.appendChild(el); }
    const a = lerAcesso();
    if (!sessao() || !a.ativo) { el.style.display = 'none'; el.dataset.k = ''; return; }
    const d = dadosConta(), k = [d.nome, d.foto, d.curto, d.fim].join('|');
    el.style.display = 'flex'; el.classList.toggle('so-fim', d.fim);
    if (el.dataset.k === k) return;
    el.dataset.k = k;
    el.innerHTML = avatar(d) + '<span class="so-cn"><b>' + esc(d.primeiro) + '</b><small>' + esc(d.curto) + '</small></span>';
    semFoto(el);
  }
  /* Telefone do cliente (opcional). null = o servidor ainda não respondeu; '' = não informou */
  const telSalvo = () => { try { const t = JSON.parse(LS.getItem('so_tel') || 'null'); return t && t.c === contaId() ? t.t : null; } catch (_) { return null; } };
  const telBonito = t => { const n = String(t || '').replace(/\D/g, '').slice(0, 11); return n.length < 3 ? n : '(' + n.slice(0, 2) + ') ' + (n.length > 10 ? n.slice(2, 7) + '-' + n.slice(7) : n.length > 6 ? n.slice(2, 6) + '-' + n.slice(6) : n.slice(2)); };
  function abrirTelefone(sozinho) {
    if ($('soBoas')) return;
    const atual = telSalvo() || '', m = doc.createElement('div'); m.id = 'soBoas';
    m.innerHTML = '<div class="so-bc"><h2>' + (atual ? 'Seu telefone' : 'Qual é o seu telefone?') + '</h2><p class="so-b1">Usamos só para falar com você sobre a sua conta e ajudar no suporte. Ninguém mais vê.</p><input id="soTelCampo" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="19" placeholder="(11) 98888-7777" aria-label="Telefone com DDD" style="width:100%;box-sizing:border-box;margin:10px 0 4px;padding:14px;border:1px solid #cfe0d5;border-radius:12px;font:700 1.15rem system-ui,Roboto,sans-serif;text-align:center"><p id="soTelMsg" class="so-b1" role="status" style="min-height:1.2em;font-size:.85rem;margin:0 0 8px"></p><button type="button" id="soTelOk">Salvar</button>' + (atual ? '<button type="button" id="soTelTirar" style="background:transparent;color:#b3261e;box-shadow:none;margin-top:6px">Apagar meu telefone</button>' : '') + '<button type="button" id="soSugFechar" style="background:transparent;color:#5c6f64;box-shadow:none;margin-top:6px">' + (sozinho ? 'Agora não' : 'Fechar') + '</button></div>';
    doc.body.appendChild(m);
    const campo = $('soTelCampo'), msg = $('soTelMsg'); campo.value = telBonito(atual);
    campo.oninput = () => { if (campo.selectionStart === campo.value.length) campo.value = telBonito(campo.value.replace(/^\s*\+\s*55/, '')); msg.textContent = ''; };
    $('soSugFechar').onclick = () => { if (sozinho) LS.setItem('so_tel_dep', String(Date.now() + 7 * 86400000)); m.remove(); };
    const enviar = async (telefone, aviso) => {
      msg.textContent = 'Salvando…'; $('soTelOk').disabled = true;
      try { const j = await api('/conta/telefone', { telefone }); LS.setItem('so_tel', JSON.stringify({ c: contaId(), t: j.telefone })); if (!j.telefone) LS.setItem('so_tel_dep', String(Date.now() + 60 * 86400000)); msg.textContent = aviso; setTimeout(() => m.remove(), 900); }
      catch (e) { $('soTelOk').disabled = false; msg.textContent = e.message === 'telefone_invalido' ? 'Confira o número: DDD + telefone.' : 'Não consegui salvar agora. Tente de novo com internet.'; }
    };
    $('soTelOk').onclick = () => { const n = campo.value.replace(/\D/g, ''); if (n.length < 10) { msg.textContent = 'Digite o DDD e o número.'; campo.focus(); return; } enviar(n, 'Telefone salvo!'); };
    campo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); campo.blur(); $('soTelOk').click(); } };
    if ($('soTelTirar')) $('soTelTirar').onclick = () => enviar('', 'Telefone apagado.');
  }
  /* Pede uma vez, com a tela livre (sem rota aberta); "Agora não" só volta a perguntar depois de 7 dias */
  function pedirTelefone() {
    if (!sessao() || telSalvo() !== '' || Number(LS.getItem('so_tel_dep') || 0) > Date.now()) return;
    const ab = $('splashScreenPs2'), rota = $('areaExecucao'), pdf = $('pdfLoadingScreen');
    if ($('soBoas') || $('soPainel') || $('soSheet') || $('soConf') || $('soPolit') || (ab && getComputedStyle(ab).display !== 'none') || (rota && getComputedStyle(rota).display !== 'none') || (pdf && pdf.classList.contains('active'))) return;
    abrirTelefone(true);
  }
  /* Folha "Minha conta": dados, plano e sair */
  function abrirConta() {
    if ($('soSheet') || !sessao()) return;
    const d = dadosConta(), m = doc.createElement('div'); m.id = 'soSheet';
    m.innerHTML = '<div class="so-sh">' + avatar(d) + '<h3>' + esc(d.nome) + '</h3><div class="so-em">' + esc(d.email) + '</div><span class="so-pill' + (d.fim ? ' so-fim' : '') + '">' + esc(d.longo) + '</span><p class="so-det">' + esc(d.detalhe) + '</p>' + (telSalvo() !== null ? '<button type="button" class="so-fechar so-tel">' + (telSalvo() ? 'Telefone: ' + esc(telBonito(telSalvo())) : 'Informar meu telefone') + '</button>' : '') + (LS.getItem('so_admin') === '1' ? '<button type="button" class="so-adm">Painel do administrador</button>' : '') + '<button type="button" class="so-sair">Sair da conta</button><button type="button" class="so-fechar">Fechar</button><button type="button" class="so-excluir">Excluir minha conta</button></div>';
    doc.body.appendChild(m); semFoto(m);
    const fechar = () => m.remove();
    m.onclick = ev => { if (ev.target === m) fechar(); };
    m.querySelector('.so-fechar:not(.so-tel)').onclick = fechar;
    const bt = m.querySelector('.so-tel'); if (bt) bt.onclick = () => { fechar(); abrirTelefone(); };
    const ba = m.querySelector('.so-adm'); if (ba) ba.onclick = () => { fechar(); abrirPainel(); };
    m.querySelector('.so-sair').onclick = () => { fechar(); global.sairDoApp(); };
    m.querySelector('.so-excluir').onclick = () => { fechar(); excluirConta(); };
  }
  /* Aviso do administrador para todos: aparece uma vez por aviso */
  function abrirSugestao() {
    if ($('soBoas')) return;
    const m = doc.createElement('div'); m.id = 'soBoas';
    m.innerHTML = '<div class="so-bc"><h2>Sua opinião importa</h2><p class="so-b1">Conte o que está bom, o que está ruim ou o que podemos melhorar no Radian.</p><textarea id="soSugTx" maxlength="800" rows="5" placeholder="Escreva aqui…" style="width:100%;box-sizing:border-box;margin:10px 0 4px;padding:12px;border:1px solid #cfe0d5;border-radius:12px;font:500 .95rem system-ui,Roboto,sans-serif;resize:none"></textarea><p id="soSugMsg" class="so-b1" style="min-height:1.2em;font-size:.82rem;margin:0 0 8px"></p><button type="button" id="soSugEnviar">Enviar</button><button type="button" id="soSugFechar" style="background:transparent;color:#5c6f64;box-shadow:none;margin-top:6px">Cancelar</button></div>';
    doc.body.appendChild(m);
    $('soSugFechar').onclick = () => m.remove();
    $('soSugEnviar').onclick = async () => {
      const t = $('soSugTx').value.trim(), msg = $('soSugMsg');
      if (t.length < 3) { msg.textContent = 'Escreva pelo menos uma frase.'; return; }
      $('soSugEnviar').disabled = true; msg.textContent = 'Enviando…';
      try { await api('/feedback', { texto: t }); msg.textContent = 'Obrigado! Sua mensagem foi enviada.'; setTimeout(() => m.remove(), 1400); }
      catch (e) { $('soSugEnviar').disabled = false; msg.textContent = 'Não consegui enviar agora. Tente de novo mais tarde.'; }
    };
  }
  const avisoSalvo = () => { try { return JSON.parse(LS.getItem('so_aviso') || 'null'); } catch (_) { return null; } };
  function mostrarAviso(a) {
    const m = doc.createElement('div'); m.id = 'soBoas';
    m.innerHTML = '<div class="so-bc"><div class="so-bi"><svg viewBox="0 0 24 24"><path d="M12 4v9M12 17.5v.5"/></svg></div>' + (a.titulo ? '<h2>' + esc(a.titulo) + '</h2>' : '') + '<p class="so-b1" style="white-space:pre-line">' + esc(a.texto) + '</p><button type="button" id="soBoasOk">Entendi</button></div>';
    doc.body.appendChild(m);
    $('soBoasOk').onclick = () => { LS.setItem('so_avl_' + a.id, '1'); m.remove(); sino(); };
  }
  /* Aviso do administrador: aparece sozinho uma vez; depois fica no sininho para reler */
  function avisoDoDono() {
    const ab = $('splashScreenPs2'); if ($('soBoas') || $('soPainel') || !sessao() || (ab && getComputedStyle(ab).display !== 'none')) return;
    const a = avisoSalvo(); if (!a || !a.id) return;
    const chave = 'so_avv_' + a.id; if (LS.getItem(chave)) return; LS.setItem(chave, '1');
    mostrarAviso(a);
  }
  /* Sininho de avisos, no canto superior direito, na linha do menu e da logo */
  function sino() {
    let b = $('soSino'); const a = avisoSalvo(), ab = $('splashScreenPs2');
    const ok = !!(a && a.id && sessao() && acessoValido() && !(ab && getComputedStyle(ab).display !== 'none') && !$('soEntrar').style.display.includes('flex'));
    if (!b) {
      if (!ok) return;
      b = doc.createElement('button'); b.type = 'button'; b.id = 'soSino'; b.setAttribute('aria-label', 'Avisos');
      b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg><i></i>';
      b.onclick = () => { const x = avisoSalvo(); if (x && !$('soBoas')) mostrarAviso(x); };
      doc.body.appendChild(b);
    }
    b.style.display = ok ? 'flex' : 'none';
    b.classList.toggle('novo', ok && !LS.getItem('so_avl_' + a.id));
  }
  /* Parabéns quando o administrador libera dias: aparece uma vez por presente (muda se ele der mais dias) */
  function presente() {
    if ($('soBoas') || !sessao()) return;
    const a = lerAcesso(); if (!a.cortesia || a.pago) return;
    const chave = 'so_pres_' + (contaId() || 'x'), marca = String(Math.round(a.expiraEm / 60000));
    const vista = Number(LS.getItem(chave) || 0); if (vista === Number(marca)) return; LS.setItem(chave, marca);
    if (vista > Number(marca)) return; /* tirou dias: não dá parabéns */
    const dias = Math.max(1, Math.ceil((a.expiraEm - Date.now()) / 86400000)), livre = a.expiraEm > Date.now() + 3000 * 86400000;
    const p = perfil(), nome = (p.nome || '').split(' ')[0];
    const m = doc.createElement('div'); m.id = 'soBoas';
    m.innerHTML = '<div class="so-bc"><div class="so-bi"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2>' + (nome ? 'Parabéns, ' + esc(nome) + '!' : 'Parabéns!') + '</h2><p class="so-b1">' + (livre ? 'Você recebeu <b>acesso sem limite</b> ao Radian, de graça.' : 'Agora você tem <b>' + dias + (dias === 1 ? ' dia' : ' dias') + ' grátis</b> no Radian, com tudo liberado.') + '</p>' + (livre ? '' : '<ul><li>Seu acesso vai até <b>' + new Date(a.expiraEm).toLocaleDateString('pt-BR') + '</b>.</li><li>Depois disso, para continuar, assine por <b>R$ 9,99 por mês</b>. A cobrança é automática, pela Google Play, e você cancela quando quiser.</li></ul>') + '<button type="button" id="soBoasOk">Entendi, começar</button></div>';
    doc.body.appendChild(m);
    $('soBoasOk').onclick = () => m.remove();
  }
  /* Boas-vindas logo depois de entrar: o que acontece depois do teste grátis */
  function boasVindas() {
    if ($('soBoas')) return;
    /* aparece uma única vez por conta neste aparelho (não é apagado ao sair da conta) */
    const chave = 'so_boas_' + (contaId() || 'x'); if (LS.getItem(chave)) return; LS.setItem(chave, '1');
    const p = perfil(), nome = (p.nome || '').split(' ')[0];
    const m = doc.createElement('div'); m.id = 'soBoas';
    m.innerHTML = '<div class="so-bc"><div class="so-bi"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2>' + (nome ? 'Bem-vindo, ' + esc(nome) + '!' : 'Bem-vindo!') + '</h2><p class="so-b1">Seu teste grátis de <b>10 dias</b> já começou, com tudo liberado.</p><ul><li>Depois dos 10 dias, para continuar usando, assine o Radian por <b>R$ 9,99 por mês</b>.</li><li>A cobrança é <b>automática</b>, todo mês, no cartão da sua conta Google Play.</li><li>Cancele quando quiser, pela Play Store: Perfil → Pagamentos e assinaturas → Assinaturas.</li></ul><button type="button" id="soBoasOk">Entendi, começar</button></div>';
    doc.body.appendChild(m);
    $('soBoasOk').onclick = () => m.remove();
  }
  function telaDeEntrada() {
    const e = doc.createElement('div'); e.id = 'soEntrar';
    e.innerHTML = '<div id="soEntrarTopo" style="flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center"><img src="assets/brand/radian-mark-green.png" alt="" style="width:130px;height:130px;margin:0 auto 4px;display:block"><div>' + nomeRadian(210, '#07a31a') + '</div><p class="so-sub" style="margin:14px 0 0" id="soSub"></p><div id="soInfo"></div><p id="soMsg" style="margin:12px 14px 0;color:#b3261e;font-weight:700;font-size:.95rem"></p></div>' +
      '<div id="soBotoesLogin"><button type="button" class="so-botao" id="soGoogle">Continuar com Google</button>' + (MODO_TESTE ? '<button type="button" class="so-botao so-fraco" id="soTeste">Entrar sem conta (modo teste)</button>' : '') + '</div>' +
      '<div id="soBotoesAssinar" style="display:none"><button type="button" class="so-botao" id="soAssinar">Assinar por R$ 9,99/mês</button><button type="button" class="so-botao so-fraco" id="soJaAssinei">Já assinei</button></div>' +
      '<div class="so-pe"><button type="button" id="soEntZap">Ajuda pelo WhatsApp</button><button type="button" id="soEntPolit">Privacidade</button></div>';
    doc.body.appendChild(e);
    /* evita recriar o conteúdo (e reiniciar a animação) a cada checagem se nada mudou */
    const dh = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    ['soSub', 'soInfo'].forEach(id => { const el = $(id); Object.defineProperty(el, 'innerHTML', { get() { return dh.get.call(this); }, set(v) { if (this.__h !== v) { this.__h = v; dh.set.call(this, v); } } }); });
    $('soGoogle').onclick = () => { if (nativo('entrarContaGoogleV81')) { abrindo = true; ver(); setTimeout(() => { abrindo = false; ver(); }, 4000); global.Android.entrarContaGoogleV81(); } else aviso('O login com Google funciona no aplicativo da loja.'); };
    $('soEntZap').onclick = abrirZap; $('soEntPolit').onclick = abrirPolitica;
    $('soJaAssinei').onclick = async () => {
      if (!nativo('restaurarAssinaturaRadian')) return aviso('A assinatura funciona no aplicativo da loja.');
      aviso('Procurando sua assinatura…');
      try { const j = await api('/assinatura/estado'); guardarAcesso(j); if (j.acesso) { aviso('Assinatura ativa. Bem-vindo ao Radian!'); return ver(); } if (j.bloqueado) return aviso('Sua conta está bloqueada. Fale com o suporte.'); }
      catch (_) { return aviso('Sem internet agora. Conecte e toque em "Já assinei" de novo.'); }
      restaurar(true);
    };
    if ($('soTeste')) $('soTeste').onclick = () => { LS.setItem('rt_local', '1'); ver(); };
    $('soAssinar').onclick = async () => { if (!nativo('assinarRadian')) return aviso('A assinatura funciona no aplicativo da loja.'); global.Android.assinarRadian(await sha256(contaId())); };
    ver = () => {
      marcarRelogio();
      const tela = $('telaBloqueio');
      const liberado = LS.getItem('rt_local') === '1' || acessoValido();
      plano();
      if (liberado && lerAcesso().cortesia) presente();
      if (liberado) avisoDoDono();
      if (liberado) pedirTelefone();
      sino();
      if (liberado) { if (tela) tela.style.setProperty('display', 'none', 'important'); e.style.display = 'none'; return; }
      const ab = $('splashScreenPs2'); if (ab && getComputedStyle(ab).display !== 'none') { e.style.display = 'none'; return; } /* deixa a abertura (logo girando) aparecer antes da tela de entrada */
      const precisaAssinar = !!sessao() && !entrando; if (precisaAssinar) tentarLiberar();
      const carregando = entrando || abrindo;
      $('soBotoesLogin').style.display = !precisaAssinar && !carregando ? 'block' : 'none';
      $('soBotoesAssinar').style.display = precisaAssinar ? 'block' : 'none';
      if (!$('soVoltar')) {
      const voltar = doc.createElement('button'); voltar.type = 'button'; voltar.id = 'soVoltar'; voltar.setAttribute('aria-label', 'Voltar e trocar de conta'); voltar.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'; voltar.onclick = () => global.sairDoApp(); e.appendChild(voltar);
      }
      $('soVoltar').style.display = precisaAssinar ? 'flex' : 'none';
      $('soSub').innerHTML = carregando ? '<span class="so-pts"><i></i><i></i><i></i></span>' : precisaAssinar ? '<b style="color:#10241a;font-size:1.05rem">' + (lerAcesso().ativo && lerAcesso().pago ? 'Precisamos confirmar sua assinatura.<br>Conecte à internet e toque em "Já assinei".' : LS.getItem('so_tc') === '1' ? 'Seu acesso liberado terminou' : lerAcesso().testeNegado ? 'Não é possível usar o teste grátis neste aparelho' : lerAcesso().testeJaUsado ? 'Seu teste grátis terminou' : 'Assine para continuar') + '</b>' : '<b class="so-chamada">Teste agora mesmo<br>10 dias grátis</b><span class="so-depois">Depois, R$ 9,99 por mês, só se você assinar.</span>';
      $('soInfo').innerHTML = carregando ? '' : precisaAssinar
        ? '<div class="so-plano"><div class="so-pt">ASSINATURA RADIAN</div><div class="so-preco"><b>R$ 9,99</b><span> /mês</span></div><ul><li>Bipagem de pacotes sem limite</li><li>Aviso por voz de parada múltipla</li><li>Cancele quando quiser</li></ul></div><p class="so-legal"><b>Haverá cobrança.</b> A assinatura é cobrada todo mês na sua conta do Google Play e renova sozinha até você cancelar. Para cancelar: Google Play → Perfil → Pagamentos e assinaturas → Assinaturas → Radian. O teste grátis vale uma única vez por conta Google.</p>'
        : '';
      e.style.display = 'flex';
    };
    ver(); setInterval(ver, 700);
    if (sessao()) { if (!LS.getItem('so_dono')) LS.setItem('so_dono', contaId()); conferirAssinatura(true).then(ver); }
    if (LS.getItem('so_pos_login')) { LS.removeItem('so_pos_login'); const a = lerAcesso(); if (a.ativo && a.teste && !a.pago) boasVindas(); }
    const voltei = () => { if (!doc.hidden && sessao() && !acessoValido()) { ultimaConferida = Math.min(ultimaConferida, Date.now() - 55000); conferidas = 0; } };
    doc.addEventListener('visibilitychange', voltei); global.addEventListener('online', voltei);
    setInterval(() => { if (sessao()) conferirAssinatura(false).then(ver); }, 6 * 3600 * 1000);
  }
  if (doc.readyState === 'complete') montar(); else global.addEventListener('load', montar, { once: true });
})(window);

// build da loja com o endereco do servidor de assinatura (17/12/2026)
