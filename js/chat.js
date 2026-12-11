/* Projetech · Painel de LED — chat da equipe (as contas; a tela fica em js/ui/chat.js).
 *
 * Uma conversa só, com todo mundo do app. Cada mensagem é um documento da tabela "chat", que no banco só se cria
 * (ninguém edita nem apaga mensagem de ninguém). Três tipos:
 *   msg    { tipo: 'msg', texto, de, de_id, em, fotos?: [id da foto], evento?: { chave, lista_id, nome } }
 *          — com foto, o texto pode ficar vazio; a foto é um documento da tabela "fotos" (js/fotos.js), ligada ao
 *            mesmo evento, e aparece também no evento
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
  return (chat || []).filter(m => m && (m.tipo === 'msg' || m.tipo === 'alerta') && m.em && (m.texto || (m.fotos && m.fotos.length)))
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

/* Monta uma mensagem nova (ou um alerta). Texto vazio (e sem foto) = null. fotos: ids das fotos; evento: a que
 * evento as fotos estão ligadas. */
export function novaMensagem({ texto, eu, agora, novoId, alerta = null, fotos = null, evento = null }) {
  const t = String(texto || '').trim().slice(0, MAX_TEXTO);
  const fs = (fotos || []).filter(Boolean);
  if ((!t && !fs.length) || !eu) return null;
  const m = { id: novoId(), tipo: alerta ? 'alerta' : 'msg', texto: t, de: eu.nome, de_id: eu.id, em: agora };
  if (fs.length) { m.fotos = fs; if (evento && evento.chave) m.evento = { chave: evento.chave, lista_id: evento.lista_id || null, nome: evento.nome || '' }; }
  if (alerta) { m.para = alerta.para || 'todos'; m.para_nome = alerta.para === 'todos' || !alerta.para ? 'Todos' : (alerta.nome || '—'); }
  return m;
}
export function novoCiente({ alerta, eu, agora, novoId }) {
  return { id: novoId(), tipo: 'ciente', alerta: alerta.id, de: eu.nome, de_id: eu.id, em: agora };
}

/* ---------------- online / visto por último ----------------
 * Cada pessoa tem um documento na tabela "presenca" (id = o id do login): { id, nome, ativo_em, saiu_em }.
 * Com o app aberto e na frente, ativo_em é regravado a cada PULSO; ao sair (app em segundo plano, aba fechada),
 * saiu_em. Online = pulso recente (até ONLINE_ATE) e não saiu depois dele. */
export const PULSO = 2 * 60000;           // de quanto em quanto tempo o app aberto avisa que está online
export const ONLINE_ATE = 5 * 60000;      // sem pulso há mais que isso: não está mais online (fechou sem avisar)

export function estaOnline(p, agora) {
  if (!p || !p.ativo_em) return false;
  if (p.saiu_em && String(p.saiu_em) >= String(p.ativo_em)) return false;
  return new Date(agora).getTime() - new Date(p.ativo_em).getTime() < ONLINE_ATE;
}
/* A última vez que a pessoa estava com o app aberto */
export const vistoEm = p => (p ? [p.ativo_em, p.saiu_em].filter(Boolean).sort().pop() || null : null);

const DIAS_CURTOS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const dataLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/* "online" · "visto por último hoje às 14:32" · "ontem às 18:05" · "seg. às 10:00" (na semana) · "em 28/11 às 09:12"
 * · "em 28/11/2025" (de outro ano) · "ainda não apareceu" */
export function textoVisto(p, agora) {
  if (estaOnline(p, agora)) return 'online';
  const v = vistoEm(p);
  if (!v) return 'ainda não apareceu';
  const d = new Date(v), a = new Date(agora);
  if (isNaN(d)) return 'ainda não apareceu';
  const h = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const hoje = dataLocal(a), dia = dataLocal(d);
  const ontem = new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1);
  if (dia === hoje) return 'visto por último hoje às ' + h;
  if (dia === dataLocal(ontem)) return 'visto por último ontem às ' + h;
  const dias = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  if (dias > 0 && dias < 7) return `visto por último ${DIAS_CURTOS[d.getDay()]} às ${h}`;
  const dm = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return d.getFullYear() === a.getFullYear() ? `visto por último em ${dm} às ${h}` : `visto por último em ${dm}/${d.getFullYear()}`;
}

/* A equipe com o status de cada um (sem mim): online primeiro, depois quem foi visto há menos tempo.
 * [{ id, nome, online, visto, texto }] */
export function statusEquipe(equipe, presencas, chat, eu, agora) {
  const pres = new Map((presencas || []).filter(p => p && p.id).map(p => [p.id, p]));
  const pessoas = destinatarios(equipe, chat, eu);
  const ids = new Set(pessoas.map(p => p.id));
  for (const p of pres.values()) if (!ids.has(p.id) && p.nome && (!eu || p.id !== eu.id)) pessoas.push({ id: p.id, nome: p.nome });
  return pessoas.map(p => {
    const pr = pres.get(p.id);
    return { id: p.id, nome: p.nome, online: estaOnline(pr, agora), visto: vistoEm(pr), texto: textoVisto(pr, agora) };
  }).sort((a, b) => (b.online - a.online) || String(b.visto || '').localeCompare(String(a.visto || '')) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/* O documento de presença: pulso (estou aqui) ou saída */
export function pulso(eu, agora, anterior) {
  return Object.assign({}, anterior || {}, { id: eu.id, nome: eu.nome, ativo_em: agora });
}
export function saida(eu, agora, anterior) {
  return Object.assign({}, anterior || {}, { id: eu.id, nome: eu.nome, saiu_em: agora });
}
