/* Tela: Listas (início do fluxo) — três portas que dão no mesmo lugar: começar pelo PROJETO (desenha a sala e a
 * lista sai sozinha), pela LISTA (o projeto da sala já existe) ou IMPORTAR a OS (cria as duas de uma vez).
 * Mais duplicar uma anterior. */
import { lerXlsx, abasDoPdf, interpretarOS, processamentoDaOS } from '../os.js';
import { textoDoPdf } from '../pdf.js';
import { recalcularLista, menuLista } from './lista.js';
import { menuEvento } from './evento.js';

let filtro = 'abertas';
let busca = '';

/* As telas de uma lista num resumo curto: "V10 6 × 3,5 m · NT 4 × 3 m" */
function resumoTelas(ctx, l) {
  const { B, M } = ctx, cat = ctx.catIdx();
  const partes = (l.telas || []).map(t => {
    const c = cat.get(t.painel), g = M.geometriaDaTela(t, cat);
    const modelo = c ? c.nome.replace('Case de Led ', '').replace(/^P[\d.,]+mm\s*/i, '').replace(/^Absen\s*/i, '') : 'sem painel';
    const med = g && g.largura_m ? `${B.num(g.largura_m)} × ${B.num(g.altura_m)} m` : g && g.gabinetes ? `${g.gabinetes} gab` : 'sem medida';
    return `${modelo} ${med}`;
  });
  return partes.length > 3 ? partes.slice(0, 3).join(' · ') + ` · +${partes.length - 3}` : partes.join(' · ');
}

export function cartaoLista(ctx, l, { soSala } = {}) {
  const { B, M } = ctx;
  const linhas = ctx.linhasDa(l.id);
  const prog = M.progressoSeparacao(linhas);
  const hoje = ctx.hoje();
  const cat = ctx.catIdx();
  let gab = 0;
  for (const t of l.telas || []) { const g = M.geometriaDaTela(t, cat); if (g) gab += g.gabinetes; }
  // sem evento ainda: o nome vem da sala ou das telas, em vez de "Lista sem nome"
  const telasTxt = resumoTelas(ctx, l);
  const titulo = soSala ? (l.sala || B.nomeLista(l)) : l.evento ? B.nomeLista(l) : (l.sala || (telasTxt && !/sem (medida|painel)/.test(telasTxt.split(' · ')[0]) ? 'Sem nome · ' + telasTxt.split(' · ')[0] : 'Lista sem nome'));
  const extra = [B.clienteAgencia(l), l.local].filter(Boolean).map(B.esc).join(' · ');
  const dias = l.ida ? M.D.dif(hoje, l.ida) : null;
  const quando = l.ida ? `${B.dataSemana(l.ida)}${l.volta && l.volta !== l.ida ? ' → ' + B.dataSemana(l.volta) : ''}` : 'sem data';
  let rodape;
  if (l.status === 'retornada') {
    const r = M.resumoRetorno(linhas);
    rodape = r.falta || r.avaria ? `<span class="vermelho">${r.falta ? B.num(r.falta) + ' faltaram' : ''}${r.falta && r.avaria ? ' · ' : ''}${r.avaria ? B.num(r.avaria) + ' com avaria' : ''}</span>` : '<span class="verde">Tudo voltou</span>';
  } else if (['separando', 'separada', 'pronta', 'em_evento'].includes(l.status) && prog.total) {
    rodape = `${B.barra(prog.pct, prog.pct === 100 ? 'verde' : '')}<span class="num">${prog.resolvidos}/${prog.total} · ${prog.pct}%</span>`;
  } else rodape = `<span>${linhas.filter(M.linhaAtiva).length} itens</span>`;
  return `<div class="lcard" data-lista="${B.esc(l.id)}" role="button" tabindex="0">
    <div class="l1">${l.fixada ? `<span class="lcard-fixa" title="Fixada no topo">${B.ico('fixar')}</span>` : ''}<b title="${B.esc(titulo)}">${B.esc(titulo)}</b>${B.pillStatus(l.status)}<button class="icon-btn sm lcard-mais" data-mais="${B.esc(l.id)}" title="Mais ações" aria-label="Mais ações">${B.ico('mais')}</button></div>
    <div class="l2"><span>${l.os ? 'OS ' + B.esc(l.os) : 'sem OS'}</span><span>${quando}${dias != null && dias >= 0 && dias <= 7 && !['retornada', 'em_evento', 'cancelada'].includes(l.status) ? ' · <b class="' + (dias <= 1 ? 'vermelho' : 'amarelo') + '">' + B.emDias(dias) + '</b>' : ''}</span>
      <span>${(l.telas || []).length} pain${(l.telas || []).length === 1 ? 'el' : 'éis'}${gab ? ' · ' + gab + ' gab' : ''}</span></div>
    ${telasTxt || extra ? `<div class="l4">${telasTxt ? `<span>${B.esc(telasTxt)}</span>` : ''}${extra ? `<span class="mut2">${extra}</span>` : ''}</div>` : ''}
    <div class="l3">${rodape}<span class="lcard-acoes">${(l.telas || []).length ? `<button class="btn sm lcard-proj" data-proj="${B.esc(l.id)}">${B.ico('painel')} Projeto</button>` : ''}</span></div>
  </div>`;
}

