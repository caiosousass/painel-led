/* Tela: Tarefas — o que tem que ser feito, agendado (as contas ficam em js/tarefas.js).
 * Qualquer um cria tarefa (para si, para outra pessoa ou para qualquer um), com dia, área, repetição opcional e evento
 * ligado opcional. A tela mostra atrasadas, hoje, próximos 7 dias, mais para frente e as feitas. A Bancada e a
 * Manutenção mostram as da área delas (o mesmo cartão, daqui). Concluir abre o registro da produção já preenchido
 * (Manutenção ou Bancada), para a tarefa contar na produção de quem fez. Quem recebe uma tarefa de outra pessoa
 * ganha uma mensagem no chat. */
import * as T from '../tarefas.js';
import * as C from '../chat.js';
import { seletorEvento } from './fotos.js';
import { rotaDoEvento } from '../fotos.js';

let filtroQuem = 'minhas';   // 'minhas' | 'todas'
let filtroArea = '';         // '' = todas as áreas
let verFeitas = false;

export function eu(ctx) {
  const u = ctx.usuario;
  if (!u) return null;
  return { id: ctx.D.modo === 'nuvem' ? u.id : 'local:' + u.nome, nome: u.nome };
}

/* As pessoas para quem dá para passar a tarefa: a equipe (a lista do administrador) + quem já escreveu no chat + eu */
function pessoas(ctx) {
  const e = eu(ctx);
  const ps = C.destinatarios(ctx.est.equipe, ctx.est.chat, null);
  if (e && !ps.some(p => p.id === e.id)) ps.unshift(e);
  return ps;
}

const todas = ctx => (ctx.est.tarefas || []);

export function pendentes(ctx) {
  return T.pendentesMinhas(todas(ctx), eu(ctx), ctx.hoje());
}

/* ---------------- um item da lista ---------------- */
function quandoTxt(ctx, t) {
  const { B, M } = ctx;
  const d = M.D.dif(ctx.hoje(), t.data);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d < 0) return `${B.dataSemana(t.data)} · <b class="vermelho">${-d === 1 ? 'ontem' : 'há ' + -d + ' dias'}</b>`;
  return B.dataSemana(t.data);
}

export function itemHtml(ctx, t, { area = true } = {}) {
  const { B } = ctx;
  const e = eu(ctx);
  const feita = !T.aberta(t);
  const atrasada = !feita && t.data < ctx.hoje();
  const para = t.para ? (T.ehMinha(t, e, { qualquer: false }) ? 'você' : t.para) : 'qualquer um';
  const ev = t.evento ? `<button class="link tf-ev" data-rota="${B.esc(rotaDoEvento(t, ctx.est.listas) || '')}">${B.ico('fixar')} ${B.esc(t.evento.nome)}</button>` : '';
  const info = feita
    ? `${t.status === 'pulada' ? 'pulada' : 'feita'} por ${B.esc(t.feita_por || '—')} · ${B.quando(t.feita_em, ctx.hoje())}${t.registro ? ' · <span class="verde">registrada na ' + (t.registro.tabela === 'manutlog' ? 'Manutenção' : 'Bancada') + '</span>' : ''}`
    : `${quandoTxt(ctx, t)} · ${B.esc(para)}${t.repete ? ` · <span class="tf-rep">${B.ico('repete')} ${B.esc(T.textoRepete(t.repete))}</span>` : ''}`;
  return `<div class="tf-it ${atrasada ? 'atrasada' : ''} ${feita ? 'feita' : ''}" data-t="${B.esc(t.id)}">
    ${feita ? `<span class="tf-ok on" title="${t.status === 'pulada' ? 'Pulada' : 'Feita'}">${B.ico(t.status === 'pulada' ? 'x' : 'check')}</span>`
      : `<button class="tf-ok" title="Concluir" aria-label="Concluir a tarefa">${B.ico('check')}</button>`}
    <div class="tf-txt"><b>${B.esc(t.titulo)}</b>
      <small>${area ? `<span class="pill">${B.esc(T.NOME_AREA[t.area] || t.area)}</span> ` : ''}${info}</small>
      ${t.obs && !feita ? `<small class="mut2">${B.esc(t.obs)}</small>` : ''}${ev}</div>
    ${!feita && T.podeMexer(t, e, ctx.admin()) ? `<button class="icon-btn sm tf-menu" title="Mais" aria-label="Mais opções">${B.ico('mais')}</button>` : ''}
  </div>`;
}

