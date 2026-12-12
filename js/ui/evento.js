/* Tela: Evento com várias salas (OS principal + sublistas).
 * Cada sala/hotel é uma lista própria — separa, confere, carrega e volta à parte. Aqui fica o conjunto:
 * o andamento de cada sala, o total do evento por item, imprimir todas e o projeto do evento inteiro. */
import { cartaoLista, ligarCartoes, novaTela } from './listas.js';
import { imprimirEvento } from './imprimir.js';
import { exportarProjetoEvento } from './projeto.js';
import * as Fotos from './fotos.js';
import * as F from '../fotos.js';

const filtroFotos = new Map();   // grupo → '' (todas) | 'evento' (do evento todo) | id da sala

/* As fotos do evento, com o filtro por sala */
function fotosFiltradas(ctx, salas, filtro) {
  const todas = F.fotosDoEvento(ctx.est.fotos, salas);
  if (!filtro) return todas;
  if (filtro === 'evento') return todas.filter(f => !F.salaDaFoto(f, salas));
  return todas.filter(f => f.evento.lista_id === filtro);
}

export function render(ctx, [grupo]) {
  const { B, M } = ctx;
  const salas = M.salasDoEvento(ctx.est.listas, grupo);
  if (!salas.length) return `<button class="voltar" data-ir="listas">${B.ico('back')} Listas</button><div class="card vazio">Evento não encontrado (as salas podem ter sido excluídas).</div>`;
  const l0 = salas[0];
  const vivas = salas.filter(l => l.status !== 'cancelada');
  const idas = [...new Set(vivas.map(l => l.ida).filter(Boolean))].sort();
  const voltas = [...new Set(vivas.map(l => l.volta).filter(Boolean))].sort();
  const quando = idas.length ? `${B.dataSemana(idas[0])}${voltas.length ? ' → ' + B.dataSemana(voltas[voltas.length - 1]) : ''}` : 'sem data';
  const datasDiferentes = idas.length > 1 || voltas.length > 1;

  // total do evento: o que sai do galpão somando todas as salas
  const tot = M.totaisEvento(salas, ctx.est.linhas);
  const cat = ctx.catIdx();
  const ordemGrupo = [...ctx.ORDEM_CAT, 'outros'];
  const itens = [...tot.values()].sort((a, b) => {
    const ca = M.itemDaLinha(a, cat) || {}, cb = M.itemDaLinha(b, cat) || {};
    return ordemGrupo.indexOf(ca.cat || 'outros') - ordemGrupo.indexOf(cb.cat || 'outros') || (ca.ordem || 0) - (cb.ordem || 0);
  });
  const colunas = vivas.length <= 5;
  const nomeSala = l => l.sala || 'Sem sala';
  const tabela = itens.length ? `<div class="tab-evento"><table>
      <thead><tr><th>Item</th><th class="n">Total</th>${colunas ? vivas.map(l => `<th class="n">${B.esc(nomeSala(l))}</th>`).join('') : '<th>Por sala</th>'}</tr></thead>
      <tbody>${itens.map(t => `<tr><td>${B.esc(ctx.nomeItem(t.item))}</td><td class="n"><b>${B.num(t.total)}</b></td>${colunas
        ? vivas.map(l => `<td class="n">${t.porSala.get(l.id) ? B.num(t.porSala.get(l.id)) : '<span class="mut2">—</span>'}</td>`).join('')
        : `<td class="peq mut2">${vivas.filter(l => t.porSala.get(l.id)).map(l => B.esc(nomeSala(l)) + ' ' + B.num(t.porSala.get(l.id))).join(' · ')}</td>`}</tr>`).join('')}</tbody>
    </table></div>` : '<p class="muted">Os itens aparecem quando as salas tiverem painéis com medida.</p>';

  const pode = ctx.pode('listas');
  return `
  <button class="voltar" data-ir="listas">${B.ico('back')} Listas</button>
  <div class="cab"><div class="cresce"><h1>${B.esc(l0.evento || 'Evento sem nome')}</h1>
    <div class="sub">${l0.os ? 'OS ' + B.esc(l0.os) + ' · ' : ''}${B.pillStatus(M.statusEvento(salas))} <span class="mut2">· ${quando}${B.clienteAgencia(l0) ? ' · ' + B.esc(B.clienteAgencia(l0)) : ''}</span></div></div>
    <div class="acoes"><button class="icon-btn imprimir-todas" title="Imprimir todas as salas">${B.ico('print')}</button><button class="icon-btn menu-evento" title="Mais ações do evento" aria-label="Mais ações do evento">${B.ico('mais')}</button></div></div>

  <div class="card"><h2>Salas <span class="conta">${salas.length}</span><span class="dir peq mut2">cada sala separa e carrega à parte</span></h2>
    <div class="lcards">${salas.map(l => cartaoLista(ctx, l, { soSala: true })).join('')}</div>
    ${pode ? `<div class="linha-flex" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn nova-sala">${B.ico('add')} Nova sala / local</button><button class="btn trazer-lista" title="Uma lista que já existe (os totens, o foyer…) entra como mais uma sala deste evento">${B.ico('add')} Trazer uma lista pronta</button></div>` : ''}
  </div>

  <div class="grade g3 m1" style="margin-bottom:14px">
    <button class="btn grande" data-ir="projevento/${B.esc(grupo)}">${B.ico('painel')} Ver o projeto inteiro (todas as folhas)</button>
    <button class="btn grande imprimir-todas">${B.ico('print')} Imprimir todas as salas</button>
    <button class="btn grande projeto-evento">${B.ico('painel')} PDF de todas as salas (projeto + listas)</button>
  </div>

  <details class="card"><summary class="h2" style="cursor:pointer;list-style:none">Dados do evento <span class="dir peq mut2" style="text-transform:none;letter-spacing:0">vale para todas as salas ▾</span></summary>
    <div class="grade g3" style="margin-top:12px">
      <label class="campo"><span>OS</span><input data-ec="os" value="${B.esc(l0.os || '')}" ${pode ? '' : 'disabled'}></label>
      <label class="campo"><span>Evento</span><input data-ec="evento" value="${B.esc(l0.evento || '')}" ${pode ? '' : 'disabled'}></label>
      <label class="campo"><span>Cliente</span><input data-ec="cliente" value="${B.esc(l0.cliente || '')}" ${pode ? '' : 'disabled'}></label>
      <label class="campo"><span>Agência</span><input data-ec="agencia" value="${B.esc(l0.agencia || '')}" placeholder="Direto (sem agência)" ${pode ? '' : 'disabled'}></label>
      <label class="campo"><span>Ida (sai do galpão)</span><input type="date" data-ec="ida" value="${idas.length === 1 ? idas[0] : ''}" ${pode ? '' : 'disabled'}></label>
      <label class="campo"><span>Volta</span><input type="date" data-ec="volta" value="${voltas.length === 1 ? voltas[0] : ''}" ${pode ? '' : 'disabled'}></label>
    </div>
    ${datasDiferentes ? '<p class="dica">As salas têm datas diferentes (cada uma no seu editor). Mudar aqui coloca a mesma data em todas.</p>' : ''}
  </details>

  ${(() => {
    const filtro = filtroFotos.get(grupo) || '';
    const todas = F.fotosDoEvento(ctx.est.fotos, salas);
    const filtros = salas.length > 1 && todas.length ? [['', 'Todas'], ['evento', 'Evento todo']].concat(salas.map(l => [l.id, nomeSala(l)])) : null;
    return Fotos.cartaoHtml(ctx, fotosFiltradas(ctx, salas, filtro), { titulo: 'Fotos do evento', salas, filtro, filtros });
  })()}

  <div class="card"><h2>Total do evento <span class="conta">${itens.length}</span><span class="dir peq mut2">o que sai do galpão somando as salas</span></h2>
    ${tabela}
  </div>`;
}

export function ligar(el, ctx, [grupo]) {
  const { B, M } = ctx;
  el.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ctx.ir(b.dataset.ir); });
  ligarCartoes(el, ctx);
  const salas = M.salasDoEvento(ctx.est.listas, grupo);
  if (!salas.length) return;
  const vivas = () => M.salasDoEvento(ctx.est.listas, grupo).filter(l => l.status !== 'cancelada');

  el.querySelectorAll('.imprimir-todas').forEach(b => { b.onclick = () => imprimirEvento(ctx, vivas()); });
  el.querySelector('.projeto-evento').onclick = e => pdfDoEvento(ctx, grupo, e.currentTarget);
  el.querySelector('.menu-evento').onclick = () => menuEvento(ctx, grupo);

  // fotos: todo mundo põe e vê (também quem só separa ou confere o retorno)
  const card = el.querySelector('.ft-cartao');
  if (card) {
    const salasAgora = () => M.salasDoEvento(ctx.est.listas, grupo);
    Fotos.ligarGaleria(card, ctx, () => fotosFiltradas(ctx, salasAgora(), filtroFotos.get(grupo) || ''));
    card.querySelectorAll('[data-ft-filtro]').forEach(b => { b.onclick = () => { filtroFotos.set(grupo, b.dataset.ftFiltro); ctx.atualizar(); }; });
    card.querySelector('.ft-novo').onclick = async () => {
      const ss = salasAgora(), l0 = ss[0];
      const filtro = filtroFotos.get(grupo) || '';
      const sala = ss.find(l => l.id === filtro);
      const r = await Fotos.adicionarFotos(ctx, { origem: 'lista', evento: sala ? F.refEvento(sala) : F.refEvento(l0, { soEvento: true }), soEste: F.chaveEvento(l0), rotuloEvento: 'De qual sala?' });
      if (!r) return;
      await ctx.D.registrar('fotos', `pôs ${r.fotos.length === 1 ? 'uma foto' : r.fotos.length + ' fotos'} no evento ${(r.evento && r.evento.nome) || l0.evento || ''}${r.legenda ? ': "' + r.legenda + '"' : ''}`, l0.id);
      ctx.B.toast(r.fotos.length === 1 ? 'Foto guardada.' : r.fotos.length + ' fotos guardadas.');
      ctx.atualizar();
    };
  }

  if (!ctx.pode('listas')) return;
  el.querySelectorAll('[data-ec]').forEach(inp => {
    inp.addEventListener('change', async () => {
      const campo = inp.dataset.ec;
      const v = inp.value.trim() || (inp.type === 'date' ? null : '');
      const todas = M.salasDoEvento(ctx.est.listas, grupo);
      for (const l of todas) { l[campo] = v; await ctx.D.salvar('listas', l, { silencioso: true }); }
      B.toast(`Atualizado nas ${todas.length} salas.`);
      ctx.atualizar();
    });
  });
  el.querySelector('.nova-sala').onclick = () => novaSala(ctx, grupo);
  el.querySelector('.trazer-lista').onclick = () => trazerLista(ctx, grupo);
}

/* As ações do evento inteiro (todas as salas). fora: chamado do cartão do evento em Listas — abre também o
 * evento, e depois de excluir fica onde está. */
export async function menuEvento(ctx, grupo, { fora } = {}) {
  const { B, M } = ctx;
  const salas = M.salasDoEvento(ctx.est.listas, grupo);
  if (!salas.length) return;
  const vivas = salas.filter(l => l.status !== 'cancelada');
  const ex = M.exclusaoDoEvento(ctx.est.listas, ctx.est.linhas, grupo, { admin: ctx.admin(), quem: ctx.quem(), podeListas: ctx.pode('listas') });
  const n = salas.length, plural = n === 1 ? 'sala' : 'salas';
  const ops = [];
  if (fora) ops.push(['abrir', 'Abrir o evento (todas as salas)']);
  ops.push(['projeto', 'Ver o projeto inteiro (todas as folhas)']);
  if (vivas.length) ops.push(['imprimir', 'Imprimir todas as salas'], ['pdf', 'PDF de todas as salas (projeto + listas)']);
  if (ctx.pode('listas')) ops.push(['nova-sala', 'Nova sala neste evento'], ['trazer', 'Trazer uma lista pronta para este evento']);
  if (ex.pode) ops.push(['excluir', `Excluir o evento (${n} ${plural} de uma vez)`]);
  // quem cria listas mas não pode apagar alguma sala (de outra pessoa) fica sabendo por que a opção não está aí
  const nota = !ex.pode && ctx.pode('listas') && ex.travadas.length
    ? `<p class="dica" style="margin:10px 0 0">Excluir o evento inteiro: só um admin — ${ex.travadas.length === 1 ? 'a sala' : 'as salas'} ${ex.travadas.map(l => '<b>' + B.esc(l.sala || 'sem nome') + '</b>').join(', ')} ${ex.travadas.length === 1 ? 'foi criada' : 'foram criadas'} por outra pessoa.</p>` : '';
  const v = await B.modal({
    titulo: salas[0].evento || 'Evento sem nome',
    corpo: `<div class="lista-escolha">${ops.map(([k, t]) => `<button class="escolha" data-v="${k}"><b class="${k === 'excluir' ? 'vermelho' : ''}">${t}</b></button>`).join('')}</div>${nota}`,
    botoes: [{ txt: 'Fechar', valor: null }],
    aoAbrir: (el, fechar) => el.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => fechar(b.dataset.v); })
  });
  if (v === 'abrir') ctx.ir('evento/' + grupo);
  if (v === 'projeto') ctx.ir('projevento/' + grupo);
  if (v === 'imprimir') imprimirEvento(ctx, vivas);
  if (v === 'pdf') pdfDoEvento(ctx, grupo);
  if (v === 'nova-sala') novaSala(ctx, grupo);
  if (v === 'trazer') trazerLista(ctx, grupo);
  if (v === 'excluir') await excluirEvento(ctx, grupo, { fora });
}

/* Excluir o evento inteiro: todas as salas (as canceladas também), com os itens e o histórico de separação.
 * A confirmação mostra cada sala que some e avisa das que já separaram, estão no evento ou voltaram. */
export async function excluirEvento(ctx, grupo, { fora } = {}) {
  const { B, M } = ctx;
  const ex = M.exclusaoDoEvento(ctx.est.listas, ctx.est.linhas, grupo, { admin: ctx.admin(), quem: ctx.quem(), podeListas: ctx.pode('listas') });
  if (!ex.pode) { B.toast('Só um admin exclui este evento inteiro.', { tipo: 'erro' }); return false; }
  const l0 = ex.salas[0], nome = l0.evento || 'Evento sem nome', n = ex.salas.length;
  const nomeSala = l => B.esc(l.sala || 'Sala sem nome') + (l.status === 'cancelada' ? ' <span class="mut2">(cancelada)</span>' : '');
  const ok = await B.modal({
    titulo: 'Excluir o evento inteiro?',
    corpo: `<p class="modal-txt">Some${n === 1 ? '' : 'm'} <b>${n === 1 ? 'a sala' : 'as ' + n + ' salas'}</b> de <b>${B.esc(nome)}</b>${l0.os ? ' (OS ' + B.esc(l0.os) + ')' : ''}, com os itens (${B.num(ex.itens)}) e o histórico de separação. Não dá para desfazer.</p>
      <div class="evx-salas">${ex.salas.map(l => `<span>${nomeSala(l)}</span>`).join('')}</div>
      ${ex.andamento.length ? `<p class="modal-txt vermelho"><b>Atenção:</b> ${ex.andamento.map(l => '<b>' + B.esc(l.sala || 'sem nome') + '</b>').join(', ')} já ${ex.andamento.length === 1 ? 'tem' : 'têm'} separação, evento ou retorno registrado — isso some junto.</p>` : ''}
      <p class="modal-txt"><b>Perdas e manutenções que as salas geraram continuam registradas.</b></p>`,
    botoes: [{ txt: 'Cancelar', valor: false }, { txt: `Excluir o evento (${n} ${n === 1 ? 'sala' : 'salas'})`, valor: true, cls: 'danger' }]
  });
  if (!ok) return false;
  await ctx.D.excluir('linhas', ex.linhas, { silencioso: true });
  await ctx.D.excluir('listas', ex.salas.map(l => l.id));
  await ctx.D.registrar('evento_excluido', `excluiu o evento ${nome} (OS ${l0.os || '—'}) com ${n} sala${n === 1 ? '' : 's'}: ${ex.salas.map(l => l.sala || 'sem nome').join(', ')}`, null);
  B.toast(`Evento excluído (${n} sala${n === 1 ? '' : 's'}).`);
  if (fora) ctx.atualizar(); else ctx.ir('listas');
  return true;
}

/* Barra das salas, no topo da lista e do projeto de cada sala: ver as salas do evento, trocar de sala e pôr
 * outra sala / local / ambiente. Numa lista sem evento, o botão "Outra sala / local" já transforma ela num evento. */
export function barraSalas(ctx, lista, destino = 'lista') {
  const { B, M } = ctx;
  const pode = ctx.pode('listas') && lista.status !== 'cancelada';
  const np = l => { const k = (l.telas || []).length; return k + (k === 1 ? ' painel' : ' painéis'); };
  if (!lista.grupo) {
    return `<div class="card salas-bar"><div class="linha-flex" style="gap:10px;flex-wrap:wrap">
      <span class="cresce"><span class="sala-tag">SALA</span><b>${B.esc(lista.sala || 'Sala sem nome')}</b> <span class="peq mut2">· ${np(lista)}</span></span>
      ${pode ? `<button class="btn sm add-sala">${B.ico('add')} Outra sala / local</button>` : ''}</div>
      ${pode ? '<p class="dica" style="margin:6px 0 0">O evento tem mais de uma sala, ambiente ou hotel? Ponha outra sala: cada uma fica com os seus painéis e a sua lista (separa e carrega à parte), e o evento soma tudo.</p>' : ''}</div>`;
  }
  const salas = M.salasDoEvento(ctx.est.listas, lista.grupo);
  return `<div class="card salas-bar"><h2>Salas do evento <span class="conta">${salas.length}</span><span class="dir"><button class="btn sm" data-ir="projevento/${B.esc(lista.grupo)}" title="Todas as folhas de todas as salas numa tela só, na ordem do PDF">${B.ico('painel')} Projeto inteiro</button><button class="btn sm pdf-evento" title="Um PDF só: cada sala com a sua folha de título, as folhas técnicas e, no fim, as listas">${B.ico('print')} PDF de todas as salas</button><button class="btn sm" data-ir="evento/${B.esc(lista.grupo)}">Ver o evento (total)</button></span></h2>
    <div class="chips">${salas.map(l => `<button class="chip ${l.id === lista.id ? 'on' : ''}" ${l.id === lista.id ? '' : `data-ir="${destino}/${B.esc(l.id)}"`} title="${B.esc(np(l))}">${B.esc(l.sala || 'Sem nome')} <span class="mut2">${(l.telas || []).length}</span></button>`).join('')}
      ${pode ? `<button class="chip add-sala">+ Sala / local</button>` : ''}</div></div>`;
}
export function ligarBarraSalas(el, ctx, lista, destino = 'lista') {
  el.querySelectorAll('.salas-bar .add-sala').forEach(b => { b.onclick = () => adicionarSala(ctx, lista, destino); });
  const pdf = el.querySelector('.salas-bar .pdf-evento');
  if (pdf) pdf.onclick = () => pdfDoEvento(ctx, lista.grupo, pdf);
}
/* O projeto do evento inteiro num PDF: as salas em sequência (cada uma com a folha de título), numeração corrida */
export async function pdfDoEvento(ctx, grupo, botao) {
  const { B, M } = ctx;
  const vivas = M.salasDoEvento(ctx.est.listas, grupo).filter(l => l.status !== 'cancelada');
  if (botao) botao.disabled = true;
  try {
    const n = await exportarProjetoEvento(ctx, vivas);
    await ctx.D.registrar('projeto', `exportou o projeto do evento ${vivas[0].evento || ''} (${n} folha${n === 1 ? '' : 's'}, ${vivas.length} salas)`, vivas[0].id);
  } catch (e) { B.toast(e.message, { tipo: 'erro' }); }
  if (botao) botao.disabled = false;
}
/* Outra sala: numa lista solta, ela vira um evento (esta sala + a nova); num evento, só cria a sala nova */
export async function adicionarSala(ctx, lista, destino = 'lista') {
  const { B } = ctx;
  if (lista.grupo) return novaSala(ctx, lista.grupo, { abrir: destino });
  const res = await B.modal({
    titulo: 'Outra sala / local',
    corpo: `<p class="dica" style="margin-top:0">A lista vira um <b>evento com salas</b>. Cada sala tem os seus painéis e a sua lista — separa, confere, carrega e volta à parte — e o evento mostra o total.</p>
      <label class="campo"><span>Nome desta sala (fica com os painéis de agora)</span><input class="f-esta" value="${B.esc(lista.sala || '')}" placeholder="Ex.: Plenária"></label>
      <label class="campo" style="margin-top:10px"><span>Nome da nova sala / local</span><input class="f-nova" placeholder="Ex.: Foyer, Sala 2, Hotel B — Ballroom" autofocus></label>`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Criar a sala', cls: 'pri',
      validar: el => {
        for (const s of ['.f-esta', '.f-nova']) { const i = el.querySelector(s); if (!i.value.trim()) { i.classList.add('erro'); i.focus(); return false; } }
        return true;
      },
      valor: el => ({ esta: el.querySelector('.f-esta').value.trim(), nova: el.querySelector('.f-nova').value.trim() })
    }]
  });
  if (!res) return null;
  Object.assign(lista, { grupo: ctx.novoId(), sala: res.esta, ordem_sala: 0 });
  await ctx.D.salvar('listas', lista, { silencioso: true });
  await ctx.D.registrar('lista_sala', `transformou ${B.nomeLista(lista)} num evento com salas`, lista.id);
  return novaSala(ctx, lista.grupo, { nome: res.nova, abrir: destino });
}

/* Nova sala no evento: copia os dados do evento e abre a sala para pôr os painéis */
export async function novaSala(ctx, grupo, { nome, abrir = 'lista' } = {}) {
  const { B, M } = ctx;
  const salas = M.salasDoEvento(ctx.est.listas, grupo);
  const l0 = salas[0];
  const sala = nome || await B.pedirTexto('Nova sala / local', { rotulo: 'Nome da sala, ambiente ou local', obrigatorio: true, dica: 'Ex.: Foyer, Ballroom 2, Hotel B — Plenária. Cada sala tem os seus painéis; o que vai para lá é separado e carregado à parte.' });
  if (!sala) return null;
  const lista = {
    id: ctx.novoId(), grupo, sala: sala.trim(), ordem_sala: Math.max(-1, ...salas.map(l => l.ordem_sala ?? -1)) + 1,
    os: l0.os || '', evento: l0.evento || '', cliente: l0.cliente || '', agencia: l0.agencia || '', local: l0.local || '', ida: l0.ida || null, volta: l0.volta || null,
    responsavel_projeto: l0.responsavel_projeto || '', obs: '', status: 'rascunho', telas: [novaTela(ctx)],
    criada_em: ctx.agora(), criada_por: ctx.quem(), sep: null, conf: null, ret: null
  };
  await ctx.D.salvar('listas', lista);
  await ctx.D.registrar('lista_criada', `criou a sala ${lista.sala} no evento ${lista.evento || ''}`, lista.id);
  ctx.ir((abrir === 'projeto' ? 'projeto/' : 'lista/') + lista.id);
  return lista;
}

/* ---------- Levar uma lista pronta para dentro de um evento ----------
 * Ex.: a lista dos totens já está feita; o evento da John Deere foi criado (ou importado da OS) — a lista dos
 * totens entra como mais uma sala dele. Pelo menu da lista ("Pôr dentro de um evento") ou pelo evento
 * ("Trazer uma lista pronta"). O padrão é levar uma CÓPIA (a original fica — lista modelo). Levar a própria lista
 * (ela sai de onde estava) só antes de começar a separar. */
const normBusca = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function escolherComBusca(ctx, { titulo, dica, itens, vazio }) {
  const { B } = ctx;
  if (!itens.length) { B.toast(vazio); return Promise.resolve(null); }
  return B.modal({
    titulo,
    corpo: `${dica ? `<p class="dica" style="margin-top:0">${dica}</p>` : ''}
      ${itens.length > 6 ? '<label class="campo"><span>Procurar</span><input class="f-busca" placeholder="Nome, OS, cliente, sala…" autofocus></label>' : ''}
      <div class="lista-escolha">${itens.map(i => `<button class="escolha" data-id="${B.esc(i.id)}" data-txt="${B.esc(normBusca(i.txt))}">${i.html}</button>`).join('')}</div>`,
    botoes: [{ txt: 'Cancelar', valor: null }],
    aoAbrir: (el, fechar) => {
      el.querySelectorAll('.escolha[data-id]').forEach(b => { b.onclick = () => fechar(b.dataset.id); });
      const busca = el.querySelector('.f-busca');
      if (busca) busca.addEventListener('input', () => {
        const q = normBusca(busca.value).trim();
        el.querySelectorAll('.escolha[data-id]').forEach(b => { b.hidden = !!q && !b.dataset.txt.includes(q); });
      });
    }
  });
}

const dataDe = l => l.ida || String(l.criada_em || '').slice(0, 10);

/* Pelo menu da lista: para onde ela vai — um evento que já tem salas, uma lista solteira (as duas viram um
 * evento na hora) ou um evento novo (sem precisar ter nada criado antes) */
export async function levarParaOutroEvento(ctx, lista) {
  const { B, M } = ctx;
  const grupos = [...new Set(ctx.est.listas.filter(l => l.grupo && l.grupo !== lista.grupo).map(l => l.grupo))]
    .map(g => M.salasDoEvento(ctx.est.listas, g)).filter(ss => ss.some(l => l.status !== 'cancelada'));
  const soltas = ctx.est.listas.filter(l => !l.grupo && l.id !== lista.id && l.status !== 'cancelada');
  const opcoes = [
    ...grupos.map(ss => ({ data: dataDe(ss[0]), ss })),
    ...soltas.map(l => ({ data: dataDe(l), l }))
  ].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 120);
  const escolha = await escolherComBusca(ctx, {
    titulo: 'Para onde vai?',
    dica: `<b>${B.esc(B.nomeLista(lista))}</b> entra como mais uma sala — separa, confere e carrega à parte, e o evento soma tudo. Escolhendo uma <b>lista solteira</b>, as duas viram um evento.`,
    vazio: '',
    itens: [{ id: 'novo', txt: 'evento novo criar', html: `<b>${B.ico('add')} Num evento novo</b><small>Cria o evento agora, com esta lista como sala</small>` },
      ...opcoes.map(o => {
        if (o.l) {
          const l = o.l, nt = (l.telas || []).length;
          return { id: 'l:' + l.id, txt: [l.evento, l.sala, l.os, l.cliente, l.agencia, 'solteira solta'].join(' '),
            html: `<b>${B.esc(B.nomeLista(l))}</b> ${B.pillStatus(l.status)}<small>lista solteira${l.os ? ' · OS ' + B.esc(l.os) : ''} · ${l.ida ? B.dataBR(l.ida, true) : 'sem data'} · ${nt} ${nt === 1 ? 'painel' : 'painéis'}</small>` };
        }
        const ss = o.ss, l0 = ss[0];
        return { id: 'g:' + l0.grupo, txt: [l0.evento, l0.os, l0.cliente, l0.agencia, ...ss.map(l => l.sala)].join(' '),
          html: `<b>${B.esc(l0.evento || 'Evento sem nome')}</b><small>evento · ${l0.os ? 'OS ' + B.esc(l0.os) + ' · ' : ''}${l0.ida ? B.dataBR(l0.ida, true) : 'sem data'} · ${ss.length} sala${ss.length === 1 ? '' : 's'}: ${ss.map(l => B.esc(l.sala || 'sem nome')).join(', ')}</small>` };
      })]
  });
  if (!escolha) return;
  if (escolha === 'novo') return levarParaEvento(ctx, lista, ctx.novoId(), { novo: true });
  if (escolha.startsWith('l:')) { const alvo = ctx.lista(escolha.slice(2)); return alvo && levarParaEvento(ctx, lista, ctx.novoId(), { alvo }); }
  return levarParaEvento(ctx, lista, escolha.slice(2));
}

/* Pela página do evento: qual lista pronta entra */
export async function trazerLista(ctx, grupo) {
  const { B, M } = ctx;
  const salas = M.salasDoEvento(ctx.est.listas, grupo);
  if (!salas.length) return;
  const ls = ctx.est.listas.filter(l => l.grupo !== grupo && l.status !== 'cancelada')
    .sort((a, b) => dataDe(b).localeCompare(dataDe(a))).slice(0, 120);
  const id = await escolherComBusca(ctx, {
    titulo: 'Trazer uma lista para o evento',
    dica: `A lista escolhida vira mais uma sala de <b>${B.esc(salas[0].evento || 'este evento')}</b>, com os painéis e os itens dela.`,
    vazio: 'Não há outra lista para trazer.',
    itens: ls.map(l => {
      const ev = l.grupo ? M.salasDoEvento(ctx.est.listas, l.grupo)[0] : null;
      const nt = (l.telas || []).length;
      return { id: l.id, txt: [l.evento, l.sala, l.os, l.cliente, l.agencia].join(' '),
        html: `<b>${B.esc(B.nomeLista(l))}</b> ${B.pillStatus(l.status)}<small>${ev ? 'sala do evento ' + B.esc(ev.evento || 'sem nome') : 'lista solta'}${l.os ? ' · OS ' + B.esc(l.os) : ''} · ${l.ida ? B.dataBR(l.ida, true) : 'sem data'} · ${nt} ${nt === 1 ? 'painel' : 'painéis'}</small>` };
    })
  });
  const lista = id && ctx.lista(id);
  if (lista) return levarParaEvento(ctx, lista, grupo);
}

/* Confirma o nome da sala, se leva a lista ou uma cópia e se ela fica com os dados (datas) do evento */
export async function levarParaEvento(ctx, lista, grupo, { alvo, novo } = {}) {
  const { B, M } = ctx;
  // alvo: lista solteira que vira a primeira sala do evento novo; novo: evento criado agora, só com esta lista
  const salaDoAlvo = alvo ? (alvo.sala || (alvo.evento || '').replace(/\s*\(cópia\)$/, '') || 'Sala 1') : '';
  const salas = novo ? [] : alvo ? [{ ...alvo, grupo, sala: salaDoAlvo, ordem_sala: 0 }] : M.salasDoEvento(ctx.est.listas, grupo).filter(l => l.id !== lista.id);
  if (!salas.length && !novo) return;
  const l0 = salas[0] || lista;
  const nomeEv = novo ? 'um evento novo' : alvo ? (alvo.evento || B.nomeLista(alvo)) : l0.evento || 'o evento';
  // a própria lista só antes de separar; depois, ou se já voltou de outro evento, vai uma cópia
  const podeMover = ['rascunho', 'pronta'].includes(lista.status) && !ctx.linhasDa(lista.id).some(M.temSeparacao);
  const datas = l => (l.ida || l.volta) ? `${l.ida ? B.dataBR(l.ida, true) : '?'} → ${l.volta ? B.dataBR(l.volta, true) : '?'}` : 'sem data';
  const datasDiferem = (lista.ida || null) !== (l0.ida || null) || (lista.volta || null) !== (l0.volta || null);
  const nomes = new Set(salas.map(l => normBusca(l.sala).trim()));
  const res = await B.modal({
    titulo: 'Levar para o evento',
    corpo: `<p class="modal-txt" style="margin-top:0"><b>${B.esc(B.nomeLista(lista))}</b> vira uma sala de <b>${B.esc(nomeEv)}</b>${!novo && l0.os ? ' (OS ' + B.esc(l0.os) + ')' : ''}.${alvo ? ' A lista solteira vira a primeira sala desse evento.' : ''}</p>
      ${novo ? `<label class="campo"><span>Nome do evento</span><input class="f-evento" value="${B.esc((lista.evento || '').replace(/\s*\(cópia\)$/, ''))}" placeholder="Ex.: Convenção John Deere"></label>` : ''}
      ${alvo ? `<label class="campo"><span>Nome da sala de ${B.esc(B.nomeLista(alvo))}</span><input class="f-alvo" value="${B.esc(salaDoAlvo)}" placeholder="Ex.: Plenária"></label>` : ''}
      <label class="campo"><span>Nome da sala ${novo ? 'desta lista' : 'no evento'}</span><input class="f-sala" value="${B.esc(lista.sala || (lista.evento || '').replace(/\s*\(cópia\)$/, ''))}" placeholder="Ex.: Totens, Foyer" autofocus></label>
      <div style="margin:12px 0 0">
        <label class="linha-flex" style="margin:4px 0"><input type="radio" name="modo-levar" value="copia" checked style="width:18px;height:18px;flex:none"> <span style="flex:1;min-width:0"><b>Levar uma cópia</b> — a original continua como está (bom para uma lista modelo)${novo ? '' : '; a cópia fica com a OS, o cliente e as datas do evento'}</span></label>
        <label class="linha-flex" style="margin:4px 0"><input type="radio" name="modo-levar" value="mover" ${podeMover ? '' : 'disabled'} style="width:18px;height:18px;flex:none"> <span style="flex:1;min-width:0"><b>Levar esta lista</b> — ela sai de onde está${lista.grupo ? ' (do outro evento)' : ''}</span></label>
        ${podeMover ? '' : `<p class="dica" style="margin:4px 0 0">Esta lista já ${lista.status === 'retornada' ? 'voltou de um evento' : 'começou a ser separada'}: só dá para levar uma cópia (com a separação zerada).</p>`}
      </div>
      <label class="linha-flex f-dados-box" style="margin:12px 0 0;${novo ? 'display:none' : ''}" hidden><input type="checkbox" class="f-dados" checked style="width:18px;height:18px;flex:none"> <span style="flex:1;min-width:0">Usar os dados do evento: OS, cliente, local e as datas (<b>${datas(l0)}</b>)${datasDiferem ? ` <span class="peq mut2">— a lista está em ${datas(lista)}</span>` : ''}</span></label>`,
    aoAbrir: el => {
      const box = el.querySelector('.f-dados-box');
      const nome = el.querySelector('.f-sala');
      nome.addEventListener('input', () => nome.classList.remove('erro'));
      el.querySelectorAll('[name="modo-levar"]').forEach(r => { r.onchange = () => { box.hidden = el.querySelector('[name="modo-levar"]:checked').value === 'copia'; }; });
    },
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Levar para o evento', cls: 'pri',
      validar: el => {
        const i = el.querySelector('.f-sala'), v = i.value.trim();
        if (!v) { i.classList.add('erro'); i.focus(); B.toast('Dê um nome à sala.'); return false; }
        const ia = el.querySelector('.f-alvo');
        if (ia && !ia.value.trim()) { ia.classList.add('erro'); ia.focus(); B.toast('Dê um nome à sala da lista solteira.'); return false; }
        if (ia && normBusca(ia.value).trim() === normBusca(v).trim()) { i.classList.add('erro'); i.focus(); B.toast('As duas salas estão com o mesmo nome.'); return false; }
        if (!ia && nomes.has(normBusca(v).trim())) { i.classList.add('erro'); i.focus(); B.toast('O evento já tem uma sala com esse nome.'); return false; }
        const ie = el.querySelector('.f-evento');
        if (ie && !ie.value.trim()) { ie.classList.add('erro'); ie.focus(); B.toast('Dê um nome ao evento.'); return false; }
        return true;
      },
      valor: el => {
        const modo = el.querySelector('[name="modo-levar"]:checked').value;
        return { sala: el.querySelector('.f-sala').value.trim(), modo, dados: !novo && (modo === 'copia' || el.querySelector('.f-dados').checked),
          salaAlvo: el.querySelector('.f-alvo')?.value.trim(), evento: el.querySelector('.f-evento')?.value.trim() };
      }
    }]
  });
  if (!res) return;
  if (alvo) {
    // a lista solteira vira a primeira sala do evento (fica com os dados dela)
    Object.assign(alvo, { grupo, sala: res.salaAlvo, ordem_sala: 0 });
    await ctx.D.salvar('listas', alvo, { silencioso: true });
    await ctx.D.registrar('lista_sala', `juntou ${B.nomeLista(lista)} com ${alvo.evento || 'a lista'} — viraram o evento (salas ${res.salaAlvo} e ${res.sala})`, alvo.id);
  }
  // evento novo: a lista (ou a cópia) é a primeira sala, com os dados dela e o nome do evento
  const noEvento = l => novo ? { grupo, sala: res.sala, ordem_sala: 0, evento: res.evento } : M.listaNoEvento(l, M.salasDoEvento(ctx.est.listas, grupo), { sala: res.sala, dadosDoEvento: res.dados });
  const todas = M.salasDoEvento(ctx.est.listas, grupo);
  if (res.modo === 'copia') {
    const r = M.duplicarLista(lista, ctx.linhasDa(lista.id), { novoId: ctx.novoId, hoje: ctx.agora(), por: ctx.quem() });
    Object.assign(r.lista, novo ? noEvento(r.lista) : M.listaNoEvento(r.lista, todas, { sala: res.sala, dadosDoEvento: true }), { fixada: false, fixada_por: null });
    await ctx.D.salvar('listas', r.lista, { silencioso: true });
    await ctx.D.salvar('linhas', r.linhas, { silencioso: true });
    await ctx.D.registrar('lista_sala', `levou uma cópia de ${B.nomeLista(lista)} para o evento ${res.evento || nomeEv} (sala ${res.sala})`, r.lista.id);
    B.toast(`A cópia virou a sala ${res.sala} do evento.`);
  } else {
    const antes = lista.grupo, nomeAntes = B.nomeLista(lista);
    Object.assign(lista, noEvento(lista));
    await ctx.D.salvar('listas', lista, { silencioso: true });
    await ctx.D.registrar('lista_sala', `levou ${nomeAntes} para o evento ${res.evento || nomeEv} (sala ${res.sala})`, lista.id);
    B.toast(antes && !M.salasDoEvento(ctx.est.listas, antes).length ? `Virou a sala ${res.sala}. O evento de onde ela saiu ficou sem salas.` : `Virou a sala ${res.sala} do evento.`);
  }
  ctx.ir('evento/' + grupo);
}