export function ligarCartoes(el, ctx) {
  el.querySelectorAll('[data-lista]').forEach(b => {
    b.onclick = e => { if (e.target.closest('button')) return; ctx.ir('lista/' + b.dataset.lista); };
    b.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === b) { e.preventDefault(); ctx.ir('lista/' + b.dataset.lista); } };
  });
  // ⋯: as ações da lista sem precisar entrar nela (excluir, duplicar, imprimir…)
  el.querySelectorAll('[data-mais]').forEach(b => { b.onclick = e => { e.stopPropagation(); const l = ctx.lista(b.dataset.mais); if (l) menuLista(ctx, l, { fora: true }); }; });
  el.querySelectorAll('[data-proj]').forEach(b => { b.onclick = e => { e.stopPropagation(); ctx.ir('projeto/' + b.dataset.proj); }; });
  // o cabeçalho do evento abre o evento; o ⋯ dele, as ações do evento inteiro (imprimir, PDF, excluir de uma vez)
  el.querySelectorAll('[data-evento]').forEach(b => {
    b.onclick = e => { if (e.target.closest('button')) return; ctx.ir('evento/' + b.dataset.evento); };
    b.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === b) { e.preventDefault(); ctx.ir('evento/' + b.dataset.evento); } };
  });
  el.querySelectorAll('[data-mais-evento]').forEach(b => { b.onclick = e => { e.stopPropagation(); menuEvento(ctx, b.dataset.maisEvento, { fora: true }); }; });
}

/* Evento com várias salas na lista de Listas: um cabeçalho (abre o evento) e as salas embaixo */
export function cartaoEvento(ctx, salas) {
  const { B, M } = ctx;
  const l0 = salas[0];
  const vivas = salas.filter(l => l.status !== 'cancelada');
  const idas = vivas.map(l => l.ida).filter(Boolean).sort(), voltas = vivas.map(l => l.volta).filter(Boolean).sort();
  const quando = idas.length ? `${B.dataSemana(idas[0])}${voltas.length ? ' → ' + B.dataSemana(voltas[voltas.length - 1]) : ''}` : 'sem data';
  return `<div class="ecard">
    <div class="ecab" data-evento="${B.esc(l0.grupo)}" role="button" tabindex="0"><div class="l1"><b>${B.esc(l0.evento || 'Evento sem nome')}</b>${B.pillStatus(M.statusEvento(salas))}<button class="icon-btn sm lcard-mais" data-mais-evento="${B.esc(l0.grupo)}" title="Mais ações do evento" aria-label="Mais ações do evento">${B.ico('mais')}</button></div>
      <div class="l2"><span>${l0.os ? 'OS ' + B.esc(l0.os) : 'sem OS'}</span><span>${quando}</span><span>${salas.length} sala${salas.length === 1 ? '' : 's'}</span></div></div>
    <div class="lcards">${salas.map(l => cartaoLista(ctx, l, { soSala: true })).join('')}</div>
  </div>`;
}

