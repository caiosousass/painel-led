/* Projetech · Painel de LED — fotos (as contas; a tela fica em js/ui/fotos.js).
 *
 * Toda foto é um documento da tabela "fotos", venha de onde vier — da lista/evento, do chat ou da manutenção —, e
 * pode estar ligada a um EVENTO. Assim a foto mandada no chat aparece também no evento, sem subir duas vezes.
 *   { id, origem: 'lista' | 'chat' | 'manutencao', caminho, mini, largura, altura, bytes, legenda,
 *     evento: { chave, lista_id, nome } | null, de, de_id, em }
 * O arquivo (JPG reduzido no próprio celular) fica no Storage do Supabase (pasta privada led-fotos), com uma
 * miniatura ao lado; no modo local, só no aparelho. evento.chave = o grupo do evento (várias salas) ou o id da lista
 * (sala única); evento.lista_id = a sala, quando a foto é de uma sala (null = o evento todo).
 * Quem apaga: quem mandou, ou o administrador (supervisor). Vídeo fica para depois.
 * Puro: sem DOM, sem storage (roda no Node com `node --test`). */

export const BUCKET = 'led-fotos';
export const LADO_MAX = 1600;        // a foto sobe com o lado maior em até 1600 px (≈ 200–400 KB em JPG)
export const LADO_MINI = 360;        // a miniatura da galeria
export const QUALIDADE = 0.82;
export const QUALIDADE_MINI = 0.7;
export const MAX_POR_VEZ = 10;
export const MAX_LEGENDA = 300;
export const ORIGENS = { lista: 'Lista / evento', chat: 'Chat', manutencao: 'Manutenção' };

const ehDe = (doc, eu) => !!eu && !!doc && (doc.de_id ? doc.de_id === eu.id : doc.de === eu.nome);

/* A medida reduzida (sem aumentar foto pequena), mantendo a proporção */
export function medidas(largura, altura, max = LADO_MAX) {
  const w = Math.max(1, Math.round(+largura || 1)), h = Math.max(1, Math.round(+altura || 1));
  const f = Math.min(1, max / Math.max(w, h));
  return { largura: Math.max(1, Math.round(w * f)), altura: Math.max(1, Math.round(h * f)) };
}

/* Onde o arquivo fica no Storage: por mês (fotos/2026-12/<id>.jpg) e a miniatura ao lado (<id>-p.jpg) */
export function caminhos(id, agora) {
  const mes = String(agora || '').slice(0, 7) || 'sem-data';
  return { caminho: `fotos/${mes}/${id}.jpg`, mini: `fotos/${mes}/${id}-p.jpg` };
}

/* O evento de uma lista: o grupo (evento com várias salas) ou a própria lista */
export const chaveEvento = lista => (lista && (lista.grupo || lista.id)) || null;

/* A referência gravada na foto: o evento (e a sala, se for de uma sala), com o nome para mostrar mesmo se a lista
 * sumir. soEvento: a foto é do evento todo (não de uma sala). */
export function refEvento(lista, { soEvento = false } = {}) {
  if (!lista) return null;
  const sala = !soEvento && lista.grupo && lista.sala ? lista.sala : '';
  return { chave: chaveEvento(lista), lista_id: soEvento && lista.grupo ? null : lista.id, nome: [lista.evento || 'Lista sem nome', sala].filter(Boolean).join(' · ') };
}

/* Monta o documento de uma foto nova */
export function novaFoto({ id, eu, agora, origem, evento = null, legenda = '', largura, altura, bytes }) {
  if (!id || !eu || !ORIGENS[origem]) return null;
  return Object.assign({ id, origem }, caminhos(id, agora), {
    largura: +largura || null, altura: +altura || null, bytes: +bytes || null,
    legenda: String(legenda || '').trim().slice(0, MAX_LEGENDA),
    evento: evento && evento.chave ? { chave: evento.chave, lista_id: evento.lista_id || null, nome: evento.nome || '' } : null,
    de: eu.nome, de_id: eu.id, em: agora
  });
}

const maisNovas = (a, b) => String(b.em || '').localeCompare(String(a.em || '')) || String(a.id).localeCompare(String(b.id));

/* As fotos de um evento (todas as salas): a foto ligada a uma das salas, ou ao evento (pelo grupo — ou pelo id da
 * lista, de quando o evento ainda tinha uma sala só). Da mais nova para a mais velha. */
