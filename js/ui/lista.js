/* Tela: montar a lista de um evento — telas (painéis) em cima, itens sugeridos embaixo. */
import { novaTela } from './listas.js';
import { imprimirLista } from './imprimir.js';
import { novaSala, barraSalas, ligarBarraSalas } from './evento.js';
import { abrir3D } from './tres.js';
import { HISTORICO } from '../historico.js';
import { exportarProjeto } from './projeto.js';
import { escolherPatrimonios, temPatrimonio, textoPatrimonio } from './patrimonio.js';

const abertos = new Set();   // "por quê?" abertos
const NOME_CTRL = { 'send-660': 'MCTRL660', 'taurus-tb60': 'Taurus TB60', 'taurus-tb1': 'Taurus TB1' };

/* Linha "Projeto" de uma tela: o resumo do cabeamento (o desenho e os ajustes ficam no Projeto da sala) */
function projetoHtml(ctx, it) {
  const { B } = ctx;
  const p1 = (n, s, p) => n + ' ' + (n === 1 ? s : p);
  if (!it) return '';
  const txt = it.pl
    ? `${p1(it.pl.dados.portas.length, 'porta', 'portas')}${it.pl.dados.sentido === 'horizontal' ? ' (horizontal)' : ''} · ${p1(it.pl.energia.circuitos.length, 'circuito', 'circuitos')} · ${p1(it.pl.energia.reguas.length, 'régua', 'réguas')}${it.ctrl.item ? ' · ' + (it.ctrl.qtd > 1 ? it.ctrl.qtd + ' × ' : '') + NOME_CTRL[it.ctrl.item] : ''}`
    : `${p1(it.portas, 'porta', 'portas')} (estimado — sem desenho em m²)`;
  return `<div class="proj-linha">${B.ico('painel')} <b>Projeto</b> <span class="peq muted cresce">${txt}</span><button class="btn sm ir-projeto">Ver o projeto</button></div>`;
}

/* Palco e estrutura de uma tela no chão: a mesma conta do Calculator (mão francesa, pesos, segunda linha) */
function estruturaHtml(ctx, t, pode) {
  const { B, M } = ctx;
  const est = M.estruturaDaTela(t, ctx.catIdx());
  const pl = t.palco || {};
  const ro = pode ? '' : 'disabled';
  const v = x => (x == null || x === '' ? '' : String(x).replace('.', ','));
  const m = x => B.num(x).replace(/^(\d+)$/, '$1');
  const resumo = !est ? '<span class="mut2">Painel mais baixo que 0,96 m: sem mão francesa.</span>'
    : `<span><b>${est.fileiras} fileiras</b> de mão francesa</span>
       <span>${est.pilha.map(h => B.num(h)).join(' + ')} m${est.segunda_linha ? ' <b class="amarelo">+ segunda linha (1,92)</b>' : ''}</span>
       <span><b>${est.pesos} pesos</b> por fileira</span>
       <span class="mut2">alcança ${B.num(est.alto)} m ${est.noPalco ? 'apoiada no palco' : est.sobre ? 'saindo do chão, atrás do palco' : 'do chão'}</span>
       ${est.raso ? '<span class="amarelo">palco com menos de 0,80 m de fundo: ela vai no chão</span>' : ''}`;
  return `<div class="estrutura-tela">
    <label class="linha-flex peq" style="margin-bottom:8px"><input type="checkbox" data-pal="sobre" ${pl.sobre ? 'checked' : ''} ${ro} style="width:20px;height:20px"> Painel em cima do palco</label>
    ${pl.sobre ? `<div class="grade g3 m1" style="margin-bottom:8px">
      <label class="campo"><span>Altura do palco (m)</span><input inputmode="decimal" data-pal="altura_m" data-k="pal-${B.esc(t.id)}-a" value="${v(pl.altura_m)}" placeholder="Ex.: 0,60" ${ro}></label>
      <label class="campo"><span>Fundo do palco (m)</span><input inputmode="decimal" data-pal="fundo_m" data-k="pal-${B.esc(t.id)}-f" value="${v(pl.fundo_m)}" placeholder="opcional" ${ro}></label>
      <label class="campo"><span>Mão francesa apoia</span><select data-pal="mf" ${ro}>
        <option value="chao">No chão, atrás do palco</option><option value="palco" ${pl.mf === 'palco' ? 'selected' : ''}>No palco</option></select></label>
    </div>` : ''}
    <div class="res">${resumo}</div>
  </div>`;
}

async function exportar(ctx, lista) {
  const { B } = ctx;
  try {
    const n = await exportarProjeto(ctx, lista);
    await ctx.D.registrar('projeto', `exportou o projeto da lista ${B.nomeLista(lista)} (${n} folha${n === 1 ? '' : 's'})`, lista.id);
  } catch (e) { B.toast(e.message, { tipo: 'erro' }); }
}
let mostrarRemovidos = false;

/* Coluna "Separado" na própria lista (opcional, por aparelho): ir ticando item a item enquanto separam,
 * mesmo com a lista ainda em rascunho. Usa os mesmos campos do checklist de separação (sep_qtd, sep_marca). */
const SEP_CHAVE = 'led-sep-listas';
const sepLigadas = () => { try { return new Set(JSON.parse(localStorage.getItem(SEP_CHAVE) || '[]')); } catch (e) { return new Set(); } };
const sepGuardar = s => { try { localStorage.setItem(SEP_CHAVE, JSON.stringify([...s].slice(-200))); } catch (e) { /* sem storage: vale até recarregar */ } };
const sepDesligadas = new Set(); // desligou nesta sessão (mesmo com itens já separados)
function colunaSepLigada(ctx, lista, linhas) {
  if (sepDesligadas.has(lista.id)) return false;
  return sepLigadas().has(lista.id) || linhas.some(ctx.M.temSeparacao) || ['separando', 'separada'].includes(lista.status);
}

/* ---------------- recálculo (usado também por Listas e Regras) ---------------- */
const semMeta = l => { const c = Object.assign({}, l); delete c.atualizado_em; delete c.atualizado_por; return c; };

async function gravarLinhas(ctx, atuais, novas) {
  const porId = new Map(atuais.map(l => [l.id, l]));
  const mudaram = novas.filter(l => { const a = porId.get(l.id); return !a || JSON.stringify(semMeta(a)) !== JSON.stringify(semMeta(l)); });
  const ids = new Set(novas.map(l => l.id));
  const sairam = atuais.filter(l => !ids.has(l.id)).map(l => l.id);
  if (mudaram.length) await ctx.D.salvar('linhas', mudaram.map(l => Object.assign({}, l)), { silencioso: true });
  if (sairam.length) await ctx.D.excluir('linhas', sairam, { silencioso: true });
}

export function planoDeRecalculo(ctx, lista) {
  const { M } = ctx;
  const atuais = ctx.linhasDa(lista.id);
  const sug = M.calcularSugestoes(lista.telas || [], ctx.est.catalogo, ctx.regrasAtivas(), { sala: lista.projeto, linhas: atuais });
  const r = M.aplicarSugestoes(atuais, sug.itens, { novoId: ctx.novoId, listaId: lista.id });
  return { atuais, sug, novas: r.linhas, diff: r.diff, sugMudou: r.sugMudou, temSep: atuais.some(M.temSeparacao) };
}

/* Com algo já separado, mudança nas telas vira um diff para o técnico aplicar — nunca some check. */
export async function recalcularLista(ctx, lista, { forcar } = {}) {
  const p = planoDeRecalculo(ctx, lista);
  // "Manter a lista como está" (pedido do Caio, 08/12/2026): o projeto muda sem mexer na lista — só o que a pessoa
  // manda de propósito (forcar: aplicar mudanças, mover painéis, receber do Calculator) ainda grava
  if (lista.manter_lista && !forcar) return { pendente: false, mantida: true, diff: p.diff };
  if (p.temSep && p.diff.length && !forcar) return { pendente: true, diff: p.diff };
  await gravarLinhas(ctx, p.atuais, p.novas);
  return { pendente: false, diff: p.diff };
}

function qtdTipica(item) {
  const vs = HISTORICO.map(h => h.itens[item]).filter(v => v > 0).sort((a, b) => a - b);
  return vs.length ? vs[Math.floor(vs.length / 2)] : 1;
}

export const editavel = l => ['rascunho', 'pronta', 'separando', 'separada'].includes(l.status);

