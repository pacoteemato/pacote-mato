/* Cola entre o Worker e o contador. Uso (exemplo no Worker de rotas):
 *   const r = await comGuarda(env, { uid, tipo:'rota', creditos: custos.rota({pontos}), chave: hashCorpo }, () => fetch(geoapifyUrl));
 *   if (r.negado) return json(r.corpo429, 429);   // app cai para o Radian Engine local
 *   return r.resposta;
 * FALHA FECHADA por padrão: se o contador não responder, a chamada paga NÃO é feita (proteção financeira).
 * As entregas e os dados já cadastrados nunca dependem deste caminho. */
export async function comGuarda(env, pedido, chamarProvedor, opcoes) {
  const o = opcoes || {}, stub = env.CONSUMO.get(env.CONSUMO.idFromName('global'));
  const op = async (rota, corpo) => (await stub.fetch('https://consumo/' + rota, { method: 'POST', body: JSON.stringify(corpo) })).json();
  let res;
  try { res = await op('reservar', pedido); }
  catch (e) { if (o.falhaAberta === true) return { negado: false, resposta: await chamarProvedor(), semContador: true }; return { negado: true, corpo429: { ok: false, error: 'limite_consumo', motivo: 'contador_indisponivel', modo: 'local' } }; }
  if (!res.ok) return { negado: true, corpo429: { ok: false, error: 'limite_consumo', motivo: res.motivo, retryAfterS: res.retryAfterS, modo: 'local' } };
  if (res.alertas?.length && o.onAlerta) { try { await o.onAlerta(res.alertas, res); } catch (_) {} }
  let status = 0;
  try { const resposta = await chamarProvedor(); status = resposta.status; return { negado: false, resposta }; }
  finally { try { await op('concluir', { reservaId: res.reservaId, status }); } catch (_) {} }
}