export function fotosDoEvento(fotos, salas) {
  const ids = new Set((salas || []).map(l => l.id));
  const grupos = new Set((salas || []).map(l => l.grupo).filter(Boolean));
  if (!ids.size) return [];
  return (fotos || []).filter(f => f && f.evento && (ids.has(f.evento.lista_id) || ids.has(f.evento.chave) || grupos.has(f.evento.chave))).sort(maisNovas);
}

/* As fotos que aparecem numa lista (sala): as desta sala e as do evento todo (sem sala) */
export function fotosDaLista(fotos, lista, salas) {
  if (!lista) return [];
  const doEvento = fotosDoEvento(fotos, salas && salas.length ? salas : [lista]);
  return doEvento.filter(f => f.evento.lista_id === lista.id || !f.evento.lista_id || !(salas || []).some(l => l.id === f.evento.lista_id));
}

/* De qual sala é a foto (dentro do evento): a lista, ou null (evento todo) */
export const salaDaFoto = (f, salas) => (f && f.evento && f.evento.lista_id ? (salas || []).find(l => l.id === f.evento.lista_id) || null : null);

/* As fotos de uma origem (ex.: as da manutenção), da mais nova para a mais velha */
export const fotosDe = (fotos, origem) => (fotos || []).filter(f => f && f.origem === origem).sort(maisNovas);

/* Quem pode apagar: quem mandou, ou o administrador */
export const podeApagar = (f, eu, admin) => !!f && (!!admin || ehDe(f, eu));

/* Os eventos para ligar uma foto: um por evento (as salas juntas), os de agora primeiro (saindo, no evento ou
 * voltando: da ida − 7 dias até a volta + 10 dias), depois os outros, da ida mais nova para a mais velha.
 * Cancelados ficam de fora. [{ chave, nome, os, ida, volta, salas: [{ id, sala }], agora }] */
export function eventosParaFoto(listas, hoje) {
  const porChave = new Map();
  for (const l of listas || []) {
    if (!l || l.status === 'cancelada') continue;
    const k = chaveEvento(l);
    if (!porChave.has(k)) porChave.set(k, { chave: k, nome: l.evento || 'Lista sem nome', os: l.os || '', ida: null, volta: null, salas: [], grupo: !!l.grupo });
    const e = porChave.get(k);
    if (l.ida && (!e.ida || l.ida < e.ida)) e.ida = l.ida;
    if (l.volta && (!e.volta || l.volta > e.volta)) e.volta = l.volta;
    e.salas.push({ id: l.id, sala: l.sala || '', ordem: +l.ordem_sala || 0 });
  }
  const dia = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const out = [...porChave.values()].map(e => {
    e.salas.sort((a, b) => a.ordem - b.ordem || a.sala.localeCompare(b.sala, 'pt-BR'));
    e.agora = !!(hoje && e.ida && dia(e.ida, -7) <= hoje && hoje <= dia(e.volta || e.ida, 10));
    return e;
  });
  return out.sort((a, b) => (b.agora - a.agora) || String(b.ida || '').localeCompare(String(a.ida || '')) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/* Busca por nome do evento, OS ou sala (sem acento, sem maiúscula) */
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function filtrarEventos(eventos, busca) {
  const q = norm(busca).trim();
  if (!q) return eventos || [];
  return (eventos || []).filter(e => [e.nome, e.os, ...e.salas.map(s => s.sala)].some(t => norm(t).includes(q)));
}

/* A referência a partir da escolha (chave do evento + sala opcional) */
export function refDaEscolha(eventos, chave, listaId) {
  const e = (eventos || []).find(x => x.chave === chave);
  if (!e) return null;
  const s = listaId ? e.salas.find(x => x.id === listaId) : null;
  return { chave: e.chave, lista_id: s ? s.id : e.grupo ? null : (e.salas[0] || {}).id || null, nome: [e.nome, s && e.grupo ? s.sala : ''].filter(Boolean).join(' · ') };
}

/* Para onde leva o link do evento na foto: o evento (várias salas) ou a lista */
export function rotaDoEvento(f, listas) {
  if (!f || !f.evento) return null;
  const ls = listas || [];
  const l = ls.find(x => x.id === f.evento.lista_id) || ls.find(x => x.id === f.evento.chave) || ls.find(x => x.grupo === f.evento.chave);
  if (!l) return null;
  if (f.evento.lista_id && l.id === f.evento.lista_id) return 'lista/' + l.id;
  return l.grupo ? 'evento/' + l.grupo : 'lista/' + l.id;
}

export function tamanhoTxt(bytes) {
  const b = +bytes || 0;
  return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
}