/* ---------------- render ---------------- */
export function render(ctx, [id]) {
  const { B, M } = ctx;
  const lista = ctx.lista(id);
  if (!lista) return `<button class="voltar" onclick="location.hash='#/listas'">${B.ico('back')} Listas</button><div class="card vazio">Lista não encontrada (pode ter sido excluída).</div>`;
  const cat = ctx.catIdx();
  const plano = planoDeRecalculo(ctx, lista);
  const linhas = ctx.linhasDa(id);
  const ativas = linhas.filter(M.linhaAtiva);
  const removidas = linhas.filter(l => l.recusado);
  const tot = M.totaisLista(lista, linhas, ctx.est.catalogo);
  const prog = M.progressoSeparacao(linhas);
  const pode = editavel(lista) && ctx.pode('listas');
  const pSep = ctx.pode('separacao'), vSep = ctx.ve('separacao'), pRet = ctx.pode('retorno'), vRet = ctx.ve('retorno');
  const podeObs = podeObsDa(ctx, lista);
  const { freq } = ctx.frequencias(lista);
  const esquec = lista.telas && lista.telas.length ? M.esquecidos(linhas, freq, { limiar: 0.6, catalogo: ctx.est.catalogo }).slice(0, 8) : [];
  const faltas = lista.status === 'retornada' || lista.status === 'cancelada' ? [] : M.faltasDeEstoque(lista, linhas, ctx.estadoEstoque(), { hoje: ctx.hoje() });
  const diverg = M.divergencias(linhas);
  const repetidos = M.itensRepetidos(linhas);
  const erros = plano.sug.erros.filter(e => e.tipo === 'ciclo');
  const infoTela = new Map(plano.sug.telas.map(t => [t.id, t]));
  const daSala = new Map(plano.sug.sala.telas.map(it => [it.tela.id, it]));
  const regraIdx = new Map(ctx.est.regras.map(r => [r.id, r]));

  /* ---- ações por status ---- */
  let acoes = '';
  const s = lista.status;
  if (s === 'rascunho') acoes = ctx.pode('listas') ? `<button class="btn pri grande cheio liberar">${B.ico('check')} Lista pronta — liberar para separação</button>` : '<p class="muted" style="margin:0">Rascunho — ainda sendo montada.</p>';
  else if (s === 'pronta' || s === 'separando') acoes = `<div class="prog-txt"><span>Separação</span><b>${prog.resolvidos} de ${prog.total} · ${prog.pct}%</b></div>${B.barra(prog.pct, prog.pct === 100 ? 'verde' : '')}
    <div style="height:10px"></div>${vSep ? `<button class="btn pri grande cheio ir-separar">${B.ico('box')} ${!pSep ? 'Ver a separação' : s === 'pronta' ? 'Começar a separação' : 'Continuar a separação'}</button>` : ''}
    ${s === 'pronta' && ctx.pode('listas') && !linhas.some(M.temSeparacao) ? '<button class="btn ghost sm voltar-rascunho" style="margin-top:8px">Voltar para rascunho</button>' : ''}`;
  else if (s === 'separada') acoes = `<div class="linha-flex peq muted" style="margin-bottom:10px">
      <span>Separada por <b>${B.esc((lista.sep && lista.sep.por) || '—')}</b> ${lista.sep && lista.sep.em ? B.quando(lista.sep.em, ctx.hoje()) : ''}</span>
      <span>· Conferida por <b>${lista.conf && lista.conf.por ? B.esc(lista.conf.por) : '<span class="amarelo">ninguém ainda</span>'}</b></span></div>
      ${lista.sep && lista.sep.justificativa ? `<div class="card alerta" style="margin-bottom:10px"><b>Saiu com pendência:</b> ${B.esc(lista.sep.justificativa)}</div>` : ''}
      ${pSep ? `<div class="grade g2 m1">${!(lista.conf && lista.conf.por) ? `<button class="btn grande conferir">${B.ico('check')} Registrar conferência</button>` : ''}
      <button class="btn pri grande saiu">${B.ico('truck')} Saiu para o evento</button></div>` : ''}
      <div class="linha-flex" style="margin-top:8px">${vSep ? '<button class="btn ghost sm ir-separar">Ver a separação</button>' : ''}${pSep ? '<button class="btn ghost sm reabrir-sep">Reabrir a separação</button>' : ''}</div>`;
  else if (s === 'em_evento') acoes = `<p class="muted peq" style="margin:0 0 10px">No evento ${lista.volta ? '· volta prevista ' + B.dataSemana(lista.volta) : ''}</p>${vRet ? `<button class="btn pri grande cheio ir-retorno">${B.ico('undo')} ${pRet ? 'Conferir o retorno' : 'Ver o retorno'}</button>` : ''}`;
  else if (s === 'retornada') {
    const r = M.resumoRetorno(linhas);
    acoes = `<p class="peq" style="margin:0 0 10px">Retorno conferido por <b>${B.esc((lista.ret && lista.ret.por) || '—')}</b> ${lista.ret && lista.ret.em ? B.quando(lista.ret.em, ctx.hoje()) : ''} ·
      ${r.falta ? `<b class="vermelho">${B.num(r.falta)} peças não voltaram</b>` : '<b class="verde">nada faltou</b>'}${r.avaria ? ` · <b class="amarelo">${B.num(r.avaria)} com avaria</b>` : ''}</p>
      ${vRet ? '<button class="btn ir-retorno">Ver o retorno</button>' : ''}`;
  } else if (s === 'cancelada') acoes = `<p class="muted">Lista cancelada.</p>${ctx.pode('listas') ? '<button class="btn reabrir">Reabrir como rascunho</button>' : ''}`;

  /* ---- telas ---- */
  const leds = ctx.est.catalogo.filter(c => c.cat === 'led' && (c.ativo !== false || (lista.telas || []).some(t => t.painel === c.id)));
  const telasHtml = (lista.telas || []).map((t, i) => {
    const info = infoTela.get(t.id);
    const b = info && info.bases;
    const k = c => `t-${t.id}-${c}`;
    const v = x => (x == null ? '' : String(x).replace('.', ','));
    const ro = pode ? '' : 'disabled';
    const campos = {
      medida: `<label class="campo"><span>Largura (m)</span><input inputmode="decimal" data-tc="largura_m" data-k="${k('l')}" value="${v(t.largura_m)}" ${ro}></label>
               <label class="campo"><span>Altura (m)</span><input inputmode="decimal" data-tc="altura_m" data-k="${k('a')}" value="${v(t.altura_m)}" ${ro}></label>`,
      grade: `<label class="campo"><span>Colunas</span><input inputmode="numeric" data-tc="colunas" data-k="${k('c')}" value="${v(t.colunas)}" ${ro}></label>
              <label class="campo"><span>Linhas</span><input inputmode="numeric" data-tc="linhas" data-k="${k('li')}" value="${v(t.linhas)}" ${ro}></label>`,
      m2: `<label class="campo"><span>Área (m²)</span><input inputmode="decimal" data-tc="m2" data-k="${k('m')}" value="${v(t.m2)}" ${ro}></label>`,
      gabinetes: `<label class="campo"><span>Gabinetes</span><input inputmode="numeric" data-tc="gabinetes" data-k="${k('g')}" value="${v(t.gabinetes)}" ${ro}></label>`
    };
    let res = '<span class="mut2">Informe a medida para o sistema montar a lista.</span>';
    if (info && info.erro === 'sem_painel') res = '<span class="vermelho">Escolha o painel.</span>';
    else if (b && b.gabinetes) {
      const ajuste = t.modo === 'medida' && (Math.abs(b.largura_m - (+t.largura_m || 0)) > 0.001 || Math.abs(b.altura_m - (+t.altura_m || 0)) > 0.001);
      const mxb = b.mistura, nomeM = id => B.esc(((ctx.item(id) || {}).nome || id || '').replace('Case de Led ', ''));
      const porModelo = mxb ? Object.keys(mxb.modelos).map(l => `${mxb.n[l]} × ${nomeM(mxb.ids[l])}`).join(' + ') : '';
      res = `${b.colunas && !mxb ? `<span>${b.colunas} × ${b.linhas} =</span>` : ''}<span><b>${b.gabinetes} gabinetes</b>${mxb ? ` (${porModelo})` : ''}</span>
        ${b.largura_m ? `<span class="${ajuste ? 'amarelo' : ''}">${B.num(b.largura_m)} × ${B.num(b.altura_m)} m${ajuste ? ' (ajustado ao gabinete)' : ''}</span>` : ''}
        <span><b>${b.cases} cases</b></span><span>${b.circuitos} circuitos</span><span>${b.portas} portas</span>
        <span>${B.num(b.potencia_max_w / 1000, 1)} kW máx</span><span>${B.num(b.peso_painel_kg, 1)} kg</span>`;
    }
    return `<div class="tela" data-t="${B.esc(t.id)}">
      <div class="linha-flex" style="margin-bottom:10px"><input class="inp cresce" data-tc="nome" data-k="${k('n')}" placeholder="Nome do painel (ex.: Central, Lateral esq., Testeira)" value="${B.esc(t.nome || '')}" ${ro}>
        ${pode ? `<button class="icon-btn sm rm-tela" title="Tirar este painel">${B.ico('trash')}</button>` : ''}</div>
      <div class="grade g2 m1">
        <label class="campo"><span>Modelo</span><select data-tc="painel" ${ro} class="${t.painel ? '' : 'erro'}">${t.painel ? '' : '<option value="" selected>— escolher o modelo —</option>'}${leds.map(c => `<option value="${B.esc(c.id)}" ${c.id === t.painel ? 'selected' : ''}>${B.esc(c.nome.replace('Case de Led ', ''))}</option>`).join('')}</select></label>
        <label class="campo"><span>Montagem</span><select data-tc="montagem" ${ro}>${Object.entries(B.MONTAGEM).map(([kk, vv]) => `<option value="${kk}" ${kk === (t.montagem || 'chao') ? 'selected' : ''}>${vv}</option>`).join('')}</select></label>
      </div>
      <div class="abas" style="margin:10px 0">${Object.entries({ medida: 'L × A', grade: 'Col × lin', m2: 'm²', gabinetes: 'Gab.' }).map(([kk, vv]) => `<button data-modo="${kk}" class="${(t.modo || 'medida') === kk ? 'on' : ''}" ${ro}>${vv}</button>`).join('')}</div>
      <div class="grade g2">${campos[t.modo || 'medida']}</div>
      <div class="res">${res}${b && b.gabinetes && b.colunas ? `<button class="btn sm ver-3d" style="margin-left:auto">${B.ico('painel')} Ver em 3D</button>` : ''}</div>
      ${(t.montagem || 'chao') === 'chao' && b && b.gabinetes ? estruturaHtml(ctx, t, pode) : ''}
      ${b && b.gabinetes ? projetoHtml(ctx, daSala.get(t.id)) : ''}
    </div>`;
  }).join('');

  /* ---- alertas ---- */
  const avisos = [];
  if (lista.manter_lista) {
    // o que o projeto de agora mudaria: quantidades (diff) e a sugestão das que você fixou
    const antes = new Map(plano.atuais.map(x => [x.id, x]));
    const sugs = plano.novas.filter(n => { const a = antes.get(n.id); return a && a.travado && M.linhaAtiva(a) && Number(a.sug) !== Number(n.sug); });
    avisos.push(`<div class="card dica lista-mantida"><h2>${B.ico('lock')} Lista mantida como está</h2>
      <p class="peq" style="margin:0 0 6px">O projeto da sala pode mudar (limite por cabo, desenho, painéis) sem mexer nesta lista. ${plano.diff.length || sugs.length ? 'Pelo projeto de agora, a lista ficaria assim:' : 'Por enquanto, o projeto e a lista batem.'}</p>
      ${plano.diff.length ? diffHtml(ctx, plano.diff) : ''}
      ${sugs.length ? `<div class="diff">${sugs.map(n => `<div><span>${B.esc(ctx.nomeItem(n.item))} <span class="mut2">(fixado em ${B.num(n.qtd)})</span></span><span class="mut2">sugestão ${B.num(antes.get(n.id).sug)} → ${B.num(n.sug)}</span></div>`).join('')}</div>` : ''}
      ${pode ? `<button class="btn sm soltar-lista" style="margin-top:6px">Voltar a acompanhar o projeto</button>` : ''}</div>`);
  }
  if (plano.temSep && plano.diff.length && !lista.manter_lista) {
    avisos.push(`<div class="card aviso"><h2>${B.ico('alerta')} A lista mudou depois que a separação começou</h2>
      <p class="peq" style="margin:0 0 6px">Aplicando, ${plano.diff.length} ite${plano.diff.length === 1 ? 'm muda' : 'ns mudam'}. <b>Nada do que já foi separado é desmarcado.</b></p>
      ${diffHtml(ctx, plano.diff)}<button class="btn pri aplicar-diff">Aplicar mudanças</button></div>`);
  }
  if (repetidos.length) avisos.push(`<div class="card aviso"><h2>${B.ico('alerta')} Item repetido na lista</h2>
    ${repetidos.map(r => `<div class="peq" style="margin:4px 0"><b>${B.esc(ctx.nomeItem(r.item))}</b> aparece ${r.vezes} vezes — as quantidades somam.</div>`).join('')}
    <p class="dica">Confira e remova a linha que sobra (ou ajuste a quantidade).</p></div>`);
  if (erros.length) avisos.push(`<div class="card alerta"><h2>${B.ico('alerta')} Regra com problema</h2><p class="peq">Há regras que dependem uma da outra em círculo e foram ignoradas: ${[...new Set(erros.map(e => e.regra))].map(r => B.esc(r)).join(', ')}. Corrija em Regras.</p></div>`);
  if (faltas.length) avisos.push(`<div class="card alerta"><h2>${B.ico('estoque')} Falta no estoque para estas datas</h2>
    ${faltas.map(f => `<div class="peq" style="margin:4px 0"><b>${B.esc(ctx.nomeItem(f.item))}</b>: precisa ${B.num(f.precisa)}, livres ${B.num(f.livre)} em ${B.dataSemana(f.dia)} → <b class="vermelho">faltam ${B.num(f.falta)}${(ctx.item(f.item) || {}).painel ? ' (' + B.num(Math.round(f.falta * ctx.item(f.item).painel.por_case)) + ' gabinetes)' : ''}</b>
      ${f.outras.length ? `<span class="mut2"> (em uso: ${f.outras.map(o => B.esc(ctx.lista(o.lista) ? B.nomeLista(ctx.lista(o.lista)) : 'outra lista') + ' ' + B.num(o.qtd)).join(', ')}${f.manut ? ', manutenção ' + B.num(f.manut) : ''})</span>` : f.manut ? `<span class="mut2"> (manutenção ${B.num(f.manut)})</span>` : ''}</div>`).join('')}
    <p class="dica">Sublocar, trocar por outro modelo ou rever a quantidade. Lista sem data não é checada.</p></div>`);
  if (esquec.length && pode) avisos.push(`<div class="card dica"><h2>${B.ico('info')} Costuma ir e não está nesta lista</h2>
    <div class="chips">${esquec.map(e => `<button class="chip add-esq" data-item="${B.esc(e.item)}">+ ${B.esc(ctx.nomeItem(e.item))} <span class="mut2">${Math.round(e.freq * 100)}%</span></button>`).join('')}</div>
    <p class="dica">% das listas de painel no chão que levaram o item. Se não vai mesmo, ignore.</p></div>`);
  if (diverg.length) avisos.push(`<div class="card aviso"><h2>${B.ico('lock')} Quantidades que você fixou</h2>
    ${diverg.map(d => `<div class="linha-flex peq" style="margin:4px 0"><span class="cresce"><b>${B.esc(ctx.nomeItem(d.item))}</b>: você fixou ${B.num(d.qtd)} — a regra sugere ${B.num(d.sug)}</span>${pode ? `<button class="btn sm usar-sug" data-id="${B.esc(d.id)}">Usar ${B.num(d.sug)}</button>` : ''}</div>`).join('')}</div>`);

  /* ---- itens ---- */
  const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS, cat);
  const grupos = new Map(C.ordem.map(k => [k, []]));
  for (const l of M.ordenarParaSeparar(ativas, ctx.est.catalogo, ctx.ORDEM_CAT, { lista })) grupos.get(C.de(l)).push(l);
  // coluna "Separado": quem pode separar tica na própria lista (rascunho, pronta ou separando)
  const verSep = vSep && ativas.length > 0;
  const sepOn = verSep && colunaSepLigada(ctx, lista, linhas);
  const sep = sepOn ? { pode: pSep && ['rascunho', 'pronta', 'separando'].includes(s) } : null;
  // categoria criada só nesta lista ("Backup"): aparece mesmo vazia, com + Item e editar
  const itensHtml = [...grupos.entries()].filter(([g, ls]) => ls.length || C.extra.has(g)).map(([g, ls]) => {
    const extra = C.extra.has(g);
    return `<div class="grupo${extra ? ' grupo-extra' : ''}" data-cat="${B.esc(g)}"><h3>${B.esc(C.nome(g))}${extra ? ` <span class="tag">só nesta lista</span>${pode ? ` <button class="link cat-editar" data-cat="${B.esc(g)}">editar</button>` : ''}` : ''}</h3>${ls.map(l => linhaHtml(ctx, l, cat, regraIdx, pode, sep, podeObs)).join('')}
      ${extra && !ls.length ? `<p class="dica cat-vazia">Categoria vazia: arraste itens para cá pela alça ⠿${pode ? ' ou use + Item' : ''}.</p>` : ''}
      ${extra && pode ? `<button class="btn sm add-na-cat" data-cat="${B.esc(g)}">${B.ico('add')} Item em ${B.esc(C.nome(g))}</button>` : ''}</div>`;
  }).join('');

  const irmas = lista.grupo ? M.salasDoEvento(ctx.est.listas, lista.grupo) : [];
  return `
  ${lista.grupo ? `<button class="voltar" data-ir="evento/${B.esc(lista.grupo)}">${B.ico('back')} Evento: ${B.esc(lista.evento || 'sem nome')}</button>` : `<button class="voltar" data-ir="listas">${B.ico('back')} Listas</button>`}
  <div class="cab"><div class="cresce"><h1>${lista.grupo && lista.sala ? `<span class="sala-tag">SALA</span>${B.esc(lista.sala)}` : B.esc(B.nomeLista(lista))}</h1>
    <div class="sub">${lista.grupo ? B.esc(lista.evento || '') + (irmas.length > 1 ? ` <span class="mut2">(${irmas.length} salas)</span>` : '') + ' · ' : ''}${lista.os ? 'OS ' + B.esc(lista.os) + ' · ' : ''}${B.pillStatus(lista.status)} ${lista.criada_por ? '<span class="mut2">· criada por ' + B.esc(lista.criada_por) + '</span>' : ''}</div></div>
    <div class="acoes"><button class="icon-btn imprimir" title="Imprimir / PDF">${B.ico('print')}</button><button class="icon-btn menu-lista" title="Mais">${B.ico('mais')}</button></div></div>

  <div class="card">${acoes}</div>

  <details class="card evento" ${lista.evento && lista.ida ? '' : 'open'}><summary class="h2" style="cursor:pointer;list-style:none">Evento
      <span class="dir peq mut2" style="text-transform:none;letter-spacing:0">${B.esc([lista.local, lista.ida ? B.dataBR(lista.ida) + (lista.volta ? ' → ' + B.dataBR(lista.volta) : '') : 'sem data'].filter(Boolean).join(' · '))} ▾</span></summary>
    <div class="grade g3" style="margin-top:12px">
      <label class="campo"><span>OS</span><input data-lc="os" data-k="l-os" value="${B.esc(lista.os || '')}" inputmode="text"></label>
      <label class="campo"><span>Evento</span><input data-lc="evento" data-k="l-ev" value="${B.esc(lista.evento || '')}"></label>
      <label class="campo"><span>Cliente</span><input data-lc="cliente" data-k="l-cl" value="${B.esc(lista.cliente || '')}"></label>
      <label class="campo"><span>Agência</span><input data-lc="agencia" data-k="l-ag" value="${B.esc(lista.agencia || '')}" placeholder="Direto (sem agência)"></label>
      <label class="campo"><span>Sala / local no evento</span><input data-lc="sala" data-k="l-sala" value="${B.esc(lista.sala || '')}" placeholder="Ex.: Foyer, Hotel B — Plenária"></label>
      <label class="campo"><span>Local</span><input data-lc="local" data-k="l-lo" value="${B.esc(lista.local || '')}"></label>
      <label class="campo"><span>Ida (sai do galpão)</span><input type="date" data-lc="ida" data-k="l-ida" value="${lista.ida || ''}"></label>
      <label class="campo"><span>Volta</span><input type="date" data-lc="volta" data-k="l-vo" value="${lista.volta || ''}"></label>
      <label class="campo"><span>Responsável pelo projeto</span><input data-lc="responsavel_projeto" data-k="l-resp" value="${B.esc(lista.responsavel_projeto || '')}" placeholder="${B.esc(ctx.quem())}"></label>
    </div>
    <label class="campo" style="margin-top:10px"><span>Observações</span><textarea data-lc="obs" data-k="l-obs" rows="2">${B.esc(lista.obs || '')}</textarea></label>
  </details>

  ${barraSalas(ctx, lista, 'lista')}

  <div class="card"><h2>Painéis de LED <span class="conta">${(lista.telas || []).length}</span><span class="dir"><button class="btn sm ir-projeto">${B.ico('painel')} Projeto da sala</button></span></h2>
    ${telasHtml || '<p class="muted">Nenhum painel — lista de complemento: ponha os itens em <b>Adicionar item à mão</b> (rack posto à mão já traz os camlocks; régua, as prolongas). Vai mandar painel? Adicione o modelo e a medida e o sistema monta a lista.</p>'}
    ${pode ? `<button class="btn add-tela">${B.ico('add')} Adicionar painel</button>` : ''}
  </div>

  ${avisos.join('')}

  <div class="card"><h2>Itens da lista <span class="conta">${ativas.length}</span>
    <span class="dir peq mut2">${pode ? 'mude a quantidade e ela fica fixa ' : ''}${verSep ? `<button class="btn sm ver-sep ${sepOn ? 'on' : ''}" title="Mostrar a coluna para ir ticando o que já foi separado">${B.ico('check')} Separado</button>` : ''}</span></h2>
    ${sepOn ? `<div class="prog-txt"><span>${prog.parcial ? `<span class="amarelo">${prog.parcial} parcia${prog.parcial === 1 ? 'l' : 'is'}</span>` : 'Separado'}${prog.faltou ? ` · <span class="vermelho">${prog.faltou} faltaram</span>` : ''}${s === 'rascunho' && prog.resolvidos ? ' <span class="mut2">· lista ainda em rascunho</span>' : ''}</span><b>${prog.resolvidos} de ${prog.total} · ${prog.pct}%</b></div>
      ${B.barra(prog.pct, prog.pct === 100 ? 'verde' : '')}
      <p class="dica" style="margin:6px 0 10px">${sep && sep.pode ? 'Toque no quadrado quando o item estiver separado. Separou só uma parte? Toque no número e diga quantos.' : 'Só para ver — a separação desta lista está fechada ou você não tem acesso à separação.'}</p>
      ${sep && sep.pode && ativas.some(l => M.statusSeparacao(l) === 'pendente') ? `<button class="btn ok sm sep-todos" style="margin:0 0 10px">${B.ico('check')} Marcar todos como separados (${ativas.filter(l => M.statusSeparacao(l) === 'pendente').length})</button>` : ''}` : ''}
    <div class="itens-lista">${itensHtml || `<p class="muted">${(lista.telas || []).length ? 'Os itens aparecem aqui assim que houver um painel com medida.' : 'Lista sem painel: use <b>Adicionar item à mão</b> abaixo.'}</p>`}</div>
    ${pode ? `<div class="linha-flex" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn add-item">${B.ico('add')} Adicionar item à mão</button><button class="btn add-cat" title="Uma categoria só desta lista (ex.: Backup) — não mexe no Catálogo">${B.ico('add')} Categoria</button>${(lista.ordem_itens || []).length ? '<button class="btn ghost sm ordem-galpao" title="Desfaz a ordem arrastada: volta à ordem do galpão (Catálogo)">Voltar à ordem do galpão</button>' : ''}</div>` : ''}
    ${pode && ativas.length > 1 ? '<p class="dica" style="margin:8px 0 0">Segure a alça ⠿ e arraste para mudar o item de lugar — ou para outra categoria (vale na separação, na impressão e no PDF).</p>' : ''}
    ${podeObs && ativas.length ? `<p class="dica" style="margin:8px 0 0">${B.ico('nota')} em cada item: observação (sai na coluna <b>Obs.</b> da lista impressa e da lista no PDF do projeto).</p>` : ''}
    ${removidas.length ? `<div style="margin-top:12px"><button class="link ver-removidos">${mostrarRemovidos ? 'Esconder' : 'Ver'} itens tirados da lista (${removidas.length})</button>
      ${mostrarRemovidos ? removidas.map(l => `<div class="linha-flex peq" style="margin:6px 0"><span class="cresce mut2"><s>${B.esc(ctx.nomeItem(l.item))}</s> — a regra sugere ${B.num(l.sug)}</span>${pode ? `<button class="btn sm devolver" data-id="${B.esc(l.id)}">Devolver</button>` : ''}</div>`).join('') : ''}</div>` : ''}
  </div>

  <div class="rodape-fixo">
    <div>Cases <b>${B.num(tot.cases_led)}</b></div><div>Gabinetes <b>${B.num(tot.gabinetes)}</b></div><div>m² <b>${B.num(tot.m2)}</b></div>
    <div>Itens <b>${tot.linhas}</b></div><div>Peças <b>${B.num(tot.pecas)}</b></div>
    <div>Peso painéis <b>${B.num(tot.peso_painel_kg, 1)} kg</b></div><div>Potência <b>${B.num(tot.potencia_max_w / 1000, 1)} kW</b> <span class="mut2">máx · ${B.num(tot.potencia_med_w / 1000, 1)} méd</span></div>
  </div>`;
}

function diffHtml(ctx, diff) {
  const { B } = ctx;
  return `<div class="diff">${diff.map(d => {
    const delta = d.para - d.de;
    if (d.tipo === 'repetida') return `<div><span>${B.esc(ctx.nomeItem(d.item))} <span class="mut2">(linha repetida sai)</span></span><span class="menos">−${B.num(d.de)}</span></div>`;
    return `<div><span>${B.esc(ctx.nomeItem(d.item))}</span><span class="${delta > 0 ? 'mais' : 'menos'}">${delta > 0 ? '+' : '−'}${B.num(Math.abs(delta))} <span class="mut2">(${B.num(d.de)} → ${B.num(d.para)})</span></span></div>`;
  }).join('')}</div>`;
}

/* observação do item: quem monta a lista ou quem separa, enquanto a lista não saiu (também no rascunho) */
const podeObsDa = (ctx, lista) => editavel(lista) && (ctx.pode('listas') || ctx.pode('separacao'));

function linhaHtml(ctx, l, cat, regraIdx, pode, sep, podeObs) {
  const { B, M } = ctx;
  const c = M.itemDaLinha(l, cat);
  const aberto = abertos.has(l.id);
  const sub = [];
  const st = sep ? M.statusSeparacao(l) : null;
  if (st === 'parcial') sub.push(`<b class="amarelo">separado ${B.num(l.sep_qtd)} de ${B.num(l.qtd)}</b>`);
  if (st === 'faltou') sub.push(`<b class="vermelho">faltou no galpão${l.sep_qtd ? ' (' + B.num(l.sep_qtd) + ' separados)' : ''}</b>`);
  if (st === 'na') sub.push('não se aplica neste evento');
  if (sep && l.sep_por && st !== 'pendente') sub.push(`<span class="mut2">${B.esc(l.sep_por)} · ${B.quando(l.sep_em, ctx.hoje())}</span>`);
  // patrimônio: quais peças vão (só itens que têm número no Catálogo, ou a linha já tem algum)
  if (temPatrimonio(ctx, l)) {
    const lis = ctx.lista(l.lista);
    const podePat = lis && editavel(lis) && (ctx.pode('listas') || ctx.pode('separacao'));
    const ps = l.patrimonios || [];
    const txt = ps.length ? `<b class="pat-txt">${textoPatrimonio(B, l)}</b>${ps.length !== +l.qtd ? ` <span class="amarelo">(${ps.length} de ${B.num(l.qtd)})</span>` : ''}` : '<span class="mut2">sem patrimônio marcado</span>';
    sub.push(txt + (podePat ? ` <button class="link pat-btn" data-id="${B.esc(l.id)}">${ps.length ? 'trocar' : 'escolher'}</button>` : ''));
  }
  if (String(l.obs || '').trim()) sub.push(`<span class="obs-lin">Obs.: ${B.esc(l.obs)}</span>`);
  if (l.origem === 'manual') sub.push(c && c.avulso ? '<span class="tag">fora do catálogo</span>' : 'adicionado à mão');
  if (l.travado && l.origem === 'regra') sub.push(`<span class="tag">${B.ico('lock')} fixo</span> regra: ${B.num(l.sug)}`);
  const temPq = (l.origens && l.origens.length) || l.origem === 'manual';
  if (temPq) sub.push(`<button class="link pq" data-id="${B.esc(l.id)}">${aberto ? 'fechar' : 'por quê?'}</button>`);
  const porque = aberto ? `<div class="porque">${(l.origens || []).map(o => {
    const r = regraIdx.get(o.regra);
    return `<div>• ${B.esc(B.fraseOrigem(o, cat))}${r && r.obs ? `<br><span class="mut2">${B.esc(r.obs)}</span>` : ''}</div>`;
  }).join('') || (c && c.avulso ? '<div>Item fora do catálogo, posto à mão — não entra no estoque nem nas regras.</div>' : '<div>Adicionado à mão — nenhuma regra sugere este item.</div>')}
    ${l.travado ? `<div class="amarelo">Você fixou ${B.num(l.qtd)}. Recalcular não mexe nesta quantidade.</div>` : ''}</div>` : '';
  return `<div class="lin ${l.travado ? 'travada' : ''} ${l.origem === 'manual' ? 'manual' : ''} ${sep ? 'com-sep sep-' + st : ''} ${pode ? 'com-alca' : ''}" data-id="${B.esc(l.id)}">
    ${pode ? B.alcaHtml('Arraste para mudar de lugar — ou para outra categoria (↑ ↓ no teclado)') : ''}
    ${sep ? `<button class="sep-btn" aria-label="${st === 'ok' ? 'Desmarcar separado' : 'Marcar como separado'}" ${sep.pode ? '' : 'disabled'}>${B.ico('check')}</button>` : ''}
    <div class="nome">${B.esc(c ? c.nome : '(item removido do catálogo)')}<small>${sub.join(' · ')}</small></div>
    ${sep ? `<button class="sep-q num" title="Quantos foram separados" ${sep.pode ? '' : 'disabled'}>${l.sep_qtd != null ? B.num(l.sep_qtd) : '0'}<small>/${B.num(l.qtd)}</small></button>` : ''}
    <input class="qtd num" inputmode="decimal" data-k="q-${B.esc(l.id)}" value="${String(l.qtd).replace('.', ',')}" ${pode ? '' : 'disabled'} aria-label="Quantidade">
    <div class="acoes-lin">${podeObs ? `<button class="icon-btn sm obs-btn ${String(l.obs || '').trim() ? 'on' : ''}" title="${c && c.avulso && pode ? 'Nome, categoria e observação' : 'Observação'}" aria-label="Observação">${B.ico('nota')}</button>` : ''}${pode ? `<button class="icon-btn sm rm" title="Tirar da lista">${B.ico('x')}</button>` : ''}</div>
    ${porque}
  </div>`;
}

/* ---------------- eventos ---------------- */
export function ligar(el, ctx, [id]) {
  const { B, M } = ctx;
  const lista = ctx.lista(id);
  el.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ctx.ir(b.dataset.ir); });
  if (!lista) return;
  ligarBarraSalas(el, ctx, lista, 'lista');

  // lista sem nada separado acompanha regras novas sozinha — quantidades e a sugestão das fixadas à mão
  // (na nuvem, só com o aparelho em dia: recalcSozinho)
  const plano = planoDeRecalculo(ctx, lista);
  if (!lista.manter_lista && !plano.temSep && (plano.diff.length || plano.sugMudou) && editavel(lista) && ctx.pode('listas') && ctx.recalcSozinho()) {
    recalcularLista(ctx, lista).then(() => ctx.atualizar());
    return;
  }

  const salvarLista = async (campos, { recalc } = {}) => {
    Object.assign(lista, campos);
    await ctx.D.salvar('listas', lista, { silencioso: true });
    if (recalc) {
      const r = await recalcularLista(ctx, lista);
      if (r.pendente) B.toast('A separação já começou: confira as mudanças no aviso amarelo.');
    }
    ctx.atualizar();
  };

  // cabeçalho
  if (!ctx.pode('listas')) el.querySelectorAll('[data-lc]').forEach(inp => { inp.disabled = true; });
  else el.querySelectorAll('[data-lc]').forEach(inp => {
    inp.addEventListener('change', async () => {
      const campo = inp.dataset.lc;
      const v = inp.value.trim() || (inp.type === 'date' ? null : '');
      // sala de um evento: OS, nome, cliente e agência são do evento (mudam em todas as salas);
      // datas e local podem ser diferentes por sala/hotel — pergunta
      const outras = lista.grupo ? ctx.M.salasDoEvento(ctx.est.listas, lista.grupo).filter(l => l.id !== lista.id) : [];
      if (outras.length && ['os', 'evento', 'cliente', 'agencia'].includes(campo)) {
        for (const l of outras) { l[campo] = v; await ctx.D.salvar('listas', l, { silencioso: true }); }
        B.toast(`Atualizado também nas outras ${outras.length} sala${outras.length === 1 ? '' : 's'} do evento.`);
      } else if (outras.length && ['ida', 'volta', 'local'].includes(campo) && outras.some(l => (l[campo] || null) !== v)
        && await B.confirmar('Mudar nas outras salas também?', `As outras ${outras.length} sala${outras.length === 1 ? '' : 's'} do evento: ${outras.map(l => B.esc(l.sala || 'sem nome')).join(', ')}.`, { sim: 'Mudar em todas' })) {
        for (const l of outras) { l[campo] = v; await ctx.D.salvar('listas', l, { silencioso: true }); }
      }
      salvarLista({ [campo]: v });
    });
  });

  // telas
  el.querySelectorAll('.tela[data-t]').forEach(box => {
    const t = (lista.telas || []).find(x => x.id === box.dataset.t);
    if (!t) return;
    const v3 = box.querySelector('.ver-3d');
    if (v3) v3.onclick = () => abrir3D(ctx, lista, t);
    // palco da tela (muda a mão francesa e os pesos)
    box.querySelectorAll('[data-pal]').forEach(inp => {
      inp.addEventListener('change', () => {
        const campo = inp.dataset.pal;
        let v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (campo === 'altura_m' || campo === 'fundo_m') { v = B.lerNum(v); if (v != null && !(v >= 0 && v < 10)) { inp.classList.add('erro'); return; } }
        t.palco = Object.assign({ sobre: false, altura_m: null, fundo_m: null, mf: 'chao' }, t.palco || {}, { [campo]: v });
        salvarLista({ telas: lista.telas }, { recalc: true });
      });
    });
    box.querySelectorAll('[data-tc]').forEach(inp => {
      inp.addEventListener('change', () => {
        const campo = inp.dataset.tc;
        let v = inp.value;
        if (!['nome', 'painel', 'montagem'].includes(campo)) v = B.lerNum(v);
        t[campo] = v;
        salvarLista({ telas: lista.telas }, { recalc: campo !== 'nome' });
      });
    });
    box.querySelectorAll('[data-modo]').forEach(b => {
      b.onclick = () => {
        // converte a medida atual para o modo novo, para não perder o que foi digitado
        const g = M.geometriaDaTela(t, ctx.catIdx());
        t.modo = b.dataset.modo;
        if (g && g.gabinetes) {
          // placas misturadas: as linhas da grade são do modelo da tela (a grade fina é da placa menor)
          if (t.modo === 'grade' && g.colunas) { t.colunas = g.colunas; t.linhas = g.mistura ? Math.max(1, Math.round(g.linhas_modelo)) : g.linhas; }
          if (t.modo === 'medida' && g.colunas) { t.largura_m = g.largura_m; t.altura_m = g.altura_m; }
          if (t.modo === 'm2') t.m2 = g.m2;
          if (t.modo === 'gabinetes') t.gabinetes = g.gabinetes;
        }
        salvarLista({ telas: lista.telas }, { recalc: true });
      };
    });
    const rm = box.querySelector('.rm-tela');
    if (rm) rm.onclick = async () => {
      if (!(await B.confirmar('Tirar este painel?', `Os itens que vieram só dele saem da lista.`, { sim: 'Tirar', perigo: true }))) return;
      lista.telas = lista.telas.filter(x => x.id !== t.id);
      salvarLista({ telas: lista.telas }, { recalc: true });
    };
  });
  const addTela = el.querySelector('.add-tela');
  if (addTela) addTela.onclick = () => { lista.telas = (lista.telas || []).concat([novaTela(ctx)]); salvarLista({ telas: lista.telas }); };

  // linhas
  el.querySelectorAll('.lin[data-id]').forEach(row => {
    const l = ctx.est.linhas.find(x => x.id === row.dataset.id);
    if (!l) return;
    const q = row.querySelector('.qtd');
    q.addEventListener('focus', () => q.select());
    q.addEventListener('change', async () => {
      const v = B.lerNum(q.value);
      if (v == null || v < 0) { q.value = String(l.qtd).replace('.', ','); return; }
      if (v === 0) return tirar(l);
      await ctx.D.salvar('linhas', M.editarQuantidade(l, v), { silencioso: true });
      ctx.atualizar();
    });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') q.blur(); });
    const rm = row.querySelector('.rm');
    if (rm) rm.onclick = () => tirar(l);
    const ob = row.querySelector('.obs-btn');
    if (ob) ob.onclick = () => editarObs(l);
  });
  // o lápis do item: observação (todos que podem); quem monta a lista também muda a categoria (e o avulso, o nome)
  async function editarObs(l) {
    const dica = 'Sai na coluna <b>Obs.</b> da lista impressa e da lista no PDF do projeto. Ex.: "faltam 10, chegam amanhã".';
    const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS, ctx.catIdx());
    if (M.ehAvulso(l.item) && ctx.pode('listas')) {
      const r = await formAvulso(ctx, { nome: M.nomeAvulso(l.item), cat: C.de(l), obs: l.obs }, { titulo: 'Item fora do catálogo', lista, linhaId: l.id });
      if (!r) return;
      const k = await gravarCategoria(ctx, lista, r);
      await ctx.D.salvar('linhas', Object.assign({}, l, { item: M.idAvulso(r.nome), cat: k, obs: r.obs }), { silencioso: true });
      return ctx.atualizar();
    }
    if (!ctx.pode('listas')) {
      const t = await B.pedirTexto('Observação', { rotulo: ctx.nomeItem(l.item), valor: l.obs || '', multilinha: true, dica });
      if (t == null || t === (l.obs || '')) return;
      await ctx.D.salvar('linhas', Object.assign({}, l, { obs: t }), { silencioso: true });
      return ctx.atualizar();
    }
    const r = await B.modal({
      titulo: ctx.nomeItem(l.item),
      corpo: `<label class="campo"><span>Observação</span><textarea class="f-obs" rows="3" autofocus>${B.esc(l.obs || '')}</textarea></label>
        <p class="dica">${dica}</p>
        <div style="margin-top:8px">${campoCategoria(ctx, lista, C.de(l))}</div>
        <p class="dica f-erro" hidden></p>`,
      botoes: [{ txt: 'Cancelar', valor: null }, {
        txt: 'Salvar', cls: 'pri',
        validar: m => { const c = lerCategoria(m); return erroNoModal(m, c.nova && !c.nova.nome ? 'Escreva o nome da categoria nova.' : ''); },
        valor: m => Object.assign({ obs: m.querySelector('.f-obs').value.trim() }, lerCategoria(m))
      }],
      aoAbrir: m => ligarCampoCategoria(m)
    });
    if (!r) return;
    const k = await gravarCategoria(ctx, lista, r);
    const nova = comCategoria(ctx, Object.assign({}, l, { obs: r.obs }), k);
    if (JSON.stringify(nova) !== JSON.stringify(l)) await ctx.D.salvar('linhas', nova, { silencioso: true });
    ctx.atualizar();
  }

  // ---- arrastar os itens: muda o lugar (lista.ordem_itens) e, solto em outra categoria, a categoria (linha.cat) ----
  const caixaItens = el.querySelector('.itens-lista');
  if (caixaItens && ctx.pode('listas') && editavel(lista)) B.arrastavel(caixaItens, {
    caixa: '.grupo', item: '.lin[data-id]', alca: '.alca', entreCaixas: true, cabeca: 'h3',
    aoSoltar: async ({ el: row, de, para, teclado }) => {
      const porId = id => ctx.est.linhas.find(x => x.id === id);
      const l = porId(row.dataset.id);
      const ordem = [...new Set([...caixaItens.querySelectorAll('.lin[data-id]')].map(r => (porId(r.dataset.id) || {}).item).filter(Boolean))];
      const antes = { ordem: lista.ordem_itens || null, linha: l && Object.assign({}, l) };
      lista.ordem_itens = ordem;
      await ctx.D.salvar('listas', lista, { silencioso: true });
      if (l && de !== para && para.dataset.cat) {
        const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS);
        await ctx.D.salvar('linhas', comCategoria(ctx, l, para.dataset.cat), { silencioso: true });
        B.toast(`${ctx.nomeItem(l.item)} foi para ${C.nome(para.dataset.cat)}.`, { acao: 'Desfazer', onAcao: async () => {
          lista.ordem_itens = antes.ordem;
          await ctx.D.salvar('listas', lista, { silencioso: true });
          await ctx.D.salvar('linhas', antes.linha, { silencioso: true });
          ctx.atualizar();
        } });
      }
      ctx.atualizar();
      // pelo teclado, a alça continua com o foco (no lugar novo) para seguir apertando ↑ ↓
      if (teclado) requestAnimationFrame(() => {
        const h = document.querySelector(`.itens-lista .lin[data-id="${CSS.escape(row.dataset.id)}"] .alca`);
        if (h) h.focus({ preventScroll: true });
      });
    }
  });
  const galpao = el.querySelector('.ordem-galpao');
  if (galpao) galpao.onclick = () => salvarLista({ ordem_itens: null });

  // ---- categoria só desta lista: criar, editar (nome e lugar) ou desfazer ----
  const addCat = el.querySelector('.add-cat');
  if (addCat) addCat.onclick = async () => {
    const r = await B.modal({
      titulo: 'Categoria só desta lista',
      corpo: `<p class="dica" style="margin:0">Ex.: <b>Backup</b>. Não mexe no Catálogo: vale só nesta lista (na separação, na impressão e no PDF). Depois, ponha itens nela pelo <b>+ Item</b> dela ou arrastando pela alça ⠿.</p>
        ${camposNovaCategoria(ctx, lista)}<p class="dica f-erro" hidden></p>`,
      botoes: [{ txt: 'Cancelar', valor: null }, { txt: 'Criar', cls: 'pri', validar: m => erroNoModal(m, lerNovaCategoria(m).nome ? '' : 'Escreva o nome da categoria.'), valor: lerNovaCategoria }],
      aoAbrir: m => { const i = m.querySelector('.nc-nome'); i.focus(); i.addEventListener('keydown', e => { if (e.key === 'Enter') m.querySelector('.modal-pe .pri').click(); }); }
    });
    if (!r) return;
    const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS);
    if (C.ordem.some(k => norm(C.nome(k)) === norm(r.nome))) return B.toast(`A lista já tem a categoria ${r.nome}.`);
    await gravarCategoria(ctx, lista, { nova: r });
    ctx.atualizar();
    B.toast(`Categoria ${r.nome} criada — ponha itens nela pelo + Item ou arrastando.`);
  };
  el.querySelectorAll('.cat-editar').forEach(b => {
    b.onclick = async () => {
      const k = b.dataset.cat, c0 = (lista.categorias || []).find(c => c.id === k);
      if (!c0) return;
      const r = await B.modal({
        titulo: 'Categoria ' + c0.nome,
        corpo: `${camposNovaCategoria(ctx, lista, { nome: c0.nome, depois: c0.depois, semId: k })}<p class="dica f-erro" hidden></p>
          <p class="dica">Apagar a categoria não tira os itens da lista: cada um volta para a categoria dele no Catálogo (o item fora do catálogo vai para Outros).</p>`,
        botoes: [{ txt: 'Cancelar', valor: null }, { txt: 'Apagar categoria', cls: 'danger', valor: 'apagar' },
          { txt: 'Salvar', cls: 'pri', validar: m => erroNoModal(m, lerNovaCategoria(m).nome ? '' : 'Escreva o nome da categoria.'), valor: lerNovaCategoria }]
      });
      if (!r) return;
      if (r === 'apagar') {
        const doCat = ctx.linhasDa(lista.id).filter(x => x.cat === k);
        if (doCat.length) await ctx.D.salvar('linhas', doCat.map(x => { const n = Object.assign({}, x); if (M.ehAvulso(n.item)) n.cat = 'outros'; else delete n.cat; return n; }), { silencioso: true });
        return salvarLista({ categorias: (lista.categorias || []).filter(c => c.id !== k).map(c => (c.depois === k ? Object.assign({}, c, { depois: c0.depois || '' }) : c)) });
      }
      return salvarLista({ categorias: (lista.categorias || []).map(c => (c.id === k ? Object.assign({}, c, { nome: r.nome, depois: r.depois }) : c)) });
    };
  });
  // "+ Item" dentro da categoria da lista: do catálogo (já na lista? vem para cá) ou fora do catálogo
  el.querySelectorAll('.add-na-cat').forEach(b => {
    b.onclick = async () => {
      const k = b.dataset.cat, C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS);
      const item = await B.escolherItem(ctx.est.catalogo, { titulo: 'Item em ' + C.nome(k), categorias: ctx.CATEGORIAS, avulso: true });
      if (!item) return;
      if (typeof item === 'object') {
        const r = await formAvulso(ctx, { nome: item.avulso, qtd: 1, cat: k }, { titulo: 'Item fora do catálogo', lista, comQtd: true });
        if (!r) return;
        const cat2 = await gravarCategoria(ctx, lista, r);
        await ctx.D.salvar('linhas', novaLinhaManual(ctx, lista, M.idAvulso(r.nome), r.qtd, { cat: cat2, obs: r.obs }), { silencioso: true });
        await ctx.D.registrar('item_avulso', `pôs ${B.num(r.qtd)} × ${r.nome} (fora do catálogo) na lista ${B.nomeLista(lista)}`, lista.id);
        return ctx.atualizar();
      }
      const existe = ctx.linhasDa(lista.id).find(x => x.item === item && !x.recusado);
      if (existe) {
        await ctx.D.salvar('linhas', comCategoria(ctx, existe, k), { silencioso: true });
        ctx.atualizar();
        return B.toast(`${ctx.nomeItem(item)} já estava na lista: veio para ${C.nome(k)} (${B.num(existe.qtd)}).`);
      }
      const q = await B.pedirNumero(ctx.nomeItem(item), { rotulo: 'Quantidade' });
      if (!q) return;
      const tirada = ctx.linhasDa(lista.id).find(x => x.item === item);
      if (tirada) await ctx.D.salvar('linhas', comCategoria(ctx, Object.assign({}, tirada, { recusado: false, qtd: q, travado: tirada.origem === 'regra' ? q !== tirada.sug : tirada.travado }), k), { silencioso: true });
      else await ctx.D.salvar('linhas', comCategoria(ctx, novaLinhaManual(ctx, lista, item, q), k), { silencioso: true });
      ctx.atualizar();
    };
  });
  async function tirar(l) {
    const antes = Object.assign({}, l);
    if (l.origem === 'manual') await ctx.D.excluir('linhas', l.id, { silencioso: true });
    else await ctx.D.salvar('linhas', Object.assign({}, l, { recusado: true }), { silencioso: true });
    ctx.atualizar();
    B.toast(`${ctx.nomeItem(l.item)} saiu da lista.`, { acao: 'Desfazer', onAcao: async () => { await ctx.D.salvar('linhas', antes, { silencioso: true }); ctx.atualizar(); } });
  }
  el.querySelectorAll('.pat-btn').forEach(b => {
    b.onclick = async e => {
      e.stopPropagation();
      const l = ctx.est.linhas.find(x => x.id === b.dataset.id);
      if (l && await escolherPatrimonios(ctx, lista, l)) ctx.atualizar();
    };
  });
  el.querySelectorAll('.pq').forEach(b => { b.onclick = () => { abertos.has(b.dataset.id) ? abertos.delete(b.dataset.id) : abertos.add(b.dataset.id); ctx.atualizar(); }; });
  el.querySelectorAll('.usar-sug').forEach(b => {
    b.onclick = async () => { const l = ctx.est.linhas.find(x => x.id === b.dataset.id); await ctx.D.salvar('linhas', M.editarQuantidade(l, l.sug), { silencioso: true }); ctx.atualizar(); };
  });
  el.querySelectorAll('.devolver').forEach(b => {
    b.onclick = async () => { const l = ctx.est.linhas.find(x => x.id === b.dataset.id); await ctx.D.salvar('linhas', Object.assign({}, l, { recusado: false, qtd: l.sug || l.qtd }), { silencioso: true }); ctx.atualizar(); };
  });
  // coluna "Separado": liga/desliga (por aparelho) e tica item a item, inclusive parcial
  const vs = el.querySelector('.ver-sep');
  if (vs) vs.onclick = () => {
    const ligadas = sepLigadas();
    if (vs.classList.contains('on')) { ligadas.delete(lista.id); sepDesligadas.add(lista.id); } else { ligadas.add(lista.id); sepDesligadas.delete(lista.id); }
    sepGuardar(ligadas);
    ctx.atualizar();
  };
  const gravarSep = async nova => {
    const primeira = !ctx.linhasDa(lista.id).some(M.temSeparacao);
    await ctx.D.salvar('linhas', nova, { silencioso: true });
    if (lista.status === 'pronta') {
      lista.status = 'separando';
      lista.sep_inicio = ctx.agora();
      await ctx.D.salvar('listas', lista, { silencioso: true });
      await ctx.D.registrar('separacao_iniciada', `começou a separar a lista ${B.nomeLista(lista)}`, lista.id);
    } else if (primeira && lista.status === 'rascunho') {
      await ctx.D.registrar('separacao_iniciada', `começou a separar a lista ${B.nomeLista(lista)} (ainda em rascunho)`, lista.id);
    }
    ctx.atualizar();
  };
  const sepTodos = el.querySelector('.sep-todos');
  if (sepTodos) sepTodos.onclick = async () => {
    const alvo = ctx.linhasDa(lista.id).filter(M.linhaAtiva).filter(l => M.statusSeparacao(l) === 'pendente');
    if (!alvo.length) return;
    if (!(await B.confirmar(`Marcar ${alvo.length} ${alvo.length === 1 ? 'item' : 'itens'} como separados?`,
      'Cada um fica com a quantidade toda da lista. Os que já estão parciais, em falta ou "não se aplica" não mudam.', { sim: 'Marcar todos' }))) return;
    gravarSep(alvo.map(l => M.marcarSeparado(l, { por: ctx.quem(), em: ctx.agora() })));
  };
  el.querySelectorAll('.lin.com-sep[data-id]').forEach(row => {
    const l = ctx.est.linhas.find(x => x.id === row.dataset.id);
    if (!l) return;
    const quem = () => ({ por: ctx.quem(), em: ctx.agora() });
    const b = row.querySelector('.sep-btn');
    if (b && !b.disabled) b.onclick = () => {
      gravarSep(M.statusSeparacao(l) === 'ok' ? M.desmarcar(l) : M.marcarSeparado(l, quem()));
      if (navigator.vibrate) navigator.vibrate(15);
    };
    const qs = row.querySelector('.sep-q');
    if (qs && !qs.disabled) qs.onclick = async () => {
      const v = await B.pedirNumero(ctx.nomeItem(l.item), { rotulo: `Quantos já foram separados (de ${B.num(l.qtd)})?`, valor: l.sep_qtd != null ? l.sep_qtd : '', max: +l.qtd });
      if (v == null) return;
      if (v > +l.qtd && !(await B.confirmar('Separou mais do que a lista pede?', `A lista pede ${B.num(l.qtd)} de ${B.esc(ctx.nomeItem(l.item))}. Fica ${B.num(v)} separados?`, { sim: `Sim, ${B.num(v)}` }))) return;
      gravarSep(v === 0 ? M.desmarcar(l) : M.marcarSeparado(l, Object.assign({ qtd: v }, quem())));
    };
  });
  const verRem = el.querySelector('.ver-removidos');
  if (verRem) verRem.onclick = () => { mostrarRemovidos = !mostrarRemovidos; ctx.atualizar(); };
  el.querySelectorAll('.add-esq').forEach(b => { b.onclick = () => adicionarManual(ctx, lista, b.dataset.item, qtdTipica(b.dataset.item)); });
  const addItem = el.querySelector('.add-item');
  if (addItem) addItem.onclick = async () => {
    const item = await B.escolherItem(ctx.est.catalogo, { titulo: 'Adicionar item', categorias: ctx.CATEGORIAS, avulso: true });
    if (!item) return;
    if (typeof item === 'object') {
      const r = await formAvulso(ctx, { nome: item.avulso, qtd: 1 }, { titulo: 'Item fora do catálogo', lista, comQtd: true });
      if (!r) return;
      const cat2 = await gravarCategoria(ctx, lista, r);
      await ctx.D.salvar('linhas', novaLinhaManual(ctx, lista, M.idAvulso(r.nome), r.qtd, { cat: cat2, obs: r.obs }), { silencioso: true });
      await ctx.D.registrar('item_avulso', `pôs ${B.num(r.qtd)} × ${r.nome} (fora do catálogo) na lista ${B.nomeLista(lista)}`, lista.id);
      ctx.atualizar();
      return B.toast(`${r.nome} entrou na lista.`);
    }
    const existe = ctx.linhasDa(lista.id).find(x => x.item === item);
    if (existe && !existe.recusado) { B.toast('Esse item já está na lista — mude a quantidade nele.'); const i = el.querySelector(`[data-k="q-${CSS.escape(existe.id)}"]`); if (i) i.focus(); return; }
    const q = await B.pedirNumero(ctx.nomeItem(item), { rotulo: 'Quantidade', valor: existe ? existe.sug || '' : '' });
    if (!q) return;
    await adicionarManual(ctx, lista, item, q, true);
  };
  const soltar = el.querySelector('.soltar-lista');
  if (soltar) soltar.onclick = () => manterLista(ctx, lista, false);
  const aplicar = el.querySelector('.aplicar-diff');
  if (aplicar) aplicar.onclick = async () => { await recalcularLista(ctx, lista, { forcar: true }); await ctx.D.registrar('lista_recalculada', `aplicou mudanças na lista ${B.nomeLista(lista)} durante a separação`, lista.id); ctx.atualizar(); };

  // status
  const liberar = el.querySelector('.liberar');
  if (liberar) liberar.onclick = () => liberarLista(ctx, lista);
  el.querySelectorAll('.ir-separar').forEach(b => { b.onclick = () => ctx.ir('separar/' + lista.id); });
  el.querySelectorAll('.ir-retorno').forEach(b => { b.onclick = () => ctx.ir('retorno/' + lista.id); });
  const volt = el.querySelector('.voltar-rascunho');
  if (volt) volt.onclick = () => salvarLista({ status: 'rascunho' });
  const conferir = el.querySelector('.conferir');
  if (conferir) conferir.onclick = () => registrarConferencia(ctx, lista);
  const saiu = el.querySelector('.saiu');
  if (saiu) saiu.onclick = async () => {
    if (!(lista.conf && lista.conf.por) && !(await B.confirmar('Sair sem conferência?', 'Ninguém registrou a conferência desta separação. O supervisor vai ver isso no painel.', { sim: 'Saiu assim mesmo' }))) return;
    await salvarLista({ status: 'em_evento', saiu_em: ctx.agora(), saiu_por: ctx.quem() });
    await ctx.D.registrar('lista_saiu', `marcou que a lista ${B.nomeLista(lista)} saiu para o evento`, lista.id);
  };
  const reabrirSep = el.querySelector('.reabrir-sep');
  if (reabrirSep) reabrirSep.onclick = async () => {
    if (!(await B.confirmar('Reabrir a separação?', 'Os itens já ticados continuam ticados. A conferência registrada é desfeita — alguém confere de novo depois.', { sim: 'Reabrir' }))) return;
    await salvarLista({ status: 'separando', conf: null });
    await ctx.D.registrar('separacao_reaberta', `reabriu a separação da lista ${B.nomeLista(lista)}`, lista.id);
    ctx.ir('separar/' + lista.id);
  };
  const reabrir = el.querySelector('.reabrir');
  if (reabrir) reabrir.onclick = () => salvarLista({ status: 'rascunho' });
  el.querySelector('.imprimir').onclick = () => imprimirLista(ctx, lista);
  el.querySelectorAll('.ir-projeto').forEach(b => { b.onclick = () => ctx.ir('projeto/' + lista.id); });
  el.querySelector('.menu-lista').onclick = () => menuLista(ctx, lista);
}

/* ---------------- categorias só desta lista ----------------
 * Pedido do Caio (08/12/2026): "criar uma categoria provisória só para essa lista, tipo Backup", sem ir no Catálogo.
 * lista.categorias = [{ id: 'lc-…', nome, depois }] (depois = a categoria de antes; vazio = no fim, antes de Outros);
 * o item vai para ela por linha.cat (arrastando, pelo lápis ou pelo "+ Item" da categoria). */
const NOVA_CAT = '__nova';
function opcoesDepois(ctx, lista, { depois = '', semId } = {}) {
  const { B, M } = ctx;
  const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS);
  const ks = C.ordem.filter(k => k !== 'outros' && k !== semId);
  return `<option value="" ${!depois ? 'selected' : ''}>No fim (antes de Outros)</option>`
    + ks.map(k => `<option value="${B.esc(k)}" ${k === depois ? 'selected' : ''}>Depois de ${B.esc(C.nome(k))}</option>`).join('');
}
function camposNovaCategoria(ctx, lista, { nome = '', depois = '', semId } = {}) {
  const { B } = ctx;
  return `<div class="grade g2 m1" style="margin-top:8px">
      <label class="campo"><span>Nome da categoria</span><input type="text" class="nc-nome" value="${B.esc(nome)}" placeholder="Ex.: Backup, Reserva, Palco 2"></label>
      <label class="campo"><span>Onde entra na lista</span><select class="nc-depois">${opcoesDepois(ctx, lista, { depois, semId })}</select></label>
    </div>`;
}
// o seletor de categoria de um item: as do catálogo, as desta lista e "+ Nova categoria…"
function campoCategoria(ctx, lista, atual, { rotulo = 'Categoria nesta lista' } = {}) {
  const { B, M } = ctx;
  const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS);
  return `<label class="campo"><span>${B.esc(rotulo)}</span><select class="f-cat">${C.ordem.map(k => `<option value="${B.esc(k)}" ${k === atual ? 'selected' : ''}>${B.esc(C.nome(k))}${C.extra.has(k) ? ' (só nesta lista)' : ''}</option>`).join('')}<option value="${NOVA_CAT}">+ Nova categoria (só nesta lista)…</option></select></label>
    <div class="f-nova-cat" hidden>${camposNovaCategoria(ctx, lista)}</div>`;
}
function ligarCampoCategoria(el) {
  const s = el.querySelector('.f-cat'), box = el.querySelector('.f-nova-cat');
  if (!s || !box) return;
  s.addEventListener('change', () => { box.hidden = s.value !== NOVA_CAT; if (!box.hidden) box.querySelector('.nc-nome').focus(); });
}
const lerNovaCategoria = el => ({ nome: (el.querySelector('.nc-nome').value || '').replace(/\s+/g, ' ').trim(), depois: el.querySelector('.nc-depois').value || '' });
// { cat, nova } — nova = { nome, depois } quando escolheu "+ Nova categoria"
function lerCategoria(el) {
  const s = el.querySelector('.f-cat');
  if (!s) return { cat: null, nova: null };
  return s.value === NOVA_CAT ? { cat: null, nova: lerNovaCategoria(el) } : { cat: s.value, nova: null };
}
// grava a categoria nova na lista (nome igual a uma que já existe: usa a que existe) e devolve a chave dela
async function gravarCategoria(ctx, lista, { cat, nova }) {
  if (!nova) return cat;
  const { M } = ctx;
  const C = M.categoriasDaLista(lista, ctx.ORDEM_CAT, ctx.CATEGORIAS);
  const igual = C.ordem.find(k => norm(C.nome(k)) === norm(nova.nome));
  if (igual) return igual;
  const id = 'lc-' + ctx.novoId();
  lista.categorias = (lista.categorias || []).concat([{ id, nome: nova.nome, depois: nova.depois || '' }]);
  await ctx.D.salvar('listas', lista, { silencioso: true });
  return id;
}
// a linha numa categoria: a do catálogo dela = sem marca (linha.cat sai); outra = linha.cat (o avulso sempre leva)
function comCategoria(ctx, l, k) {
  const c = ctx.catIdx().get(l.item), nova = Object.assign({}, l);
  if (c && c.cat === k) delete nova.cat; else nova.cat = k;
  return nova;
}
const erroNoModal = (el, msg) => { const e = el.querySelector('.f-erro'); if (e) { e.hidden = !msg; e.textContent = msg || ''; e.classList.toggle('vermelho', !!msg); } return !msg; };

/* Item fora do catálogo: nome, (quantidade), categoria (as da lista e "+ Nova categoria") e observação. Nome repetido
 * na mesma lista não pode (o nome é a chave do item). Devolve { nome, qtd, cat, nova, obs } ou null. */
function formAvulso(ctx, { nome = '', qtd = 1, cat = 'outros', obs = '' } = {}, { titulo, lista, linhaId, comQtd } = {}) {
  const { B, M } = ctx;
  const ler = el => Object.assign({ nome: el.querySelector('.av-nome').value.replace(/\s+/g, ' ').trim(), qtd: comQtd ? B.lerNum(el.querySelector('.av-qtd').value) : null, obs: el.querySelector('.av-obs').value.trim() }, lerCategoria(el));
  return B.modal({
    titulo,
    corpo: `<label class="campo"><span>Nome do item</span><input type="text" class="av-nome" value="${B.esc(nome)}" placeholder="Ex.: Cabo HDMI 20 m, Extensão 10 m" autofocus></label>
      ${comQtd ? `<label class="campo" style="margin-top:8px"><span>Quantidade</span><input type="text" inputmode="decimal" class="av-qtd" value="${B.esc(String(qtd).replace('.', ','))}"></label>` : ''}
      <div style="margin-top:8px">${campoCategoria(ctx, lista, cat || 'outros', { rotulo: 'Categoria' })}</div>
      <label class="campo" style="margin-top:8px"><span>Observação (opcional)</span><textarea class="av-obs" rows="2">${B.esc(obs || '')}</textarea></label>
      <p class="dica f-erro" hidden></p>
      <p class="dica">Vale só para esta lista: sai na separação, na lista impressa e no PDF do projeto, mas não entra no estoque nem nas regras. Se for usar sempre, cadastre no <b>Catálogo</b>.</p>`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Salvar', cls: 'pri',
      validar: el => {
        const v = ler(el);
        return erroNoModal(el, !v.nome ? 'Escreva o nome do item.'
          : comQtd && !(v.qtd > 0) ? 'Ponha a quantidade.'
          : v.nova && !v.nova.nome ? 'Escreva o nome da categoria nova.'
          : ctx.linhasDa(lista.id).some(x => x.id !== linhaId && !x.recusado && x.item === M.idAvulso(v.nome)) ? 'Esse item já está na lista — mude a quantidade nele.'
          : ctx.est.catalogo.some(c => c.ativo !== false && norm(c.nome) === norm(v.nome)) ? 'Esse item já existe no catálogo — escolha ele na lista de itens.' : '');
      },
      valor: ler
    }],
    aoAbrir: el => { ligarCampoCategoria(el); el.querySelector('.av-nome').addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('.modal-pe .pri').click(); }); }
  });
}
// uma linha posta à mão (extra: cat, obs)
const novaLinhaManual = (ctx, lista, item, qtd, extra) => Object.assign({
  id: ctx.novoId(), lista: lista.id, item, qtd, sug: null, origem: 'manual', travado: false, recusado: false, origens: [], obs: '',
  sep_qtd: null, sep_marca: null, sep_por: null, sep_em: null, ret_ok: null, ret_avaria: null, ret_por: null, ret_em: null
}, extra || {});
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

async function adicionarManual(ctx, lista, item, qtd, perguntarRegra) {
  const { B, M } = ctx;
  const existe = ctx.linhasDa(lista.id).find(x => x.item === item);
  if (existe) await ctx.D.salvar('linhas', Object.assign({}, existe, { recusado: false, qtd, travado: existe.origem === 'regra' ? qtd !== existe.sug : existe.travado }), { silencioso: true });
  else await ctx.D.salvar('linhas', novaLinhaManual(ctx, lista, item, qtd), { silencioso: true });
  ctx.atualizar();
  // lista sem painel (complemento) não ensina regra: o que vai nela não vale para as outras listas
  if (!perguntarRegra || existe || !ctx.pode('regras') || !(lista.telas || []).length) return;
  // aprender: item que nenhuma regra sugeriu pode virar regra
  const cat = ctx.est.catalogo;
  let gab = 0;
  for (const t of lista.telas || []) { const g = M.geometriaDaTela(t, cat); if (g) gab += g.gabinetes; }
  B.toast(`${ctx.nomeItem(item)} entrou à mão.`, {
    acao: 'Virar regra', tempo: 7000, onAcao: async () => {
      const porGab = gab && qtd > 3;
      const fator = porGab ? +(qtd / gab).toFixed(3) : qtd;
      const regra = {
        id: ctx.novoId(), ativa: true, escopo: porGab ? 'tela' : 'lista', paineis: [], montagens: [], cond: null, item,
        base: porGab ? 'gabinetes' : 'lista', fator, reserva: 0, adicional: 0, arred: 'cima', multiplo: 0, minimo: 0, maximo: 0,
        obs: `Criada a partir da lista ${B.nomeLista(lista)}: ${qtd} para ${porGab ? gab + ' gabinetes' : 'a lista'}.`
      };
      await ctx.D.salvar('regras', regra, { silencioso: true });
      await ctx.D.registrar('regra_criada', `criou regra para ${ctx.nomeItem(item)} a partir da lista ${B.nomeLista(lista)}`, regra.id);
      await recalcularLista(ctx, lista);
      ctx.atualizar();
      B.toast(porGab ? `Regra criada: ${B.num(fator)} por gabinete. Ajuste em Regras.` : `Regra criada: ${qtd} por lista. Ajuste em Regras.`);
    }
  });
}

/* "Manter a lista como está": o projeto da sala muda (limite por cabo, desenho…) sem mexer na lista. Voltando a
 * acompanhar, a lista recalcula pelo projeto de agora (as quantidades fixadas à mão continuam). */
async function manterLista(ctx, lista, manter) {
  const { B } = ctx;
  if (manter) lista.manter_lista = true; else delete lista.manter_lista;
  await ctx.D.salvar('listas', lista, { silencioso: true });
  await ctx.D.registrar('lista_mantida', `${manter ? 'manteve como está (o projeto muda sem mexer nela)' : 'voltou a acompanhar o projeto'}: lista ${B.nomeLista(lista)}`, lista.id);
  if (!manter) {
    const r = await recalcularLista(ctx, lista);
    if (r.pendente) B.toast('A separação já começou: confira as mudanças no aviso amarelo.');
    else B.toast('A lista voltou a acompanhar o projeto.');
  } else B.toast('Lista mantida: o projeto pode mudar sem mexer nela.');
  ctx.atualizar();
}

async function liberarLista(ctx, lista) {
  const { B, M } = ctx;
  const linhas = ctx.linhasDa(lista.id);
  if (!linhas.some(M.linhaAtiva)) return B.toast('A lista está vazia — adicione um painel com medida ou um item à mão.');
  const { freq } = ctx.frequencias(lista);
  // lista sem painel (complemento) não leva cases, jumpers etc. — não cobra o que "costuma ir"
  const esq = (lista.telas || []).length ? M.esquecidos(linhas, freq, { limiar: 0.6, catalogo: ctx.est.catalogo }) : [];
  const faltas = M.faltasDeEstoque(lista, linhas, ctx.estadoEstoque(), { hoje: ctx.hoje() });
  const problemas = [];
  if (!lista.ida) problemas.push('A lista está <b>sem data de ida</b> — o estoque não consegue reservar o material.');
  if (!lista.evento) problemas.push('A lista está <b>sem nome de evento</b>.');
  if (esq.length) problemas.push(`Costumam ir e não estão aqui: <b>${esq.slice(0, 6).map(e => B.esc(ctx.nomeItem(e.item))).join(', ')}</b>.`);
  if (faltas.length) problemas.push(`Falta no estoque: <b>${faltas.map(f => B.esc(ctx.nomeItem(f.item)) + ' (' + B.num(f.falta) + ')').join(', ')}</b>.`);
  if (problemas.length && !(await B.confirmar('Antes de liberar', problemas.map(p => '• ' + p).join('<br>') + '<br><br>Liberar mesmo assim?', { sim: 'Liberar' }))) return;
  lista.status = 'pronta';
  lista.pronta_em = ctx.agora(); lista.pronta_por = ctx.quem();
  await ctx.D.salvar('listas', lista, { silencioso: true });
  await ctx.D.registrar('lista_pronta', `liberou a lista ${B.nomeLista(lista)} para separação (${linhas.filter(M.linhaAtiva).length} itens)`, lista.id);
  ctx.atualizar();
}

export async function registrarConferencia(ctx, lista) {
  const { B } = ctx;
  const nome = await B.pedirTexto('Quem conferiu a separação?', {
    rotulo: 'Nome', valor: ctx.quem(), obrigatorio: true,
    dica: lista.sep && lista.sep.por === ctx.quem() ? '<span class="amarelo">Você mesmo separou esta lista. O ideal é outra pessoa conferir.</span>' : 'Conferência = outra pessoa olhar o que foi separado antes de carregar.'
  });
  if (!nome) return;
  lista.conf = { por: nome, em: ctx.agora(), registrado_por: ctx.quem() };
  await ctx.D.salvar('listas', lista, { silencioso: true });
  await ctx.D.registrar('lista_conferida', `registrou conferência da lista ${B.nomeLista(lista)} por ${nome}`, lista.id);
  ctx.atualizar();
}

/* As ações de uma lista. fora: chamado do cartão (Listas, Início, evento) — abre também a lista e o projeto,
 * e depois de excluir fica onde está. */
export async function menuLista(ctx, lista, { fora } = {}) {
  const { B, M } = ctx;
  const ops = [['imprimir', 'Imprimir / salvar PDF'], ['projeto', 'Exportar projeto (PDF)']];
  if (fora) ops.unshift(['abrir', 'Abrir a lista'], ['abrir-projeto', 'Abrir o projeto da sala']);
  if (ctx.pode('listas')) ops.push(['fixar', lista.fixada ? 'Desafixar do topo' : 'Fixar no topo']);
  if (ctx.pode('listas') && editavel(lista)) ops.push(['manter', lista.manter_lista ? 'Voltar a acompanhar o projeto' : 'Manter a lista como está (o projeto muda sem mexer nela)']);
  const podeMexerTelas = ctx.pode('listas') && ['rascunho', 'pronta'].includes(lista.status) && !ctx.linhasDa(lista.id).some(M.temSeparacao);
  if (lista.grupo) {
    ops.unshift(['evento', 'Abrir o evento (todas as salas)']);
    if (ctx.pode('listas')) ops.push(['nova-sala', 'Nova sala neste evento']);
    if (podeMexerTelas && (lista.telas || []).length) ops.push(['mover', 'Mover painéis para outra sala']);
    if (ctx.pode('listas')) ops.push(['sair-evento', 'Tirar esta sala do evento']);
  } else if (podeMexerTelas && (lista.telas || []).length) ops.push(['mover', 'Dividir em salas (uma lista por sala)']);
  if (ctx.pode('listas')) ops.push(['duplicar', 'Duplicar esta lista']);
  if (ctx.pode('listas') && !['retornada', 'cancelada'].includes(lista.status)) ops.push(['cancelar', 'Cancelar lista']);
  if (ctx.admin() || (lista.criada_por === ctx.quem() && ctx.pode('listas'))) ops.push(['excluir', 'Excluir lista']);
  const v = await B.modal({
    titulo: B.nomeLista(lista),
    corpo: `<div class="lista-escolha">${ops.map(([k, t]) => `<button class="escolha" data-v="${k}"><b class="${k === 'excluir' || k === 'cancelar' ? 'vermelho' : ''}">${t}</b></button>`).join('')}</div>`,
    botoes: [{ txt: 'Fechar', valor: null }],
    aoAbrir: (el, fechar) => el.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => fechar(b.dataset.v); })
  });
  if (v === 'abrir') ctx.ir('lista/' + lista.id);
  if (v === 'fixar') {
    // vale para a equipe toda (fica na lista)
    lista.fixada = !lista.fixada;
    lista.fixada_por = lista.fixada ? ctx.quem() : null;
    await ctx.D.salvar('listas', lista, { silencioso: true });
    await ctx.D.registrar('lista_fixada', `${lista.fixada ? 'fixou no topo' : 'desafixou'} a lista ${B.nomeLista(lista)}`, lista.id);
    B.toast(lista.fixada ? 'Fixada no topo.' : 'Desafixada.');
    ctx.atualizar();
  }
  if (v === 'manter') await manterLista(ctx, lista, !lista.manter_lista);
  if (v === 'abrir-projeto') ctx.ir('projeto/' + lista.id);
  if (v === 'imprimir') imprimirLista(ctx, lista);
  if (v === 'projeto') exportar(ctx, lista);
  if (v === 'evento') ctx.ir('evento/' + lista.grupo);
  if (v === 'nova-sala') novaSala(ctx, lista.grupo);
  if (v === 'mover') moverTelas(ctx, lista);
  if (v === 'sair-evento' && await B.confirmar('Tirar esta sala do evento?', `"${B.esc(lista.sala || 'Esta sala')}" vira uma lista solta (continua com os painéis e os itens).`, { sim: 'Tirar do evento' })) {
    const grupo = lista.grupo;
    lista.grupo = null;
    await ctx.D.salvar('listas', lista);
    await ctx.D.registrar('lista_sala', `tirou a sala ${lista.sala || ''} do evento ${lista.evento || ''}`, lista.id);
    ctx.atualizar();
    if (!ctx.M.salasDoEvento(ctx.est.listas, grupo).length) B.toast('O evento ficou sem salas.');
  }
  if (v === 'duplicar') {
    const r = M.duplicarLista(lista, ctx.linhasDa(lista.id), { novoId: ctx.novoId, hoje: ctx.agora(), por: ctx.quem() });
    await ctx.D.salvar('listas', r.lista); await ctx.D.salvar('linhas', r.linhas);
    await ctx.D.registrar('lista_duplicada', `duplicou a lista ${B.nomeLista(lista)}`, r.lista.id);
    ctx.ir('lista/' + r.lista.id);
  }
  if (v === 'cancelar' && await B.confirmar('Cancelar a lista?', 'Ela para de reservar estoque. Dá para reabrir depois.', { sim: 'Cancelar lista', perigo: true })) {
    lista.status = 'cancelada';
    await ctx.D.salvar('listas', lista);
    await ctx.D.registrar('lista_cancelada', `cancelou a lista ${B.nomeLista(lista)}`, lista.id);
    ctx.atualizar();
  }
  if (v === 'excluir' && await B.confirmar('Excluir a lista?', 'Some a lista, os itens e o histórico de separação dela. <b>Perdas e manutenções que ela gerou continuam registradas.</b>', { sim: 'Excluir', perigo: true })) {
    await ctx.D.excluir('linhas', ctx.linhasDa(lista.id).map(l => l.id), { silencioso: true });
    await ctx.D.excluir('listas', lista.id);
    await ctx.D.registrar('lista_excluida', `excluiu a lista ${B.nomeLista(lista)} (OS ${lista.os || '—'})`, null);
    B.toast('Lista excluída.');
    if (fora) ctx.atualizar(); else ctx.ir('listas');
  }
}

/* Mover telas para outra sala do evento — ou, numa lista solta, dividir em salas (vira um evento).
 * Cada sala é uma lista própria: separa, confere, carrega e volta à parte. Só antes de começar a separar. */
async function moverTelas(ctx, lista) {
  const { B, M } = ctx;
  const solta = !lista.grupo;
  const destinos = solta ? [] : M.salasDoEvento(ctx.est.listas, lista.grupo)
    .filter(l => l.id !== lista.id && ['rascunho', 'pronta'].includes(l.status) && !ctx.linhasDa(l.id).some(M.temSeparacao));
  const res = await B.modal({
    titulo: solta ? 'Dividir em salas' : 'Mover painéis para outra sala',
    corpo: `<p class="dica" style="margin-top:0">${solta
      ? 'A lista vira um <b>evento</b> com uma lista por sala: cada sala é separada, conferida e carregada à parte (bom para hotel grande ou mais de um hotel).'
      : 'Os painéis marcados vão para a outra sala; os itens das duas salas são refeitos pelas regras.'}</p>
      ${solta ? `<label class="campo"><span>Nome desta sala (fica com os painéis não marcados)</span><input class="f-esta" value="${B.esc(lista.sala || '')}" placeholder="Ex.: Plenária"></label>` : ''}
      <div class="h2" style="margin:12px 0 6px;font-size:13px">Painéis que mudam de sala</div>
      ${(lista.telas || []).map(t => `<label class="linha-flex" style="margin:6px 0"><input type="checkbox" class="f-t" value="${B.esc(t.id)}" style="width:20px;height:20px"> <span class="cresce">${B.esc(t.nome || 'Painel sem nome')}</span>
        <span class="peq mut2">${t.largura_m ? B.num(t.largura_m) + ' × ' + B.num(t.altura_m) + ' m' : ''}</span></label>`).join('')}
      <label class="campo" style="margin-top:12px"><span>Para qual sala</span><select class="f-dest">
        ${destinos.map(l => `<option value="${B.esc(l.id)}">${B.esc(l.sala || 'Sem nome')}</option>`).join('')}
        <option value="__nova" ${destinos.length ? '' : 'selected'}>Nova sala…</option></select></label>
      <label class="campo f-nova-box" ${destinos.length ? 'hidden' : ''}><span>Nome da nova sala</span><input class="f-nova" placeholder="Ex.: Foyer, Hotel B"></label>`,
    aoAbrir: el => { const s = el.querySelector('.f-dest'); s.onchange = () => { el.querySelector('.f-nova-box').hidden = s.value !== '__nova'; }; },
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: solta ? 'Dividir' : 'Mover', cls: 'pri',
      validar: el => {
        const ids = [...el.querySelectorAll('.f-t:checked')].map(i => i.value);
        if (!ids.length) { B.toast('Marque os painéis que mudam de sala.'); return false; }
        if (solta && ids.length === (lista.telas || []).length) { B.toast('Deixe ao menos um painel nesta sala.'); return false; }
        if (solta && !el.querySelector('.f-esta').value.trim()) { el.querySelector('.f-esta').classList.add('erro'); B.toast('Dê um nome a esta sala.'); return false; }
        if (el.querySelector('.f-dest').value === '__nova' && !el.querySelector('.f-nova').value.trim()) { el.querySelector('.f-nova').classList.add('erro'); B.toast('Dê um nome à nova sala.'); return false; }
        return true;
      },
      valor: el => ({
        ids: [...el.querySelectorAll('.f-t:checked')].map(i => i.value),
        esta: solta ? el.querySelector('.f-esta').value.trim() : null,
        dest: el.querySelector('.f-dest').value, nova: el.querySelector('.f-nova').value.trim()
      })
    }]
  });
  if (!res) return;
  if (solta) Object.assign(lista, { grupo: ctx.novoId(), sala: res.esta, ordem_sala: 0 });
  const irmas = M.salasDoEvento(ctx.est.listas, lista.grupo);
  let destino = res.dest === '__nova' ? null : ctx.lista(res.dest);
  if (!destino) {
    destino = {
      id: ctx.novoId(), grupo: lista.grupo, sala: res.nova, ordem_sala: Math.max(0, ...irmas.map(l => l.ordem_sala ?? 0)) + 1,
      os: lista.os || '', evento: lista.evento || '', cliente: lista.cliente || '', agencia: lista.agencia || '', local: lista.local || '', ida: lista.ida || null, volta: lista.volta || null,
      responsavel_projeto: lista.responsavel_projeto || '', obs: '', status: 'rascunho', telas: [],
      criada_em: ctx.agora(), criada_por: ctx.quem(), sep: null, conf: null, ret: null
    };
  }
  const r = M.moverTelas(lista, destino, res.ids);
  Object.assign(lista, r.origem);
  await ctx.D.salvar('listas', lista, { silencioso: true });
  await ctx.D.salvar('listas', r.destino, { silencioso: true });
  await recalcularLista(ctx, lista, { forcar: true });
  await recalcularLista(ctx, ctx.lista(r.destino.id) || r.destino, { forcar: true });
  await ctx.D.registrar('lista_sala', `${solta ? 'dividiu a lista em salas' : 'moveu painéis de sala'}: ${res.ids.length} pain${res.ids.length === 1 ? 'el' : 'éis'} de ${lista.sala || ''} para ${r.destino.sala || ''} (${lista.evento || ''})`, lista.id);
  B.toast(`${res.ids.length} pain${res.ids.length === 1 ? 'el foi' : 'éis foram'} para ${r.destino.sala}.`);
  ctx.ir('evento/' + lista.grupo);
}