/* Liga os itens (concluir, ⋯, evento) dentro de um elemento */
export function ligarItens(el, ctx) {
  el.querySelectorAll('.tf-it[data-t]').forEach(it => {
    const t = todas(ctx).find(x => x.id === it.dataset.t);
    if (!t) return;
    const ok = it.querySelector('button.tf-ok');
    if (ok) ok.onclick = () => concluirTarefa(ctx, t);
    const mn = it.querySelector('.tf-menu');
    if (mn) mn.onclick = () => menuTarefa(ctx, t);
    const ev = it.querySelector('.tf-ev');
    if (ev) ev.onclick = () => { if (ev.dataset.rota) ctx.ir(ev.dataset.rota); else ctx.B.toast('O evento não está mais nas listas.'); };
  });
}

/* ---------------- o cartão da Bancada / Manutenção ---------------- */
export function cartaoHtml(ctx, { areas, titulo }) {
  const { B } = ctx;
  const hoje = ctx.hoje();
  const lim = ctx.M.D.mais(hoje, 7);
  const ts = todas(ctx).filter(t => T.aberta(t) && areas.includes(t.area) && t.data <= lim).sort(T.ordem);
  const atr = ts.filter(t => t.data < hoje).length;
  const mostra = ts.slice(0, 8);
  return `<div class="card tf-cartao ${atr ? 'aviso' : ''}" data-areas="${areas.join(',')}"><h2>${B.ico('tarefas')} ${B.esc(titulo)} <span class="conta">${ts.length}</span>
    <span class="dir"><button class="btn sm tf-nova">${B.ico('add')} Tarefa</button></span></h2>
    ${mostra.length ? `<div class="tf-lista">${mostra.map(t => itemHtml(ctx, t, { area: areas.length > 1 })).join('')}</div>` : '<p class="muted" style="margin:0">Nada agendado para os próximos 7 dias.</p>'}
    <button class="link tf-todas" style="margin-top:8px">${ts.length > mostra.length ? `ver as ${ts.length}` : 'ver todas as tarefas'}</button>
  </div>`;
}
export function ligarCartao(el, ctx) {
  const card = el.querySelector('.tf-cartao');
  if (!card) return;
  const areas = card.dataset.areas.split(',');
  card.querySelector('.tf-nova').onclick = () => novaTarefa(ctx, { area: areas[0] });
  card.querySelector('.tf-todas').onclick = () => { filtroArea = areas.length === 1 ? areas[0] : ''; filtroQuem = 'todas'; ctx.ir('tarefas'); };
  ligarItens(card, ctx);
}

