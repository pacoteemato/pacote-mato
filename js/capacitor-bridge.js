/* Ponte entre o app web e o APK (Capacitor).
 * Só ativa dentro do aplicativo instalado. Recria o objeto window.Android que o app já usa
 * (login/vínculo Google, salvar PDF), usando plugins do Capacitor. No navegador não faz nada. */
(function pontePacoteEMatoCapacitor(global) {
  'use strict';
  const cap = global.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return;
  if (global.Android) return; // já existe uma ponte nativa própria

  // Cole aqui o "Web client ID" do Google (Firebase > Authentication > Google). Veja apk/LEIA-ME-GOOGLE.md
  const GOOGLE_WEB_CLIENT_ID = 'COLE_AQUI.apps.googleusercontent.com';

  const plugins = () => cap.Plugins || {};
  let googleIniciado = false;

  function aviso(texto) {
    if (typeof global.notificar === 'function') global.notificar(texto);
    else console.warn(texto);
  }

  function traduzirErro(e) {
    const texto = String(e?.message || e || '');
    if (/cancel|dismiss|closed|12501|16/i.test(texto)) return 'Seleção Google cancelada.';
    if (/28444|10:|DEVELOPER_ERROR|developer/i.test(texto)) return 'Login Google não configurado para este aparelho (SHA-1 ou Web client ID). Avise o suporte.';
    if (/network|internet|timeout/i.test(texto)) return 'Sem internet. Conecte-se e tente de novo.';
    return texto || 'Não foi possível entrar com o Google.';
  }

  async function obterTokenGoogle() {
    const login = plugins().SocialLogin;
    if (!login) throw new Error('Login Google indisponível neste aparelho.');
    if (!/\.apps\.googleusercontent\.com$/.test(GOOGLE_WEB_CLIENT_ID) || GOOGLE_WEB_CLIENT_ID.startsWith('COLE_AQUI')) {
      throw new Error('O login Google ainda não foi configurado neste aplicativo.');
    }
    if (!googleIniciado) {
      await login.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID } });
      googleIniciado = true;
    }
    const resposta = await login.login({ provider: 'google', options: { scopes: ['email', 'profile'] } });
    const token = resposta?.result?.idToken;
    if (!token) throw new Error('O Google não devolveu a identificação. Tente novamente.');
    return token;
  }

  function pedirGoogle(nomeAlvo) {
    obterTokenGoogle()
      .then(token => global[nomeAlvo]?.receberToken?.(token))
      .catch(e => global[nomeAlvo]?.erro?.(traduzirErro(e)));
  }

  async function salvarPdf(nome, base64) {
    const { Filesystem, Share } = plugins();
    if (!Filesystem) throw new Error('Salvar arquivos indisponível neste aparelho.');
    const arquivo = String(nome || 'Pacote-E-Mato-Rota.pdf').replace(/[\\/:*?"<>|]/g, '-');
    const salvo = await Filesystem.writeFile({ path: arquivo, data: String(base64), directory: 'CACHE' });
    if (Share) await Share.share({ title: arquivo, url: salvo.uri, dialogTitle: 'Salvar ou enviar PDF' });
    else aviso('PDF salvo.');
  }

  global.Android = {
    vincularContaGoogle: () => pedirGoogle('PEMATO_VINCULO_GOOGLE_V81'),
    entrarContaGoogleV81: () => pedirGoogle('PEMATO_LOGIN_GOOGLE_V81'),
    salvarPdfBase64: (nome, base64) => { salvarPdf(nome, base64).catch(e => aviso(e?.message || 'Não foi possível salvar o PDF.')); },
    // Recursos que o app antigo tinha e que o APK novo ainda não usa (ficam sem efeito, sem erro):
    solicitarArquivoCompartilhado: () => {},
    confirmarArquivoCompartilhado: () => {},
    atualizarRotaPendente: () => {}
  };
})(window);
