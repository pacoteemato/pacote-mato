/* Correções manuais de posição feitas pelo entregador, lembradas para entregas futuras no MESMO endereço (logradouro + número + cidade).
 * Ficam só no aparelho (localStorage). Nunca são aplicadas a endereços sem número, nem quando CEP/bairro conhecidos divergem. */
(function (root, factory) { const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianCorrecoes = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function (root) {
  'use strict';
  const CHAVE = 'radian_correcoes_enderecos_v1', MAX = 3000;
  const sa = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/(?:[^\p{L}\p{M}\p{N}]|[ªºµ²³¹¼½¾])+/gu, ' ').replace(/\s+/g, ' ').trim();
  const dig = t => String(t || '').replace(/\D+/g, '');
  const chave = p => { if (!p) return null; const rua = sa(p.logradouro), num = dig(p.numero); if (!rua || !num) return null; return rua + '|' + num + '|' + sa(p.cidade); };
  function ler(st) { try { return JSON.parse((st || root.localStorage).getItem(CHAVE) || '{}') || {}; } catch (_) { return {}; } }
  function gravar(obj, st) { try { (st || root.localStorage).setItem(CHAVE, JSON.stringify(obj)); return true; } catch (_) { return false; } }
  function salvar(p, lat, lon, st) {
    const k = chave(p); if (!k || !Number.isFinite(+lat) || !Number.isFinite(+lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;
    const o = ler(st); o[k] = { lat: +(+lat).toFixed(7), lon: +(+lon).toFixed(7), cep: dig(p.cep) || null, bairro: sa(p.bairro) || null, em: Date.now() };
    const ks = Object.keys(o); if (ks.length > MAX) ks.sort((a, b) => o[a].em - o[b].em).slice(0, ks.length - MAX).forEach(x => delete o[x]);
    return gravar(o, st);
  }
  function buscar(p, st) {
    const k = chave(p); if (!k) return null; const c = ler(st)[k]; if (!c) return null;
    const cep = dig(p.cep), bai = sa(p.bairro); if (cep && c.cep && cep !== c.cep) return null; if (bai && c.bairro && bai !== c.bairro) return null;
    return { lat: c.lat, lon: c.lon, em: c.em };
  }
  function remover(p, st) { const k = chave(p), o = ler(st); if (k && o[k]) { delete o[k]; return gravar(o, st); } return false; }
  function total(st) { return Object.keys(ler(st)).length; }
  return Object.freeze({ chave, salvar, buscar, remover, total });
});
