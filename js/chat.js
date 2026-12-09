/* Projetech · Painel de LED — chat da equipe (as contas; a tela fica em js/ui/chat.js).
 *
 * Uma conversa só, com todo mundo do app. Cada mensagem é um documento da tabela "chat", que no banco só se cria
 * (ninguém edita nem apaga mensagem de ninguém). Três tipos:
 *   msg    { tipo: 'msg', texto, de, de_id, em }
 *   alerta { tipo: 'alerta', texto, de, de_id, em, para: 'todos' | id da pessoa, para_nome }
 *   ciente { tipo: 'ciente', alerta: id do alerta, de, de_id, em }  — quem recebeu o alerta tocou "Ciente"
 * O alerta aparece na tela de quem recebe (com som e vibração) até a pessoa tocar "Ciente".
 * Puro: sem DOM, sem storage (roda no Node com `node --test`). */

export const MAX_TEXTO = 1000;
export const DIAS_ALERTA = 7;   // alerta mais velho que isso não aparece mais na tela (continua na conversa)

const ehDe = (doc, eu) => !!eu && (doc.de_id ? doc.de_id === eu.id : doc.de === eu.nome);

/* A conversa em ordem (mensagens e alertas). Cada alerta leva quem já deu ciente: [{ de, de_id, em }]. */
export function conversa(chat) {
  const cientes = new Map();
  for (const c of chat || []) if (c && c.tipo === 'ciente' && c.alerta) {
    if (!cientes.has(c.alerta)) cientes.set(c.alerta, []);
    const l = cientes.get(c.alerta);
    if (!l.some(x => (x.de_id || x.de) === (c.de_id || c.de))) l.push({ de: c.de, de_id: c.de_id, em: c.em });
  }
  return (chat || []).filter(m => m && (m.tipo === 'msg' || m.tipo === 'alerta') && m.em)
    .map(m => (m.tipo === 'alerta' ? Object.assign({}, m, { cientes: (cientes.get(m.id) || []).sort((a, b) => String(a.em).localeCompare(String(b.em))) }) : m))
    .sort((a, b) => String(a.em).localeCompare(String(b.em)) || String(a.id).localeCompare(String(b.id)));
}

/* O alerta é para mim? (para todos, ou para o meu id; quem mandou não recebe o próprio) */
export function alertaPara(a, eu) {
  if (!a || a.tipo !== 'alerta' || !eu || ehDe(a, eu)) return false;
  return a.para === 'todos' || (!!a.para && a.para === eu.id);
}

/* Os alertas que ainda estão esperando o meu "Ciente" (dos últimos DIAS_ALERTA dias), do mais antigo ao mais novo */
export function alertasPendentes(chat, eu, { agora, dias = DIAS_ALERTA } = {}) {
  const limite = agora ? new Date(new Date(agora).getTime() - dias * 864e5).toISOString() : '';
  return conversa(chat).filter(a => a.tipo === 'alerta' && alertaPara(a, eu) && String(a.em) >= limite && !a.cientes.some(c => ehDe(c, eu)));
}

/* Quantas mensagens dos outros chegaram depois do que eu já li */
export function naoLidas(chat, eu, lidoAte) {
  return conversa(chat).filter(m => !ehDe(m, eu) && String(m.em) > String(lidoAte || '')).length;
}

/* Para quem dá para mandar alerta: a equipe (a lista que o administrador mantém) + quem já escreveu no chat,
 * sem mim, por nome. [{ id, nome }] */
export function destinatarios(equipe, chat, eu) {
  const porId = new Map();
  for (const p of (equipe && equipe.pessoas) || []) if (p && p.id && p.nome) porId.set(p.id, { id: p.id, nome: p.nome });
  for (const m of chat || []) if (m && m.de_id && m.de && !porId.has(m.de_id)) porId.set(m.de_id, { id: m.de_id, nome: m.de });
  if (eu) porId.delete(eu.id);
  return [...porId.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/* Quem ainda não deu ciente num alerta (para quem mandou acompanhar): no alerta para uma pessoa, ela; no "para
 * todos", a equipe toda menos quem mandou e quem já deu ciente. [{ id, nome }] */
export function aguardandoCiente(a, equipe, chat) {
  if (!a || a.tipo !== 'alerta') return [];
  const ja = new Set((a.cientes || []).map(c => c.de_id || c.de));
  if (a.para !== 'todos') return ja.has(a.para) ? [] : [{ id: a.para, nome: a.para_nome || '—' }];
  return destinatarios(equipe, chat, { id: a.de_id }).filter(p => !ja.has(p.id) && !ja.has(p.nome));
}

/* Monta uma mensagem nova (ou um alerta). Texto vazio = null. */
export function novaMensagem({ texto, eu, agora, novoId, alerta = null }) {
  const t = String(texto || '').trim().slice(0, MAX_TEXTO);
  if (!t || !eu) return null;
  const m = { id: novoId(), tipo: alerta ? 'alerta' : 'msg', texto: t, de: eu.nome, de_id: eu.id, em: agora };
  if (alerta) { m.para = alerta.para || 'todos'; m.para_nome = alerta.para === 'todos' || !alerta.para ? 'Todos' : (alerta.nome || '—'); }
  return m;
}
export function novoCiente({ alerta, eu, agora, novoId }) {
  return { id: novoId(), tipo: 'ciente', alerta: alerta.id, de: eu.nome, de_id: eu.id, em: agora };
}