/* ---------------- a tela ---------------- */
export function render(ctx) {
  const { B } = ctx;
  const e = eu(ctx);
  const hoje = ctx.hoje();
  const base = todas(ctx).filter(t => (!filtroArea || t.area === filtroArea) && (filtroQuem === 'todas' || T.ehMinha(t, e)));
  const g = T.agrupar(base, hoje);
  const feitas = T.feitasRecentes(base, hoje);
  const sec = (tit, ts, cls = '') => ts.length ? `<section class="tf-sec ${cls}"><h3>${tit} <small>${ts.length}</small></h3><div class="tf-lista">${ts.map(t => itemHtml(ctx, t, { area: !filtroArea })).join('')}</div></section>` : '';
  const abertas = g.atrasadas.length + g.hoje.length + g.semana.length + g.depois.length;
  return `
  <div class="cab"><div class="cresce"><h1>Tarefas</h1><div class="sub">O que tem que ser feito: testes, manutenção, bancada, galpão — com dia, para quem e, se quiser, repetindo.</div></div>
    <div class="acoes"><button class="btn pri tf-nova">${B.ico('add')} Nova tarefa</button></div></div>
  <div class="tf-filtros">
    <div class="abas">${[['minhas', 'Minhas'], ['todas', 'Todas']].map(([k, t]) => `<button data-quem="${k}" class="${filtroQuem === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="chips">${[['', 'Todas as áreas']].concat(T.AREAS).map(([k, t]) => `<button class="chip ${filtroArea === k ? 'on' : ''}" data-area="${k}">${B.esc(t)}</button>`).join('')}</div>
  </div>
  <div class="card ${g.atrasadas.length ? 'aviso' : ''}">
    ${abertas ? sec('Atrasadas', g.atrasadas, 'vermelho') + sec('Hoje', g.hoje) + sec('Próximos 7 dias', g.semana) + sec('Mais para frente', g.depois)
      : `<p class="muted" style="margin:0">${filtroQuem === 'minhas' ? 'Nenhuma tarefa para você' : 'Nenhuma tarefa'}${filtroArea ? ' em ' + B.esc(T.NOME_AREA[filtroArea]) : ''}. Toque em <b>Nova tarefa</b> para agendar.</p>`}
  </div>
  ${feitas.length ? `<div class="card"><h2>Feitas nos últimos 14 dias <span class="conta">${feitas.length}</span><span class="dir"><button class="link tf-ver-feitas">${verFeitas ? 'esconder' : 'mostrar'}</button></span></h2>
    ${verFeitas ? `<div class="tf-lista">${feitas.map(t => itemHtml(ctx, t, { area: !filtroArea })).join('')}</div>` : ''}</div>` : ''}`;
}

export function ligar(el, ctx) {
  el.querySelector('.tf-nova').onclick = () => novaTarefa(ctx, { area: filtroArea || 'bancada' });
  el.querySelectorAll('[data-quem]').forEach(b => { b.onclick = () => { filtroQuem = b.dataset.quem; ctx.atualizar(); }; });
  el.querySelectorAll('[data-area]').forEach(b => { b.onclick = () => { filtroArea = b.dataset.area; ctx.atualizar(); }; });
  const vf = el.querySelector('.tf-ver-feitas');
  if (vf) vf.onclick = () => { verFeitas = !verFeitas; ctx.atualizar(); };
  ligarItens(el, ctx);
}

/* ---------------- criar / editar ---------------- */
const REPS = [['', 'Não repete'], ['dia', 'Todo dia útil (seg a sex)'], ['semana', 'Toda semana, nos dias…'], ['mes', 'Todo mês, no mesmo dia']];

export async function novaTarefa(ctx, { area = 'bancada', evento = null, tarefa = null } = {}) {
  const { B, M } = ctx;
  const e = eu(ctx);
  if (!e) return;
  const t0 = tarefa || {};
  const ps = pessoas(ctx);
  const paraIni = tarefa ? (t0.para_id || (t0.para ? 'nome:' + t0.para : '')) : '';
  const rep0 = t0.repete || null;
  const dias0 = rep0 && rep0.tipo === 'semana' ? rep0.dias : [M.D.diaSemana(t0.data || ctx.hoje())];
  let lerEvento = () => (tarefa ? t0.evento : evento);
  const res = await B.modal({
    titulo: tarefa ? 'Editar tarefa' : 'Nova tarefa',
    corpo: `<label class="campo"><span>O que tem que ser feito</span><input class="f-tit" maxlength="${T.MAX_TITULO}" value="${B.esc(t0.titulo || '')}" placeholder="Ex.: Testar os 6 cases de P2.9" autofocus></label>
      <p class="peq muted" style="margin:10px 0 6px">Área</p>
      <div class="chips f-areas">${T.AREAS.map(([k, t]) => `<button class="chip ${(t0.area || area) === k ? 'on' : ''}" data-ar="${k}">${B.esc(t)}</button>`).join('')}</div>
      <div class="grade g2 m1" style="margin-top:10px">
        <label class="campo"><span>Para quem</span><select class="f-para">
          <option value="">Qualquer um da equipe</option>
          ${ps.map(p => `<option value="${B.esc(p.id)}" ${paraIni === p.id ? 'selected' : ''}>${B.esc(p.nome)}${p.id === e.id ? ' (eu)' : ''}</option>`).join('')}
          ${paraIni.startsWith('nome:') && !ps.some(p => p.nome === t0.para) ? `<option value="${B.esc(paraIni)}" selected>${B.esc(t0.para)}</option>` : ''}
        </select></label>
        <label class="campo"><span>${tarefa && t0.repete ? 'Próxima vez' : 'Dia'}</span><input type="date" class="f-data" value="${B.esc(t0.data || ctx.hoje())}"></label>
      </div>
      <label class="campo" style="margin-top:10px"><span>Repetir</span><select class="f-rep">${REPS.map(([k, t]) => `<option value="${k}" ${(rep0 ? rep0.tipo : '') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <div class="chips f-dias" style="margin-top:8px" ${rep0 && rep0.tipo === 'semana' ? '' : 'hidden'}>${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="chip ${dias0.includes(d) ? 'on' : ''}" data-dia="${d}">${T.DIAS_CURTOS[d]}</button>`).join('')}</div>
      <label class="campo" style="margin-top:10px"><span>Observação (opcional)</span><input class="f-obs" value="${B.esc(t0.obs || '')}" placeholder="Ex.: os que voltaram da Convenção X"></label>
      <div class="campo" style="margin-top:10px"><span>Evento (opcional)</span>
        <div class="f-ev-resumo"></div><div class="ft-ev f-ev" hidden></div></div>
      <label class="linha-flex f-avisar-box" style="margin:12px 0 0" hidden><input type="checkbox" class="f-avisar" checked style="width:18px;height:18px;flex:none"> <span style="flex:1;min-width:0">Avisar a pessoa no chat</span></label>`,
    aoAbrir: el => {
      el.querySelectorAll('[data-ar]').forEach(b => { b.onclick = () => el.querySelectorAll('[data-ar]').forEach(x => x.classList.toggle('on', x === b)); });
      el.querySelectorAll('[data-dia]').forEach(b => { b.onclick = () => b.classList.toggle('on'); });
      const rep = el.querySelector('.f-rep');
      rep.onchange = () => { el.querySelector('.f-dias').hidden = rep.value !== 'semana'; };
      const para = el.querySelector('.f-para');
      const avisa = () => { el.querySelector('.f-avisar-box').hidden = !para.value || para.value === e.id || para.value.startsWith('nome:') || (tarefa && para.value === paraIni); };
      para.onchange = avisa; avisa();
      el.querySelector('.f-tit').addEventListener('input', ev => ev.target.classList.remove('erro'));
      // o evento: fechado mostra o escolhido (ou "Ligar a um evento"); aberto, a escolha com busca
      const resumo = el.querySelector('.f-ev-resumo'), box = el.querySelector('.f-ev');
      const pinta = () => {
        const ev = lerEvento();
        resumo.innerHTML = ev ? `<span class="peq">${B.ico('fixar')} <b>${B.esc(ev.nome)}</b></span> <button class="link f-ev-trocar">trocar</button>` : '<button class="btn sm f-ev-trocar">Ligar a um evento</button>';
        resumo.querySelector('.f-ev-trocar').onclick = () => { resumo.hidden = true; box.hidden = false; lerEvento = seletorEvento(box, ctx, { inicial: lerEvento(), oque: 'a tarefa' }); };
      };
      pinta();
    },
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: tarefa ? 'Salvar' : 'Agendar', cls: 'pri',
      validar: el => {
        const i = el.querySelector('.f-tit');
        if (!i.value.trim()) { i.classList.add('erro'); i.focus(); B.toast('Escreva o que tem que ser feito.'); return false; }
        if (!el.querySelector('.f-data').value) { B.toast('Escolha o dia.'); return false; }
        if (el.querySelector('.f-rep').value === 'semana' && !el.querySelector('[data-dia].on')) { B.toast('Marque os dias da semana.'); return false; }
        return true;
      },
      valor: el => {
        const rv = el.querySelector('.f-rep').value;
        const pv = el.querySelector('.f-para').value;
        const p = pv.startsWith('nome:') ? { id: null, nome: pv.slice(5) } : ps.find(x => x.id === pv) || null;
        return {
          titulo: el.querySelector('.f-tit').value, area: (el.querySelector('[data-ar].on') || {}).dataset?.ar || area,
          data: el.querySelector('.f-data').value, para: p, obs: el.querySelector('.f-obs').value, evento: lerEvento(),
          repete: rv === 'semana' ? { tipo: 'semana', dias: [...el.querySelectorAll('[data-dia].on')].map(b => +b.dataset.dia) } : rv ? { tipo: rv } : null,
          avisar: !el.querySelector('.f-avisar-box').hidden && el.querySelector('.f-avisar').checked
        };
      }
    }]
  });
  if (!res) return;
  const nova = T.novaTarefa(Object.assign({}, res, { eu: e, agora: ctx.agora(), novoId: ctx.novoId }));
  if (!nova) return;
  let doc = nova;
  if (tarefa) {
    // editar: o mesmo documento (mesma série); mudando o mês, o dia fixo acompanha a data nova
    doc = Object.assign({}, tarefa, {
      titulo: nova.titulo, area: nova.area, data: nova.data, repete: nova.repete, para_id: nova.para_id, para: nova.para,
      evento: nova.evento, obs: nova.obs, editada_por: e.nome, editada_em: ctx.agora()
    });
  }
  await ctx.D.salvar('tarefas', doc, { silencioso: true });
  await ctx.D.registrar('tarefa', `${tarefa ? 'editou' : 'agendou'} a tarefa "${doc.titulo}" (${T.NOME_AREA[doc.area]}, ${ctx.B.dataSemana(doc.data)}${doc.repete ? ', ' + T.textoRepete(doc.repete) : ''}${doc.para ? ', para ' + doc.para : ''})`, doc.id);
  if (res.avisar) {
    const m = C.novaMensagem({ texto: T.textoAviso(doc, { dataTxt: B.dataSemana(doc.data) }), eu: e, agora: ctx.agora(), novoId: ctx.novoId });
    try { await ctx.D.salvar('chat', m, { silencioso: true }); } catch (err) { console.warn('Aviso da tarefa não foi para o chat:', err); }
  }
  B.toast(tarefa ? 'Tarefa salva.' : `Agendada para ${M.D.dif(ctx.hoje(), doc.data) === 0 ? 'hoje' : B.dataSemana(doc.data)}.`);
  ctx.atualizar();
}

/* ---------------- ⋯ ---------------- */
async function menuTarefa(ctx, t) {
  const { B } = ctx;
  const ops = [['editar', 'Editar']];
  if (t.repete) ops.push(['pular', 'Pular esta vez (vai para a próxima)'], ['parar', 'Parar de repetir (fica só esta)']);
  ops.push(['excluir', t.repete ? 'Excluir (para de repetir)' : 'Excluir']);
  const v = await B.modal({
    titulo: t.titulo,
    corpo: `<div class="lista-escolha">${ops.map(([k, x]) => `<button class="escolha" data-v="${k}"><b class="${k === 'excluir' ? 'vermelho' : ''}">${x}</b></button>`).join('')}</div>`,
    botoes: [{ txt: 'Fechar', valor: null }],
    aoAbrir: (el, fechar) => el.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => fechar(b.dataset.v); })
  });
  if (v === 'editar') return novaTarefa(ctx, { tarefa: t });
  if (v === 'pular') {
    const r = T.concluir(t, { eu: eu(ctx), agora: ctx.agora(), hoje: ctx.hoje(), novoId: ctx.novoId, pulada: true });
    await ctx.D.salvar('tarefas', [r.fechada].concat(r.proxima ? [r.proxima] : []), { silencioso: true });
    await ctx.D.registrar('tarefa', `pulou a tarefa "${t.titulo}" de ${B.dataSemana(t.data)}`, t.id);
    B.toast(r.proxima ? `Próxima: ${B.dataSemana(r.proxima.data)}.` : 'Pulada.');
    ctx.atualizar();
  }
  if (v === 'parar') {
    await ctx.D.salvar('tarefas', Object.assign({}, t, { repete: null }), { silencioso: true });
    await ctx.D.registrar('tarefa', `parou de repetir a tarefa "${t.titulo}"`, t.id);
    B.toast('Não repete mais.');
    ctx.atualizar();
  }
  if (v === 'excluir' && await B.confirmar('Excluir a tarefa?', `"${B.esc(t.titulo)}" some para todo mundo${t.repete ? ' e não repete mais' : ''}. As vezes que já foram feitas continuam no histórico.`, { sim: 'Excluir', perigo: true })) {
    await ctx.D.excluir('tarefas', t.id, { silencioso: true });
    await ctx.D.registrar('tarefa', `excluiu a tarefa "${t.titulo}"`, t.id);
    B.toast('Tarefa excluída.');
    ctx.atualizar();
  }
}

/* ---------------- concluir (e registrar na produção) ---------------- */
export async function concluirTarefa(ctx, t) {
  const { B } = ctx;
  const e = eu(ctx);
  const reg = T.registroDaArea(t.area);
  const podeReg = reg.tabela === 'manutlog' ? ctx.pode('manutencao') : ctx.pode('bancada') || ctx.pode('manutencao');
  const leds = ctx.est.catalogo.filter(c => c.cat === 'led' && c.ativo !== false);
  const curto = s => String(s || '').replace('Case de Led ', '');
  const campos = !podeReg ? '' : reg.tabela === 'manutlog' ? `
      <div class="grade g2 m1">
        <label class="campo"><span>Painel</span><select class="r-painel">${leds.map(c => `<option value="${B.esc(c.id)}" ${c.id === 'led-v10' ? 'selected' : ''}>${B.esc(curto(c.nome))}</option>`).join('')}</select></label>
        <label class="campo"><span>O que foi feito</span><select class="r-acao">${ctx.ACOES_MANUT.map(([k, x]) => `<option value="${k}" ${k === 'revisao' ? 'selected' : ''}>${B.esc(x)}</option>`).join('')}</select></label>
      </div>
      <div class="grade g3 m1" style="margin-top:10px">
        <label class="campo"><span>Quantidade</span><input class="r-q" inputmode="numeric" placeholder="Ex.: 3"></label>
        <label class="campo"><span>De quê</span><select class="r-un">${Object.entries(ctx.UNIDADES_MANUT).map(([k, x]) => `<option value="${k}" ${k === 'cases' ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="campo"><span>Tempo (min)</span><input class="r-min" inputmode="numeric" placeholder="opcional"></label>
      </div>
      <label class="campo" style="margin-top:10px"><span>Defeito</span><select class="r-def">${Object.entries(ctx.DEFEITOS_MANUT).map(([k, x]) => `<option value="${k}" ${k === 'preventiva' ? 'selected' : ''}>${B.esc(x)}</option>`).join('')}</select></label>`
    : `
      <label class="campo"><span>Tipo de trabalho</span><select class="r-tipo">${Object.entries(ctx.TIPOS_PRODUCAO).map(([k, x]) => `<option value="${k}" ${k === reg.tipo ? 'selected' : ''}>${B.esc(x)}</option>`).join('')}</select></label>
      <div class="grade g2 m1" style="margin-top:10px">
        <label class="campo"><span>Quantidade (opcional)</span><input class="r-q" inputmode="decimal" placeholder="Ex.: 6"></label>
        <label class="campo"><span>Tempo (min, opcional)</span><input class="r-min" inputmode="numeric" placeholder="Ex.: 40"></label>
      </div>`;
  const res = await B.modal({
    titulo: 'Concluir tarefa',
    corpo: `<p class="modal-txt" style="margin-top:0"><b>${B.esc(t.titulo)}</b>${t.repete ? `<br><span class="peq mut2">Repete ${B.esc(T.textoRepete(t.repete))}: a próxima vez entra sozinha.</span>` : ''}</p>
      ${podeReg ? `<p class="peq muted" style="margin:8px 0">Registrar na <b>${reg.tabela === 'manutlog' ? 'Manutenção' : 'Bancada'}</b> (conta na sua produção de hoje):</p>${campos}
        <label class="campo" style="margin-top:10px"><span>O que foi feito</span><input class="r-desc" value="${B.esc(t.titulo + (t.obs ? ' — ' + t.obs : ''))}"></label>`
        : '<p class="peq mut2">Você não registra produção; a tarefa só fica marcada como feita.</p>'}`,
    botoes: [{ txt: 'Cancelar', valor: null }]
      .concat(podeReg ? [{ txt: 'Só marcar como feita', valor: { so: true } }] : [])
      .concat([{
        txt: podeReg ? 'Concluir e registrar' : 'Marcar como feita', cls: 'pri',
        validar: el => {
          if (!podeReg) return true;
          const q = el.querySelector('.r-q');
          if (reg.tabela === 'manutlog' && !(B.lerNum(q.value) > 0)) { q.classList.add('erro'); q.focus(); B.toast('Informe a quantidade (ou toque em "Só marcar como feita").'); return false; }
          return true;
        },
        valor: el => {
          if (!podeReg) return { so: true };
          const v = s => (el.querySelector(s) || {}).value;
          return { so: false, q: B.lerNum(v('.r-q')), min: B.lerNum(v('.r-min')), desc: String(v('.r-desc') || '').trim(), painel: v('.r-painel'), acao: v('.r-acao'), un: v('.r-un'), def: v('.r-def'), tipo: v('.r-tipo') };
        }
      }])
  });
  if (!res) return;
  let registro = null;
  if (!res.so) {
    const base = { id: ctx.novoId(), data: ctx.hoje(), tecnico: ctx.quem(), minutos: res.min, criado_em: ctx.agora(), tarefa: t.id };
    if (reg.tabela === 'manutlog') {
      const doc = Object.assign(base, { painel: res.painel, case: '', acao: res.acao, defeito: res.def, qtd: res.q, unidade: res.un, obs: res.desc });
      await ctx.D.salvar('manutlog', doc, { silencioso: true });
      registro = { tabela: 'manutlog', id: doc.id };
    } else {
      const doc = Object.assign(base, { tipo: res.tipo, item: null, qtd: res.q || null, descricao: res.desc });
      await ctx.D.salvar('producao', doc, { silencioso: true });
      registro = { tabela: 'producao', id: doc.id };
    }
  }
  const r = T.concluir(t, { eu: e, agora: ctx.agora(), hoje: ctx.hoje(), novoId: ctx.novoId, registro });
  await ctx.D.salvar('tarefas', [r.fechada].concat(r.proxima ? [r.proxima] : []), { silencioso: true });
  await ctx.D.registrar('tarefa', `concluiu a tarefa "${t.titulo}"${registro ? ' (registrada na ' + (registro.tabela === 'manutlog' ? 'Manutenção' : 'Bancada') + ')' : ''}`, t.id);
  B.toast(r.proxima ? `Feita! Próxima: ${B.dataSemana(r.proxima.data)}.` : 'Feita!');
  ctx.atualizar();
}