export function render(ctx) {
  const { B } = ctx;
  const todas = ctx.est.listas.slice();
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = norm(busca);
  const grupos = {
    abertas: l => ['rascunho', 'pronta', 'separando', 'separada'].includes(l.status),
    evento: l => l.status === 'em_evento',
    retornadas: l => l.status === 'retornada',
    todas: () => true
  };
  const conta = k => todas.filter(grupos[k]).length;
  let ls = todas.filter(grupos[filtro]).filter(l => !q || norm([l.evento, l.sala, l.os, l.cliente, l.agencia, l.local].join(' ')).includes(q));
  ls.sort((a, b) => (filtro === 'retornadas' ? String(b.ida || '').localeCompare(String(a.ida || '')) : String(a.ida || '9999').localeCompare(String(b.ida || '9999'))));
  // fixadas no topo (um evento sobe se alguma sala dele estiver fixada)
  const fixa = l => !!(l.fixada || (l.grupo && todas.some(x => x.grupo === l.grupo && x.fixada)));
  ls = ls.filter(fixa).concat(ls.filter(l => !fixa(l)));
  // salas do mesmo evento aparecem juntas, debaixo do evento (todas as salas, mesmo as de outro filtro)
  const vistos = new Set();
  const blocos = [];
  for (const l of ls) {
    if (!l.grupo) { blocos.push(cartaoLista(ctx, l)); continue; }
    if (vistos.has(l.grupo)) continue;
    vistos.add(l.grupo);
    blocos.push(cartaoEvento(ctx, ctx.M.salasDoEvento(todas, l.grupo)));
  }
  return `
  <div class="cab"><div><h1>Listas</h1><div class="sub">Uma lista por evento — ou uma por sala, quando o evento tem salas ou hotéis separados. Monta, separa no galpão e confere a volta.</div></div></div>
  ${ctx.pode('listas') ? `<div class="grade g5 m1" style="margin-bottom:6px">
    <button class="btn pri grande novo-projeto">${B.ico('painel')} Novo projeto</button>
    <button class="btn grande nova">${B.ico('add')} Nova lista</button>
    <button class="btn grande nova-compl" title="Só rack de energia, cabos, um complemento… — começa vazia, sem painel">${B.ico('add')} Lista sem painel</button>
    <button class="btn grande importar">${B.ico('upload')} Importar OS (.xlsx ou .pdf)</button>
    <button class="btn grande duplicar">${B.ico('copy')} Duplicar uma anterior</button>
  </div>
  <p class="dica" style="margin:0 0 14px">Projeto e lista andam juntos: comece pelo desenho da sala e a lista sai pronta — ou pela lista, e o projeto já está lá. Importando a OS, sai tudo de uma vez. Só um complemento (rack de energia, cabos…)? Use a <b>lista sem painel</b>.</p>` : ''}
  <input type="file" accept=".xlsx,.pdf,application/pdf" class="arq-os" hidden>
  <div class="abas" style="margin-bottom:10px">
    ${[['abertas', 'Abertas'], ['evento', 'No evento'], ['retornadas', 'Retornadas'], ['todas', 'Todas']].map(([k, t]) => `<button data-f="${k}" class="${filtro === k ? 'on' : ''}">${t} (${conta(k)})</button>`).join('')}
  </div>
  <div class="busca-linha"><input type="search" class="buscar" placeholder="Buscar por evento, OS, cliente, agência…" value="${B.esc(busca)}"></div>
  ${ls.length ? `<div class="lcards">${blocos.join('')}</div>`
    : `<div class="card vazio">${B.ico('listas')}<div>${q ? 'Nada encontrado.' : 'Nenhuma lista aqui.'}</div></div>`}`;
}

export function ligar(el, ctx) {
  ligarCartoes(el, ctx);
  el.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => { filtro = b.dataset.f; ctx.atualizar(); }; });
  const bus = el.querySelector('.buscar');
  bus.addEventListener('input', () => {
    busca = bus.value;
    clearTimeout(bus._t);
    bus._t = setTimeout(() => { ctx.atualizar(); const b2 = document.querySelector('.buscar'); if (b2) { b2.focus(); b2.setSelectionRange(b2.value.length, b2.value.length); } }, 250);
  });
  if (!ctx.pode('listas')) return;
  el.querySelector('.nova').onclick = () => novaLista(ctx);
  el.querySelector('.nova-compl').onclick = () => novaLista(ctx, { telas: [] });
  el.querySelector('.novo-projeto').onclick = () => novaLista(ctx, null, { abrir: 'projeto' });
  el.querySelector('.duplicar').onclick = () => duplicarAnterior(ctx);
  const arq = el.querySelector('.arq-os');
  el.querySelector('.importar').onclick = () => arq.click();
  arq.onchange = () => { if (arq.files[0]) importarOS(ctx, arq.files[0]); arq.value = ''; };
}

export function novaTela(ctx, extra) {
  const led = ctx.est.catalogo.filter(c => c.cat === 'led' && c.ativo !== false);
  const padrao = led.find(c => c.id === 'led-v10') || led[0];
  return Object.assign({ id: ctx.novoId(), nome: '', painel: padrao ? padrao.id : null, modo: 'medida', largura_m: null, altura_m: null, colunas: null, linhas: null, m2: null, gabinetes: null, montagem: 'chao' }, extra || {});
}

