/* Durable Object (SQLite) que serializa o contador. Uma instância global: env.CONSUMO.idFromName('global').
 * Requer binding e migration (ver wrangler-consumo.exemplo.toml). NÃO publicado. */
import { estadoInicial, reservar, concluir, resumo, registrarErro } from './consumo.js';

export class ConsumoDO {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.est = null;
    this.cfg = { cotaDiariaOficial: Number(env.GEOAPIFY_COTA_DIARIA || 3000), fracaoOperacional: Number(env.CONSUMO_FRACAO || 0.9) };
    ctx.blockConcurrencyWhile(async () => { this.est = (await ctx.storage.get('estado')) || estadoInicial(Date.now()); });
  }
  async fetch(req) {
    const url = new URL(req.url), agora = Date.now(); let corpo = {};
    if (req.method === 'POST') { try { corpo = await req.json(); } catch (_) {} }
    let saida;
    // Toda a leitura/modificação abaixo é síncrona sobre this.est: o Cloudflare não intercala outra requisição no meio.
    if (url.pathname === '/reservar') saida = reservar(this.est, corpo, agora, this.cfg);
    else if (url.pathname === '/concluir') saida = concluir(this.est, corpo.reservaId, Number(corpo.status), agora);
    else if (url.pathname === '/erro') { registrarErro(this.est, agora, String(corpo.codigo || 'erro').slice(0, 60), corpo.detalhe); saida = { ok: true }; }
    else if (url.pathname === '/resumo') return Response.json(resumo(this.est, agora, this.cfg));
    else return new Response('not found', { status: 404 });
    // Pedido NEGADO não grava no armazenamento (só em memória): um ataque de requisições não consome a cota gratuita de escritas do Durable Object.
    if (url.pathname !== '/reservar' || saida.ok) await this.ctx.storage.put('estado', this.est);
    return Response.json(saida);
  }
}