export async function novaLista(ctx, dados, { abrir } = {}) {
  const lista = Object.assign({
    id: ctx.novoId(), os: '', evento: '', cliente: '', agencia: '', local: '', ida: null, volta: null, obs: '',
    status: 'rascunho', telas: [novaTela(ctx)], criada_em: ctx.agora(), criada_por: ctx.quem(), sep: null, conf: null, ret: null
  }, dados || {});
  await ctx.D.salvar('listas', lista);
  await ctx.D.registrar('lista_criada', lista.evento ? `criou a lista ${ctx.B.nomeLista(lista)}` : 'criou uma lista nova', lista.id);
  if (lista.telas.some(t => t.largura_m || t.gabinetes || t.colunas || t.m2)) await recalcularLista(ctx, lista, { forcar: true });
  ctx.ir((abrir === 'projeto' ? 'projeto/' : 'lista/') + lista.id);
}

async function duplicarAnterior(ctx) {
  const { B, M } = ctx;
  const ls = ctx.est.listas.filter(l => l.status !== 'cancelada').sort((a, b) => String(b.ida || b.criada_em || '').localeCompare(String(a.ida || a.criada_em || ''))).slice(0, 40);
  if (!ls.length) return B.toast('Ainda não há lista para duplicar.');
  const id = await B.modal({
    titulo: 'Duplicar qual lista?',
    corpo: `<p class="dica">Copia os painéis e os itens (com as suas edições). Separação e retorno começam zerados.</p>
      <div class="lista-escolha">${ls.map(l => `<button class="escolha" data-id="${B.esc(l.id)}"><b>${B.esc(B.nomeLista(l))}</b><small>${l.os ? 'OS ' + B.esc(l.os) + ' · ' : ''}${l.ida ? B.dataBR(l.ida, true) : 'sem data'} · ${(l.telas || []).length} tela(s)</small></button>`).join('')}</div>`,
    botoes: [{ txt: 'Cancelar', valor: null }],
    aoAbrir: (el, fechar) => el.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => fechar(b.dataset.id); })
  });
  if (!id) return;
  const orig = ctx.lista(id);
  const r = M.duplicarLista(orig, ctx.linhasDa(id), { novoId: ctx.novoId, hoje: ctx.agora(), por: ctx.quem() });
  await ctx.D.salvar('listas', r.lista);
  await ctx.D.salvar('linhas', r.linhas);
  await ctx.D.registrar('lista_duplicada', `duplicou a lista ${B.nomeLista(orig)}`, r.lista.id);
  B.toast('Lista duplicada. Ajuste o nome, a OS e as datas.');
  ctx.ir('lista/' + r.lista.id);
}

async function importarOS(ctx, arquivo, { abasEscolhidas, abasLidas } = {}) {
  const { B } = ctx;
  let info, abas;
  try {
    const buf = abasLidas ? null : await arquivo.arrayBuffer();
    const ehPdf = !abasLidas && (/\.pdf$/i.test(arquivo.name) || new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(5, buf.byteLength))) === '%PDF-');
    abas = abasLidas || (ehPdf ? abasDoPdf(await textoDoPdf(buf)) : await lerXlsx(buf));
    info = interpretarOS(abas, ctx.est.catalogo, { nome: arquivo.name, hoje: ctx.agora().slice(0, 10), abas: abasEscolhidas });
    if (ehPdf && !info.os && !info.evento && !info.telas.length)
      throw new Error('Não achei texto de OS neste PDF. Se ele é escaneado (foto), não dá para ler — use o PDF ou o .xlsx gerado pelo sistema.');
  } catch (e) {
    return B.modal({ titulo: 'Não consegui ler a OS', corpo: `<p class="modal-txt">${B.esc(e.message)}</p><p class="dica">Use a OS gerada pelo sistema da empresa: o .xlsx (aba "Proposta") ou o PDF da proposta.</p>` });
  }
  const led = ctx.est.catalogo.filter(c => c.cat === 'led' && c.ativo !== false);
  // Sem painel identificado: a primeira opção é "escolher" — nunca cair calado no primeiro case do catálogo
  const opc = sel => (sel ? '' : '<option value="" selected>— escolher o painel —</option>')
    + led.map(c => `<option value="${B.esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${B.esc(c.nome.replace('Case de Led ', ''))}</option>`).join('');
  const avisoTela = t => (!t.painel
    ? `<div class="aviso-tela">${t.pitch_os ? `A OS pede <b>${B.esc(t.pitch_os)}</b> e a casa não tem esse painel (sublocado?).` : 'Não deu para saber o painel pela OS.'} Ficou de fora — se for nosso, marque e escolha o painel.</div>`
    : t.suposto ? '<div class="aviso-tela">A OS não diz o pitch: supus P2.9 V10. Confira.</div>' : '')
    // quantidade da OS que não bate com a medida: entrou 1 tela (a quantidade é a metragem)
    + (t.qtd_duvida ? `<div class="aviso-tela">A OS diz <b>${B.num(t.qtd_duvida.qtd)}</b> e a medida dá <b>${B.num(t.qtd_duvida.area)} m²</b> — não bate. Entrou 1 painel (a quantidade parece ser a metragem). Confira a medida; se forem ${B.num(t.qtd_duvida.qtd)} painéis iguais, acrescente na lista.</div>` : '')
    // uma linha da OS que virou várias telas iguais: mostra de onde veio e deixa voltar para 1
    + (t.copia && t.copia.i === 1 && t.copia.por !== 'escrito' ? `<div class="aviso-tela">${t.copia.por === 'm2'
      ? `A OS diz <b>${B.num(t.qtd_os)} m²</b> e cada painel tem ${B.num(t.largura_m * t.altura_m)} m²`
      : `A OS diz <b>${B.num(t.qtd_os)} ×</b> esta linha`}: entraram <b>${t.copia.n} painéis iguais</b>.
      <button type="button" class="btn sm so-um" data-linha="${t.linha_os}" style="margin-left:6px">Ficar com 1</button></div>` : '');
  // Montagem na importação: no chão, a mão francesa sai do chão; sobre o palco, ela sai do chão (atrás do
  // palco, e a altura do palco entra na conta) ou apoia no palco — muda a altura da mão francesa e os pesos
  const MONT_OS = [['chao', 'No chão (mão francesa no chão)'], ['palco-chao', 'Sobre o palco · mão francesa no chão'], ['palco-palco', 'Sobre o palco · mão francesa no palco']]
    .concat(Object.entries(B.MONTAGEM).filter(([k]) => k !== 'chao'));
  const montIni = t => (t.montagem === 'chao' && t.palco ? 'palco-chao' : t.montagem || 'chao');
  const dicaPalco = v => v === 'palco-palco'
    ? 'A mão francesa apoia no palco: conta só a altura do painel. O palco precisa de 0,80 m de fundo atrás do painel (senão ela vai no chão).'
    : 'A mão francesa sai do chão, atrás do palco: a altura do palco soma com a do painel (ela fica mais alta e leva mais pesos).';
  const dup = ctx.est.listas.find(l => info.os && l.os === info.os && l.status !== 'cancelada');
  const salasOS = [...new Set(info.telas.map(t => t.sala || ''))];
  const variasSalas = salasOS.length > 1;
  const res = await B.modal({
    titulo: 'Importar OS ' + (info.os || ''),
    largo: true,
    corpo: `${dup ? `<div class="card aviso" style="margin:0 0 10px"><b>Já existe uma lista com a OS ${B.esc(info.os)}</b> (${B.esc(dup.evento || '')}). Importar de novo cria outra lista.</div>` : ''}
      <div class="grade g2 m1">
        <label class="campo"><span>OS</span><input class="f-os" value="${B.esc(info.os)}"></label>
        <label class="campo"><span>Evento</span><input class="f-evento" value="${B.esc(info.evento)}"></label>
        <label class="campo"><span>Cliente</span><input class="f-cliente" value="${B.esc(info.cliente)}"></label>
        <label class="campo"><span>Agência</span><input class="f-agencia" value="${B.esc(info.agencia || '')}" placeholder="Direto (sem agência)"></label>
        <label class="campo" style="grid-column:1/-1"><span>Local</span><input class="f-local" value="${B.esc([info.local, info.cidade].filter(Boolean).join(' · '))}"></label>
        <label class="campo"><span>Ida (sai do galpão)</span><input type="date" class="f-ida" value="${info.ida || ''}"></label>
        <label class="campo"><span>Volta (chega no galpão)</span><input type="date" class="f-volta" value="${info.volta || ''}"></label>
      </div>
      ${info.montagem || info.fim ? `<p class="dica" style="margin:6px 0 0">Na OS: ${info.montagem ? 'montagem ' + B.dataBR(info.montagem, true) : ''}${info.montagem && info.fim ? ' · ' : ''}${info.fim ? 'último dia ' + B.dataBR(info.fim, true) : ''}. A ida ficou 1 dia antes e a volta 1 dia depois, para reservar o material com folga. Dá para mudar.</p>` : ''}
      ${info.datas_ignoradas.length ? `<div class="card aviso" style="margin:8px 0 0">A OS também cita ${info.datas_ignoradas.map(d => B.dataBR(d, true)).join(', ')}, longe das outras datas (ano digitado errado?). Deixei de fora — confira a ida e a volta.</div>` : ''}
      ${variasSalas ? `<div class="card dica" style="margin:14px 0 0"><b>A OS tem ${salasOS.length} salas</b> <span class="peq">(${salasOS.map(x => B.esc(x || 'sem sala')).join(', ')})</span>
        <label class="linha-flex" style="margin:8px 0 4px"><input type="radio" name="modo-os" value="salas" checked style="width:18px;height:18px"> <span><b>Uma lista por sala</b> — cada sala é separada, conferida e carregada à parte (evento com sublistas)</span></label>
        <label class="linha-flex"><input type="radio" name="modo-os" value="uma" style="width:18px;height:18px"> <span>Tudo em uma lista só</span></label></div>` : ''}
      ${info.abas.length + info.abas_fora.length > 1 ? `<div class="card" style="margin:14px 0 0"><b>Abas da planilha</b>
        <div class="peq mut2" style="margin:2px 0 6px">Entram as abas marcadas. Aba de opção ("Opção 1 / Opção 2", "Cenário…") só entra a confirmada — confira.</div>
        ${info.abas.concat(info.abas_fora).map(n => `<label class="linha-flex" style="margin:4px 0"><input type="checkbox" class="f-aba" value="${B.esc(n)}" ${info.abas.includes(n) ? 'checked' : ''} style="width:18px;height:18px"> <span>${B.esc(n.trim())}</span>${info.abas_fora.includes(n) ? ' <span class="pill amarelo">ficou de fora</span>' : ''}</label>`).join('')}
        <button class="btn sm refazer-abas" style="margin-top:6px">Refazer com estas abas</button></div>` : ''}
      <h3 style="margin:16px 0 6px;font-size:14px">Painéis encontrados na OS (${info.telas.length})</h3>
      ${info.telas.length ? info.telas.map((t, i) => `${variasSalas && (i === 0 || info.telas[i - 1].sala !== t.sala) ? `<div class="sala-h"><span class="sala-tag">SALA</span>${B.esc(t.sala || 'sem sala')}</div>` : ''}<div class="tela" data-i="${i}">
        <label class="linha-flex"><input type="checkbox" class="f-usa" ${t.painel ? 'checked' : ''} style="width:20px;height:20px"> <b class="cresce">${B.esc(variasSalas ? t.nome_curto : t.nome)}</b>
          <span class="muted num">${t.largura_m ? B.num(t.largura_m) + ' × ' + B.num(t.altura_m) + ' m' : 'medida não encontrada'}</span></label>
        <div class="peq mut2" style="margin:4px 0 8px">${B.esc(t.texto)}</div>
        ${avisoTela(t)}
        <div class="grade g2 m1"><label class="campo"><span>Painel</span><select class="f-painel">${opc(t.painel)}</select></label>
        <label class="campo"><span>Montagem</span><select class="f-mont">${MONT_OS.map(([k, v]) => `<option value="${k}" ${k === montIni(t) ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <div class="f-palco grade g2 m1" style="margin-top:8px" ${montIni(t).startsWith('palco') ? '' : 'hidden'}>
          <label class="campo"><span>Altura do palco (m)</span><input class="f-palco-alt" inputmode="decimal" placeholder="Ex.: 0,60" value="${t.palco && t.palco.altura_m ? B.num(t.palco.altura_m) : ''}"></label>
          <div class="peq mut2 f-palco-dica" style="align-self:end;padding-bottom:6px">${dicaPalco(montIni(t))}</div>
        </div>
      </div>`).join('') : '<p class="muted">Nenhuma linha de painel de LED com medida. A lista é criada só com o cabeçalho.</p>'}
      ${(() => { const pr = processamentoDaOS(info.outros); return pr ? `<div class="card" style="margin:14px 0 0"><b>Processadora na OS: Novastar ${pr.processadora}</b><div class="peq mut2" style="margin-top:2px">Os painéis vão sem sending card: o sinal sai da ${pr.processadora} pela fibra até ${pr.controladora === 'cvt10' ? 'um CVT10 (como a OS diz)' : pr.controladora ? 'um CVT4K-S (como a OS diz)' : 'um CVT perto da tela: CVT10 até 8 cabos, CVT4K-S acima'} (dá para trocar no projeto da sala).</div></div>` : ''; })()}
      ${info.outros.length ? `<h3 style="margin:16px 0 6px;font-size:14px">Outros itens de vídeo da OS (conferir)</h3><div class="peq muted">${info.outros.map(o => `• ${B.num(o.qtd)} × ${B.esc(o.texto)}${o.sala ? ' <span class="mut2">(' + B.esc(o.sala) + ')</span>' : ''}`).join('<br>')}</div>` : ''}`,
    aoAbrir: (el, fechar) => {
      el.querySelectorAll('.tela[data-i]').forEach(d => {
        // escolheu o painel numa tela que estava de fora → entra na lista
        d.querySelector('.f-painel').addEventListener('change', e => { if (e.target.value) { d.querySelector('.f-usa').checked = true; e.target.classList.remove('erro'); } });
        // sobre o palco: pede a altura do palco
        const mont = d.querySelector('.f-mont'), box = d.querySelector('.f-palco'), alt = d.querySelector('.f-palco-alt');
        mont.addEventListener('change', () => {
          const pal = mont.value.startsWith('palco');
          box.hidden = !pal;
          d.querySelector('.f-palco-dica').textContent = dicaPalco(mont.value);
          if (pal && !alt.value) alt.focus();
        });
        alt.addEventListener('input', () => alt.classList.remove('erro'));
      });
      // "Ficar com 1": desmarca as outras cópias da mesma linha da OS
      el.querySelectorAll('.so-um').forEach(bt => { bt.onclick = () => {
        el.querySelectorAll('.tela[data-i]').forEach(d => {
          const t = info.telas[+d.dataset.i];
          if (t.linha_os === +bt.dataset.linha && t.copia && t.copia.i > 1) d.querySelector('.f-usa').checked = false;
        });
        bt.disabled = true; bt.textContent = 'Ficou 1';
      }; });
      const refazer = el.querySelector('.refazer-abas');
      if (refazer) refazer.onclick = () => {
        const marcadas = [...el.querySelectorAll('.f-aba:checked')].map(i => i.value);
        if (!marcadas.length) return B.toast('Marque ao menos uma aba.');
        fechar({ refazerAbas: marcadas });
      };
    },
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Criar lista e projeto', cls: 'pri',
      validar: el => {
        const marcadas = [...el.querySelectorAll('.tela[data-i]')].filter(d => d.querySelector('.f-usa').checked);
        const semPainel = marcadas.filter(d => !d.querySelector('.f-painel').value);
        semPainel.forEach(d => d.querySelector('.f-painel').classList.add('erro'));
        if (semPainel.length) { semPainel[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); B.toast('Escolha o modelo dos painéis marcados (ou desmarque).'); return false; }
        const semPalco = marcadas.filter(d => { const h = B.lerNum(d.querySelector('.f-palco-alt').value); return d.querySelector('.f-mont').value.startsWith('palco') && !(h > 0 && h < 10); });
        semPalco.forEach(d => d.querySelector('.f-palco-alt').classList.add('erro'));
        if (semPalco.length) { semPalco[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); B.toast('Informe a altura do palco (ex.: 0,60).'); return false; }
        return true;
      },
      valor: el => ({
        os: el.querySelector('.f-os').value.trim(), evento: el.querySelector('.f-evento').value.trim(),
        cliente: el.querySelector('.f-cliente').value.trim(), agencia: el.querySelector('.f-agencia').value.trim(), local: el.querySelector('.f-local').value.trim(),
        ida: el.querySelector('.f-ida').value || null, volta: el.querySelector('.f-volta').value || null,
        porSala: variasSalas && (el.querySelector('[name="modo-os"]:checked') || {}).value === 'salas',
        escolhidas: [...el.querySelectorAll('.tela[data-i]')].filter(d => d.querySelector('.f-usa').checked)
          .map(d => {
            const m = d.querySelector('.f-mont').value;
            const palco = m.startsWith('palco') ? { sobre: true, altura_m: B.lerNum(d.querySelector('.f-palco-alt').value), fundo_m: null, mf: m === 'palco-palco' ? 'palco' : 'chao' } : null;
            return { t: info.telas[+d.dataset.i], painel: d.querySelector('.f-painel').value, montagem: palco ? 'chao' : m, palco };
          })
      })
    }]
  });
  if (!res) return;
  if (res.refazerAbas) return importarOS(ctx, arquivo, { abasEscolhidas: res.refazerAbas, abasLidas: abas });
  const { porSala, escolhidas } = res;
  delete res.porSala; delete res.escolhidas;
  // cópias desmarcadas ("Ficar com 1"): a que sobrou sozinha volta ao nome sem número ("Plenária 2" → "Plenária")
  const nomeDe = (e, campo) => {
    const base = e.t[campo + '_base'];
    if (!base) return e.t[campo];
    const iguais = escolhidas.filter(x => x.t[campo + '_base'] === base && (campo === 'nome' || x.t.sala === e.t.sala));
    return iguais.length === 1 ? base : e.t[campo];
  };
  const tela = (e, nome) => novaTela(ctx, Object.assign({ nome, painel: e.painel, montagem: e.montagem, modo: e.t.modo, largura_m: e.t.largura_m, altura_m: e.t.altura_m }, e.palco ? { palco: e.palco } : {}));
  // anotações: outros itens de vídeo e o que a OS pede de painel e não entrou (P1 sublocado, desmarcado)
  const usadas = new Set(escolhidas.map(e => e.t));
  const fora = info.telas.filter(t => !usadas.has(t));
  // salaAtual: o nome da sala de origem só aparece quando o item é de outra sala
  const deOutra = (deSala, salaAtual) => (salaAtual != null && deSala && normSala(deSala) !== normSala(salaAtual) ? ' (' + deSala + ')' : '');
  const obsDe = (outros, foraDaqui, salaAtual) => [
    outros.length ? 'Da OS: ' + outros.map(o => o.qtd + ' × ' + o.texto + deOutra(o.sala, salaAtual)).join('; ') : '',
    foraDaqui.length ? 'Painéis da OS que ficaram fora da lista: ' + [...new Set(foraDaqui.map(t => (t.qtd_os ? B.num(t.qtd_os) + ' × ' : '') + t.texto + deOutra(t.sala, salaAtual)))].join('; ') : ''
  ].filter(Boolean).join('\n');

  if (!porSala) {
    res.telas = escolhidas.length ? escolhidas.map(e => tela(e, nomeDe(e, 'nome'))) : [novaTela(ctx)];
    res.obs = obsDe(info.outros, fora, null);
    comProcessadora(res, processamentoDaOS(info.outros));
    // tudo numa sala só: ela vira o título do projeto ("Plenária"), e as telas ficam com o nome curto
    const salasEsc = [...new Set(escolhidas.map(e => normSala(e.t.sala)).filter(Boolean))];
    if (salasEsc.length === 1) {
      res.sala = escolhidas.find(e => e.t.sala).t.sala;
      res.telas.forEach((t, i) => { if (escolhidas[i].t.nome_curto) t.nome = nomeDe(escolhidas[i], 'nome_curto'); });
    }
    return novaLista(ctx, res, { abrir: escolhidas.length ? 'projeto' : 'lista' });
  }
  // evento: uma lista por sala que tem tela marcada; outros itens e painéis de fora vão para a sala deles
  // (ou para a primeira sala, com o nome da sala de origem, quando a sala deles não virou lista)
  const comTela = salasOS.filter(sala => escolhidas.some(e => (e.t.sala || '') === sala));
  if (!comTela.length) return B.toast('Marque ao menos um painel.');
  const grupo = ctx.novoId();
  const mesma = (a, b) => normSala(a) === normSala(b);
  const listas = comTela.map((sala, k) => ({
    id: ctx.novoId(), grupo, sala: sala || 'Sala sem nome', ordem_sala: k,
    os: res.os, evento: res.evento, cliente: res.cliente, agencia: res.agencia, local: res.local, ida: res.ida, volta: res.volta,
    telas: escolhidas.filter(e => (e.t.sala || '') === sala).map(e => tela(e, nomeDe(e, 'nome_curto'))),
    obs: obsDe(
      info.outros.filter(o => mesma(o.sala, sala) || (k === 0 && !comTela.some(s => mesma(s, o.sala)))),
      fora.filter(t => (t.sala || '') === sala || (k === 0 && !comTela.includes(t.sala || ''))), sala),
    status: 'rascunho', criada_em: ctx.agora(), criada_por: ctx.quem(), sep: null, conf: null, ret: null
  }));
  // a processadora H da OS vai para a sala dela (a que não tem sala, para a primeira — como as anotações)
  listas.forEach((l, k) => comProcessadora(l, processamentoDaOS(info.outros.filter(o => mesma(o.sala, l.sala) || (k === 0 && !comTela.some(s => mesma(s, o.sala)))))));
  for (const l of listas) await ctx.D.salvar('listas', l, { silencioso: true });
  await ctx.D.registrar('lista_criada', `importou a OS ${res.os || ''} como evento ${res.evento || ''} com ${listas.length} salas (${listas.map(l => l.sala).join(', ')})`, listas[0].id);
  for (const l of listas) await recalcularLista(ctx, l, { forcar: true });
  B.toast(`Evento criado com ${listas.length} sala${listas.length === 1 ? '' : 's'}.`);
  ctx.ir('evento/' + grupo);
}

/* Processadora H na OS: a sala fica com ela e as telas vão pelo CVT (sem sending card; sem CVT escrito, o automático) */
function comProcessadora(lista, pr) {
  if (!pr) return;
  lista.projeto = Object.assign({}, lista.projeto, { processadora: pr.processadora });
  if (pr.controladora) for (const t of lista.telas || []) t.projeto = Object.assign({}, t.projeto, { controladora: pr.controladora });
}

// "AUDITÓRIO FACE" (como a OS escreve) e "Auditório Face" (nome da sala na lista) são a mesma sala
const normSala = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
