/* Tela: Manutenção — o que foi feito nos módulos dos painéis de LED, e quanto cada um produziu.
 * Em abas: Registrar (o registro rápido e o que você já registrou hoje) · Acompanhamento (dia, semana ou mês: os
 * números da equipe, cada técnico numa linha, o quadro pessoas × dias, módulos por dia, por painel, defeitos e os
 * registros) · Por técnico (a ficha de uma pessoa: os números dela vs o período anterior, dia a dia, o que fez e os
 * registros) · Aguardando conserto (o que voltou com avaria dos eventos) · Fotos (do que chegou ou foi consertado,
 * ligadas ao evento de onde o material voltou — aparecem também no evento). A produção soma manutenção e bancada, mas
 * nunca coisas diferentes entre si (módulo, case, peça de bancada): cada uma na sua coluna. */
import { abrirRelatorio } from './relatorio.js';
import { COR, colunas, barras, legenda, n } from './graficos.js';
import { tabelaPessoas, quadroPessoas, partes } from './producao.js';
import * as Fotos from './fotos.js';
import * as F from '../fotos.js';
import * as Tarefas from './tarefas.js';

let aba = null;           // 'registrar' | 'acompanhar' | 'tecnico' | 'fila' | 'fotos' (null = automático)
let pessoaSel = null;     // a ficha aberta em "Por técnico"
let escala = 'semana';    // o acompanhamento: 'dia' | 'semana' | 'mes'
let ref = null;           // a data do período mostrado (null = hoje)
let verRegistros = null;  // lista de registros aberta (null = automático: fechada no mês)
let acaoSel = 'troca_modulo';
let defeitoSel = 'pixel';
let painelSel = null;
let verConcluidas = false;

const unidadeDaAcao = (ctx, a) => (ctx.ACOES_MANUT.find(x => x[0] === a) || [])[2] || 'modulos';
const nomeAcao = (ctx, a) => (ctx.ACOES_MANUT.find(x => x[0] === a) || [a, a])[1];
const curto = n => String(n || '').replace('Case de Led ', '');

function periodo(ctx) {
  return ctx.M.periodoVista(escala, ref || ctx.hoje());
}
const NOME_ESC = { dia: 'Dia', semana: 'Semana', mes: 'Mês' };
const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const S_T = { nome: 'Trocados', cor: COR.azul }, S_R = { nome: 'Reparados', cor: COR.laranja };

// quem abre a ficha de quem: o administrador, a de todos; os outros, só a própria
const podeFicha = (ctx, nome) => ctx.admin() || nome === ctx.quem();
const abaInicial = ctx => (ctx.admin() || !ctx.pode('manutencao') ? 'acompanhar' : 'registrar');

/* Com o que comparar: o dia útil anterior; na semana/mês em andamento, o mesmo trecho do período anterior */
function anteriorDe(ctx, { de, ate }) {
  const { B, M } = ctx, hoje = ctx.hoje();
  if (escala === 'dia') {
    let d = M.D.mais(de, -1);
    while ([0, 6].includes(M.D.diaSemana(d))) d = M.D.mais(d, -1);
    return { de: d, ate: d, rot: 'vs ' + B.dataSemana(d) };
  }
  const p = M.periodoVista(escala, M.deslocarVista(escala, de, -1)), qual = escala === 'semana' ? 'da semana anterior' : 'do mês anterior';
  if (de <= hoje && hoje <= ate) { const fim = M.D.mais(p.de, M.D.dif(de, hoje)); return { de: p.de, ate: fim > p.ate ? p.ate : fim, rot: 'vs o mesmo trecho ' + qual }; }
  return { de: p.de, ate: p.ate, rot: 'vs ' + (escala === 'semana' ? 'a semana anterior' : 'o mês anterior') };
}
const comp = (rotAnt, v, a) => {
  const d = v - a;
  return `<div class="sub ${d > 0 ? 'verde' : d < 0 ? 'vermelho' : ''}">${d === 0 ? '= ' : d > 0 ? '▲ ' + n(d) + ' ' : '▼ ' + n(-d) + ' '}${rotAnt} (${n(a)})</div>`;
};
function tituloPeriodo(ctx, { de, ate }) {
  const { B } = ctx, hoje = ctx.hoje();
  return escala === 'dia' ? B.dataSemana(de) + (de === hoje ? ' (hoje)' : '')
    : escala === 'semana' ? `Semana de ${B.dataBR(de)} a ${B.dataBR(ate)}${de <= hoje && hoje <= ate ? ' (esta)' : ''}`
    : MESES_L[+de.slice(5, 7) - 1] + ' de ' + de.slice(0, 4);
}
// a produção por pessoa do período (dia a dia; no mês, o quadro vai por semana)
const producao = (ctx, { de, ate }, porSemana = false) => ctx.M.producaoPorPessoa({ manutlog: ctx.est.manutlog, producao: ctx.est.producao }, { de, ate, hoje: ctx.hoje(), cobrados: ctx.cobrados(ate), porSemana });

/* Módulos por dia (trocados / reparados), de uma pessoa ou da equipe — um tipo de coisa só */
function graficoModulos(ctx, q, totais) {
  const { B, M } = ctx, hoje = ctx.hoje();
  if (!totais.some(t => t.modulos)) return '';
  const rot = q.colunas.map(c => (escala === 'semana' ? DS[M.D.diaSemana(c.de)] + ' ' + c.de.slice(8, 10) : String(+c.de.slice(8, 10))));
  return legenda([S_T, S_R]) + `<div class="g-quadro">${colunas({ rotulos: rot, dicas: q.colunas.map(c => B.dataSemana(c.de)), apagadas: q.colunas.map(c => c.de > hoje), altura: 170, largura: 720,
    series: [Object.assign({ valores: totais.map(t => t.trocados) }, S_T), Object.assign({ valores: totais.map(t => t.reparados) }, S_R)] })}</div>`;
}

/* A barra do período (Dia / Semana / Mês, ‹ ›, Hoje, Relatório) — igual no Acompanhamento e na ficha */
function barraPeriodo(ctx, p, titulo, rotRel) {
  const { B } = ctx, hoje = ctx.hoje();
  const naoPassa = p.de > hoje || (escala === 'dia' ? p.de === hoje : p.ate >= hoje);
  return `<h2>${B.ico('manut')} ${B.esc(titulo)}
    <span class="dir"><span class="abas mn-esc">${['dia', 'semana', 'mes'].map(k => `<button data-esc="${k}" class="${escala === k ? 'on' : ''}">${NOME_ESC[k]}</button>`).join('')}</span>
      <button class="btn sm vista-nav" data-d="-1" title="Anterior">‹</button>${naoPassa ? '' : '<button class="btn sm vista-nav" data-d="1" title="Próximo">›</button>'}
      ${ref && ref !== hoje ? '<button class="btn sm vista-hoje">Hoje</button>' : ''}
      <button class="btn sm imprimir" title="${B.esc(rotRel)}">${B.ico('print')} Relatório</button></span></h2>`;
}

/* ---------- Acompanhamento: a equipe no período ---------- */
function acompanhamentoHtml(ctx, p) {
  const { B, M } = ctx;
  const { de, ate } = p;
  const r = M.relatorioManutencao({ manutlog: ctx.est.manutlog, manutencoes: ctx.est.manutencoes }, { de, ate, hoje: ctx.hoje() });
  const res = r.resumo;
  const q = producao(ctx, p), qa = producao(ctx, anteriorDe(ctx, p)), rotAnt = anteriorDe(ctx, p).rot;
  const t = q.total, a = qa.total;
  const stats = [
    ['Módulos trocados', t.trocados, a.trocados],
    ['Módulos reparados', t.reparados, a.reparados],
    ['Cases revisados / limpos', t.cases, a.cases],
    ['Bancada (peças)', t.bancada, a.bancada]
  ].map(([rot, v, x]) => `<div class="stat"><div class="rot">${rot}</div><b>${n(v)}</b>${comp(rotAnt, v, x)}</div>`).join('')
    + `<div class="stat"><div class="rot">Registros</div><b>${n(t.registros)}</b><div class="sub">${t.dias} dia${t.dias === 1 ? '' : 's'} com registro${t.minutos ? ' · ' + n(t.minutos / 60) + ' h' : ''}</div></div>`
    + `<div class="stat"><div class="rot">Consertos da fila</div><b>${n(r.fila.consertadas)}</b><div class="sub">peças consertadas${r.fila.descartadas ? ' · ' + n(r.fila.descartadas) + ' descartadas' : ''}</div></div>`;
  const link = nome => podeFicha(ctx, nome);

  const porTecnico = `<section class="mn-sec"><h3>Por técnico <small>manutenção e bancada, cada coisa na sua coluna${ctx.admin() ? ' · toque no nome para a ficha' : ''}</small></h3>${tabelaPessoas(ctx, q, { link })}</section>`;
  const qq = escala === 'mes' ? producao(ctx, p, true) : q;
  const quadro = escala === 'dia' || !q.pessoas.length ? '' : `<section class="mn-sec"><h3>${escala === 'mes' ? 'Semana a semana' : 'Dia a dia'} por técnico</h3>${quadroPessoas(ctx, qq, { hoje: ctx.hoje(), link })}</section>`;
  const modulos = escala === 'dia' ? '' : graficoModulos(ctx, q, q.totalColunas);
  const blocoModulos = modulos ? `<section class="mn-sec"><h3>Módulos por dia <small>a equipe</small></h3>${modulos}</section>` : '';

  // por painel e defeitos
  const paineis = [...res.porPainel.entries()].sort((a, b) => (b[1].modulos + b[1].cases) - (a[1].modulos + a[1].cases));
  const defeitos = [...res.porDefeito.entries()].sort((a, b) => b[1].modulos - a[1].modulos);
  const painelDef = res.registros ? `<div class="mn-duas">
    <section class="mn-sec"><h3>Por painel <small>módulos</small></h3><div class="g-quadro">${barras({ linhas: paineis.map(([pp, v]) => ({ rotulo: curto(ctx.nomeItem(pp)), valores: [v.modulos], extra: v.cases ? n(v.cases) + ' cases' : '' })), series: [{ nome: 'Módulos', cor: COR.azul }], largura: 420, rotuloLarg: 150, extraLarg: 60 })}</div></section>
    <section class="mn-sec"><h3>Defeitos <small>módulos</small></h3>${defeitos.length ? `<div class="g-quadro">${barras({ linhas: defeitos.map(([d, v]) => ({ rotulo: ctx.DEFEITOS_MANUT[d] || d, valores: [v.modulos] })), series: [{ nome: 'Módulos', cor: COR.violeta }], largura: 420, rotuloLarg: 150 })}</div>` : '<p class="muted" style="margin:0">Nenhum defeito registrado.</p>'}</section>
  </div>` : '';

  return `<div class="stats">${stats}</div>${porTecnico}${quadro}${blocoModulos}${painelDef}`;
}

/* Os registros de manutenção (e, na ficha, de bancada também), dia a dia */
function registrosHtml(ctx, regs, banc, { comNome = true } = {}) {
  const { B, M } = ctx;
  const todos = regs.map(e => ({ e, b: false })).concat(banc.map(e => ({ e, b: true })))
    .sort((x, y) => (y.e.data + (y.e.criado_em || '')).localeCompare(x.e.data + (x.e.criado_em || '')));
  const porDia = M.agrupar(todos.map(x => Object.assign({ _b: x.b }, x.e)), 'data');
  return [...porDia.entries()].map(([d, es]) => `<h3 class="ck-cat" style="margin:12px 0 4px">${B.dataSemana(d)}</h3>${es.map(e => e._b ? `
      <div class="linha-flex" style="padding:8px 0;border-bottom:1px solid var(--line)">
        <span class="cresce"><b>Bancada · ${B.esc(ctx.TIPOS_PRODUCAO[e.tipo] || e.tipo)}</b>${e.item ? ' · ' + B.esc(ctx.nomeItem(e.item)) : ''}${+e.qtd ? ' · <b>' + B.num(e.qtd) + '</b>' : ''}
          ${e.descricao ? `<br><span class="peq muted">${B.esc(e.descricao)}</span>` : ''} <span class="peq mut2">${comNome ? '· ' + B.esc(e.tecnico || '') : ''}${e.minutos ? ' · ' + e.minutos + ' min' : ''}</span></span>
      </div>` : `
      <div class="linha-flex" style="padding:8px 0;border-bottom:1px solid var(--line)" data-e="${B.esc(e.id)}">
        <span class="cresce"><b>${B.esc(nomeAcao(ctx, e.acao))}</b> · ${B.esc(curto(ctx.nomeItem(e.painel)))}${e.case ? ' · case ' + B.esc(e.case) : ''} · <b>${B.num(e.qtd)} ${B.esc(ctx.UNIDADES_MANUT[e.unidade] || e.unidade || '')}</b>
          <br><span class="peq muted">${B.esc(ctx.DEFEITOS_MANUT[e.defeito] || '')}${e.obs ? ' — ' + B.esc(e.obs) : ''}</span> <span class="peq mut2">${comNome ? '· ' + B.esc(e.tecnico || '') : ''}${e.minutos ? ' · ' + e.minutos + ' min' : ''}</span></span>
        ${ctx.admin() || (e.tecnico === ctx.quem() && ctx.pode('manutencao')) ? `<button class="icon-btn sm apagar" title="Apagar">${B.ico('trash')}</button>` : ''}
      </div>`).join('')}`).join('');
}

/* ---------- Ficha do técnico ---------- */
function fichaHtml(ctx, nome, p) {
  const { B, M } = ctx;
  const { de, ate } = p, hoje = ctx.hoje();
  const ant = anteriorDe(ctx, p);
  const q = producao(ctx, p), qa = producao(ctx, ant);
  const vz = { trocados: 0, reparados: 0, modulos: 0, cases: 0, gabinetes: 0, bancada: 0, tarefas: 0, minutos: 0, registros: 0, dias: 0, faltas: 0, uteis: 0 };
  const eu = q.pessoas.find(x => x.nome === nome) || { nome, cobrado: false, total: vz, colunas: q.colunas.map(() => vz) };
  const t = eu.total, a = (qa.pessoas.find(x => x.nome === nome) || { total: vz }).total;
  const stats = [
    ['Módulos trocados', t.trocados, a.trocados],
    ['Módulos reparados', t.reparados, a.reparados],
    ['Cases revisados / limpos', t.cases, a.cases],
    ['Bancada (peças)', t.bancada, a.bancada],
    ['Tarefas de bancada', t.tarefas, a.tarefas]
  ].map(([rot, v, x]) => `<div class="stat"><div class="rot">${rot}</div><b>${n(v)}</b>${comp(ant.rot, v, x)}</div>`).join('')
    + `<div class="stat"><div class="rot">Dias com registro</div><b>${n(t.dias)}</b><div class="sub ${t.faltas ? 'vermelho' : ''}">${t.faltas ? `${t.faltas} dia${t.faltas === 1 ? '' : 's'} út${t.faltas === 1 ? 'il' : 'eis'} sem registro` : eu.cobrado ? 'nenhum dia útil sem registro' : 'não é cobrado (avulso)'}${t.minutos ? ' · ' + n(t.minutos / 60) + ' h' : ''}</div></div>`;

  // dia a dia: os dias com registro e os que faltaram (até hoje)
  const regs = ctx.est.manutlog.filter(e => (e.tecnico || '—') === nome && e.data >= de && e.data <= ate);
  const banc = (ctx.est.producao || []).filter(e => (e.tecnico || '—') === nome && e.data >= de && e.data <= ate);
  const fez = d => {
    const m = new Map();
    for (const e of regs) if (e.data === d) { const k = nomeAcao(ctx, e.acao); m.set(k, (m.get(k) || 0) + (+e.qtd || 0)); }
    for (const e of banc) if (e.data === d) { const k = ctx.TIPOS_PRODUCAO[e.tipo] || e.tipo; m.set(k, (m.get(k) || 0) + (+e.qtd || 0)); }
    return [...m.entries()].map(([k, v]) => B.esc(k) + (v ? ' ' + n(v) : '')).join(' · ');
  };
  const dias = q.colunas.map((c, i) => ({ c, x: eu.colunas[i] })).filter(({ c, x }) => c.de <= hoje && (x.registros || x.faltas)).reverse();
  const diaADia = escala === 'dia' ? '' : `<section class="mn-sec"><h3>Dia a dia <small>${dias.length ? 'os dias com registro e os dias úteis sem nada' : ''}</small></h3>
    ${dias.length ? `<div class="pp-rola"><table class="pp-tab"><thead><tr><th>Dia</th><th class="n">Trocados</th><th class="n">Reparados</th><th class="n">Cases</th><th class="n">Bancada</th><th class="n">Horas</th><th>O que fez</th></tr></thead><tbody>
      ${dias.map(({ c, x }) => x.registros ? `<tr><th>${B.dataSemana(c.de)}</th><td class="n">${x.trocados ? n(x.trocados) : '<span class="pp-z">—</span>'}</td><td class="n">${x.reparados ? n(x.reparados) : '<span class="pp-z">—</span>'}</td><td class="n">${x.cases ? n(x.cases) : '<span class="pp-z">—</span>'}</td>
        <td class="n">${x.tarefas ? (x.bancada ? n(x.bancada) + ' pç' : x.tarefas + ' tar.') : '<span class="pp-z">—</span>'}</td><td class="n">${x.minutos ? n(x.minutos / 60) : '<span class="pp-z">—</span>'}</td><td class="peq pp-oque">${fez(c.de)}</td></tr>`
        : `<tr class="pp-linha-falta"><th>${B.dataSemana(c.de)}</th><td colspan="6"><span class="pp-falta">sem registro</span></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted" style="margin:0">Nada registrado no período.</p>'}</section>`;
  const modulos = escala === 'dia' ? '' : graficoModulos(ctx, q, eu.colunas);

  // o que fez no período: cada tipo de trabalho com a sua unidade
  const oque = new Map();
  for (const e of regs) { const k = 'm:' + e.acao + ':' + (e.unidade || 'modulos'); const x = oque.get(k) || { rot: nomeAcao(ctx, e.acao), un: ctx.UNIDADES_MANUT[e.unidade || 'modulos'] || '', q: 0, reg: 0 }; x.q += +e.qtd || 0; x.reg++; oque.set(k, x); }
  for (const e of banc) { const k = 'b:' + e.tipo; const x = oque.get(k) || { rot: 'Bancada · ' + (ctx.TIPOS_PRODUCAO[e.tipo] || e.tipo), un: 'peças', q: 0, reg: 0 }; x.q += +e.qtd || 0; x.reg++; oque.set(k, x); }
  const oqueHtml = oque.size ? `<section class="mn-sec"><h3>O que fez no período</h3><div class="pp-rola"><table class="pp-tab"><thead><tr><th>Trabalho</th><th class="n">Quantidade</th><th class="n">Registros</th></tr></thead><tbody>
    ${[...oque.values()].sort((x, y) => y.reg - x.reg).map(x => `<tr><th>${B.esc(x.rot)}</th><td class="n">${x.q ? n(x.q) + ' <small>' + B.esc(x.un) + '</small>' : '<span class="pp-z">—</span>'}</td><td class="n">${x.reg}</td></tr>`).join('')}</tbody></table></div></section>` : '';

  const registros = `<section class="mn-sec"><h3>Registros <small>${regs.length + banc.length}</small></h3>
    ${regs.length + banc.length ? registrosHtml(ctx, regs, banc, { comNome: false }) : '<p class="muted" style="margin:0">Nenhum registro no período.</p>'}</section>`;
  return `<div class="stats">${stats}</div>${diaADia}${modulos ? `<section class="mn-sec"><h3>Módulos por dia</h3>${modulos}</section>` : ''}${oqueHtml}${registros}`;
}

/* quem aparece para escolher a ficha: o administrador vê todos (do período e os cobrados); os outros, só a si */
function pessoasDaFicha(ctx, p) {
  if (!ctx.admin()) return [ctx.quem()];
  const nomes = producao(ctx, p).pessoas.map(x => x.nome);
  if (!nomes.includes(ctx.quem()) && ctx.pode('manutencao')) nomes.push(ctx.quem());
  return nomes;
}

export function render(ctx, params = []) {
  const { B, M } = ctx;
  // vindo de um aviso do Início: #/manutencao/tecnico/<nome>
  if (params[0] === 'tecnico' && params[1]) {
    aba = 'tecnico'; pessoaSel = params[1];
    try { history.replaceState(null, '', '#/manutencao'); } catch (e) { /* sem history: segue */ }
  }
  if (!aba) aba = abaInicial(ctx);
  if (aba === 'registrar' && !ctx.pode('manutencao')) aba = 'acompanhar';
  const leds = ctx.est.catalogo.filter(c => c.cat === 'led' && c.ativo !== false);
  if (!painelSel || !leds.some(c => c.id === painelSel)) painelSel = (leds.find(c => c.id === 'led-v10') || leds[0] || {}).id;
  const p = periodo(ctx);
  const { de, ate } = p;
  const un = unidadeDaAcao(ctx, acaoSel);
  const hoje = ctx.hoje();

  // fila de conserto (avarias do retorno + o que for aberto à mão)
  const abertas = ctx.est.manutencoes.filter(m => M.STATUS_MANUT_ABERTA.includes(m.status)).sort((a, b) => String(a.aberta_em).localeCompare(String(b.aberta_em)));
  const concluidas = ctx.est.manutencoes.filter(m => !M.STATUS_MANUT_ABERTA.includes(m.status)).sort((a, b) => String(b.concluida_em || '').localeCompare(String(a.concluida_em || ''))).slice(0, 30);

  const abas = [ctx.pode('manutencao') ? ['registrar', 'Registrar'] : null, ['acompanhar', 'Acompanhamento'], ['tecnico', ctx.admin() ? 'Por técnico' : 'Minha produção'], ['fila', 'Conserto' + (abertas.length ? ` (${abertas.length})` : '')], ['fotos', 'Fotos']].filter(Boolean);
  const cab = `<div class="cab"><div class="cresce"><h1>Manutenção</h1><div class="sub">O que foi feito nos módulos dos painéis, e quanto cada um produziu (manutenção e bancada) por dia, semana e mês.</div></div>
    <div class="acoes"><button class="btn relatorio">${B.ico('print')} Gerar relatório</button></div></div>
  <div class="abas mn-abas">${abas.map(([k, t]) => `<button data-aba="${k}" class="${aba === k ? 'on' : ''}">${B.esc(t)}</button>`).join('')}</div>`;

  if (aba === 'registrar') {
    const meusHoje = ctx.est.manutlog.filter(e => e.tecnico === ctx.quem() && e.data === hoje).sort((a, b) => String(b.criado_em || '').localeCompare(String(a.criado_em || '')));
    const bancHoje = (ctx.est.producao || []).filter(e => e.tecnico === ctx.quem() && e.data === hoje);
    const qh = M.producaoPorPessoa({ manutlog: meusHoje, producao: bancHoje }, { de: hoje, ate: hoje }).total;
    return cab + `<div class="card"><h2>${B.ico('manut')} Registrar manutenção</h2>
    <div class="grade g2 m1">
      <label class="campo"><span>Painel</span><select class="f-painel">${leds.map(c => `<option value="${B.esc(c.id)}" ${c.id === painelSel ? 'selected' : ''}>${B.esc(curto(c.nome))}</option>`).join('')}</select></label>
      <label class="campo"><span>Case nº (opcional)</span><input class="f-case" data-k="m-case" placeholder="Ex.: 12, ou 12 e 15"></label>
    </div>
    <p class="peq muted" style="margin:12px 0 6px">O que foi feito</p>
    <div class="chips">${ctx.ACOES_MANUT.map(([k, t]) => `<button class="chip ${k === acaoSel ? 'on' : ''}" data-acao="${k}">${B.esc(t)}</button>`).join('')}</div>
    <p class="peq muted" style="margin:12px 0 6px">Defeito encontrado</p>
    <div class="chips">${Object.entries(ctx.DEFEITOS_MANUT).map(([k, t]) => `<button class="chip ${k === defeitoSel ? 'on' : ''}" data-def="${k}">${B.esc(t)}</button>`).join('')}</div>
    <div class="grade g3 m1" style="margin-top:12px">
      <label class="campo"><span>Quantidade</span><input class="f-q" inputmode="numeric" data-k="m-q" placeholder="Ex.: 3"></label>
      <label class="campo"><span>De quê</span><select class="f-un">${Object.entries(ctx.UNIDADES_MANUT).map(([k, t]) => `<option value="${k}" ${k === un ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="campo"><span>Tempo (min, opcional)</span><input class="f-min" inputmode="numeric" data-k="m-min" placeholder="Ex.: 40"></label>
    </div>
    <label class="campo" style="margin-top:10px"><span>Observação</span><input class="f-obs" data-k="m-obs" placeholder="Ex.: módulo do canto superior direito, 2 LEDs vermelhos"></label>
    <div class="grade g2 m1" style="margin-top:10px">
      <label class="campo"><span>Data</span><input type="date" class="f-data" value="${hoje}"></label>
      <div class="campo"><span>&nbsp;</span><button class="btn pri grande registrar">${B.ico('check')} Registrar</button></div>
    </div>
  </div>
  ${Tarefas.cartaoHtml(ctx, { areas: ['manutencao'], titulo: 'Tarefas de manutenção' })}
  <div class="card"><h2>Hoje você registrou <span class="dir"><button class="link ir-ficha">ver minha produção</button></span></h2>
    ${meusHoje.length + bancHoje.length ? `<p class="peq" style="margin:0 0 4px"><b>${partes(qh).join(' · ') || qh.registros + ' registro(s)'}</b>${qh.minutos ? ' · ' + n(qh.minutos / 60) + ' h' : ''}</p>${registrosHtml(ctx, meusHoje, bancHoje, { comNome: false })}`
      : '<p class="muted" style="margin:0">Nada ainda hoje. O que você registrar aqui (e na Bancada) aparece no acompanhamento da equipe.</p>'}
  </div>`;
  }

  if (aba === 'fila') {
    return cab + Tarefas.cartaoHtml(ctx, { areas: ['manutencao'], titulo: 'Tarefas de manutenção' }) + `<div class="card ${abertas.length ? 'aviso' : ''}"><h2>Aguardando conserto <span class="conta">${abertas.length}</span>
    ${ctx.pode('manutencao') ? `<span class="dir"><button class="btn sm nova-pend">${B.ico('add')} Peça para consertar</button></span>` : ''}</h2>
    <p class="dica" style="margin:0 0 8px">O que voltou com avaria dos eventos cai aqui sozinho. Enquanto está aqui, a peça fica fora do estoque.</p>
    ${abertas.length ? abertas.map(m => cartaoPendencia(ctx, m)).join('') : '<p class="muted" style="margin:0">Nada esperando conserto.</p>'}
    ${concluidas.length ? `<button class="link ver-concl" style="margin-top:8px">${verConcluidas ? 'Esconder' : 'Ver'} consertos concluídos (${concluidas.length})</button>
      ${verConcluidas ? concluidas.map(m => cartaoPendencia(ctx, m)).join('') : ''}` : ''}
  </div>`;
  }

  if (aba === 'fotos') {
    const fotos = F.fotosDe(ctx.est.fotos, 'manutencao');
    const semEv = fotos.filter(f => !f.evento).length;
    return cab + `<div class="card ft-cartao"><h2>${B.ico('foto')} Fotos da manutenção <span class="conta">${fotos.length}</span>
      <span class="dir"><button class="btn sm ft-novo">${B.ico('add')} Foto</button></span></h2>
    <p class="dica" style="margin:0 0 10px">Do que voltou com avaria, do conserto, do defeito. Ligue ao <b>evento de onde o material voltou</b>: a foto aparece também no evento.${semEv ? ` ${semEv} sem evento.` : ''}</p>
    ${Fotos.galeriaHtml(ctx, fotos, { legenda: 'evento', vazio: 'Nenhuma foto ainda. Toque em <b>+ Foto</b> para tirar ou escolher.' })}
  </div>`;
  }

  if (aba === 'tecnico') {
    const nomes = pessoasDaFicha(ctx, p);
    if (!pessoaSel || !podeFicha(ctx, pessoaSel)) pessoaSel = nomes.includes(ctx.quem()) || !ctx.admin() ? ctx.quem() : nomes[0];
    if (pessoaSel && ctx.admin() && !nomes.includes(pessoaSel)) nomes.push(pessoaSel);
    const escolha = ctx.admin() && nomes.length > 1 ? `<div class="chips" style="margin:0 0 12px">${nomes.map(x => `<button class="chip ${x === pessoaSel ? 'on' : ''}" data-pessoa-chip="${B.esc(x)}">${B.esc(x)}</button>`).join('')}</div>` : '';
    return cab + `<div class="card mn-acomp">${barraPeriodo(ctx, p, (pessoaSel || '—') + ' · ' + tituloPeriodo(ctx, p), 'Relatório de ' + (pessoaSel || '') + ' neste período (imprimir ou PDF)')}
    ${escolha}${pessoaSel ? fichaHtml(ctx, pessoaSel, p) : '<p class="muted">Ninguém registrou no período.</p>'}</div>`;
  }

  // Acompanhamento
  const abreRegs = verRegistros == null ? escala !== 'mes' : verRegistros;
  const regs = ctx.est.manutlog.filter(e => e.data >= de && e.data <= ate);
  return cab + Tarefas.cartaoHtml(ctx, { areas: ['manutencao'], titulo: 'Tarefas de manutenção' }) + `<div class="card mn-acomp">${barraPeriodo(ctx, p, tituloPeriodo(ctx, p), 'Relatório geral deste período (imprimir ou PDF)')}
    ${acompanhamentoHtml(ctx, p)}
    <section class="mn-sec"><h3>Registros de manutenção <small>${regs.length}</small> ${regs.length && escala === 'mes' ? `<button class="link ver-regs">${abreRegs ? 'esconder' : 'mostrar'}</button>` : ''}</h3>
    ${!regs.length ? '<p class="muted" style="margin:0">Nenhuma manutenção registrada no período.</p>' : abreRegs ? registrosHtml(ctx, regs, []) : ''}</section>
  </div>`;
}

function cartaoPendencia(ctx, m) {
  const { B, M } = ctx;
  const pode = ctx.pode('manutencao');
  const dias = m.aberta_em ? M.D.dif(m.aberta_em, ctx.hoje()) : 0;
  const lista = m.origem_lista ? ctx.lista(m.origem_lista) : null;
  const st = B.STATUS_MANUT[m.status] || [m.status, ''];
  const resta = +m.qtd - (+m.consertadas || 0) - (+m.descartadas || 0);
  return `<div class="tela" data-m="${B.esc(m.id)}">
    <div class="linha-flex"><b class="cresce">${B.num(m.qtd)} × ${B.esc(ctx.nomeItem(m.item))}</b>${B.pill(st[0], st[1])}</div>
    <div class="peq muted" style="margin:4px 0">${B.esc(m.defeito || 'sem descrição')}</div>
    <div class="peq mut2">${B.dataBR(m.aberta_em, true)} · ${B.esc(m.aberta_por || '—')}${lista ? ' · voltou de <b>' + B.esc(B.nomeLista(lista)) + '</b>' : ''}
      ${m.status !== 'concluida' ? ` · <span class="${dias >= 14 ? 'vermelho' : dias >= 7 ? 'amarelo' : ''}">há ${dias} dia${dias === 1 ? '' : 's'}</span>` : ''}</div>
    ${m.status === 'concluida' ? `<div class="peq" style="margin-top:6px"><span class="verde">${B.num(m.consertadas || 0)} consertadas</span>${+m.descartadas ? ` · <span class="vermelho">${B.num(m.descartadas)} descartadas</span>` : ''} · ${B.dataBR(m.concluida_em, true)} · ${B.esc(m.concluida_por || '—')}${m.solucao ? '<br>' + B.esc(m.solucao) : ''}</div>`
      : !pode ? '' : `<div class="linha-flex" style="margin-top:8px">
        <select class="inp st" style="flex:1;min-width:140px">${['aberta', 'em_reparo', 'aguardando_peca'].map(s => `<option value="${s}" ${s === m.status ? 'selected' : ''}>${B.STATUS_MANUT[s][0]}</option>`).join('')}</select>
        <button class="btn ok sm concluir">${B.ico('check')} Concluir</button><button class="btn sm editar">Editar</button></div>
        ${resta !== +m.qtd ? `<p class="dica">Restam ${B.num(resta)}.</p>` : ''}`}
  </div>`;
}

export function ligar(el, ctx) {
  const { B } = ctx;
  const q = s => el.querySelector(s);
  el.querySelectorAll('[data-acao]').forEach(b => {
    b.onclick = () => {
      acaoSel = b.dataset.acao;
      el.querySelectorAll('[data-acao]').forEach(x => x.classList.toggle('on', x === b));
      q('.f-un').value = unidadeDaAcao(ctx, acaoSel);
      if (['limpeza', 'revisao'].includes(acaoSel)) { defeitoSel = 'preventiva'; el.querySelectorAll('[data-def]').forEach(x => x.classList.toggle('on', x.dataset.def === 'preventiva')); }
    };
  });
  el.querySelectorAll('[data-def]').forEach(b => { b.onclick = () => { defeitoSel = b.dataset.def; el.querySelectorAll('[data-def]').forEach(x => x.classList.toggle('on', x === b)); }; });
  if (q('.f-painel')) q('.f-painel').onchange = e => { painelSel = e.target.value; };
  if (q('.registrar')) q('.registrar').onclick = async () => {
    const qtd = B.lerNum(q('.f-q').value);
    if (!(qtd > 0)) { q('.f-q').classList.add('erro'); q('.f-q').focus(); return B.toast('Informe a quantidade.'); }
    const e = {
      id: ctx.novoId(), data: q('.f-data').value || ctx.hoje(), tecnico: ctx.quem(), painel: q('.f-painel').value, case: q('.f-case').value.trim(),
      acao: acaoSel, defeito: defeitoSel, qtd, unidade: q('.f-un').value, minutos: B.lerNum(q('.f-min').value), obs: q('.f-obs').value.trim(), criado_em: ctx.agora()
    };
    await ctx.D.salvar('manutlog', e, { silencioso: true });
    await ctx.D.registrar('manutencao_semana', `registrou manutenção: ${nomeAcao(ctx, e.acao)} — ${qtd} ${ctx.UNIDADES_MANUT[e.unidade]} de ${curto(ctx.nomeItem(e.painel))}${e.case ? ' (case ' + e.case + ')' : ''}${e.defeito ? ', ' + (ctx.DEFEITOS_MANUT[e.defeito] || '').toLowerCase() : ''}`, e.id);
    B.toast('Manutenção registrada.');
    ctx.atualizar();
  };
  el.querySelectorAll('[data-esc]').forEach(b => { b.onclick = () => { escala = b.dataset.esc; verRegistros = null; ctx.atualizar(); }; });
  el.querySelectorAll('.vista-nav').forEach(b => { b.onclick = () => { ref = ctx.M.deslocarVista(escala, ref || ctx.hoje(), +b.dataset.d); if (ref > ctx.hoje()) ref = null; ctx.atualizar(); }; });
  if (q('.vista-hoje')) q('.vista-hoje').onclick = () => { ref = null; ctx.atualizar(); };
  if (q('.ver-regs')) q('.ver-regs').onclick = () => { verRegistros = !(verRegistros == null ? escala !== 'mes' : verRegistros); ctx.atualizar(); };
  // relatório do período que está na tela: no Acompanhamento, o geral; na ficha, o da pessoa
  if (q('.imprimir')) q('.imprimir').onclick = () => { const p = periodo(ctx); abrirRelatorio(ctx, { de: p.de, ate: p.ate, titulo: NOME_ESC[escala], tecnico: aba === 'tecnico' ? pessoaSel : null }); };
  el.querySelectorAll('[data-aba]').forEach(b => { b.onclick = () => { aba = b.dataset.aba; ctx.atualizar(); }; });
  // o nome do técnico (tabela, quadro) abre a ficha dele; os chips trocam a pessoa da ficha
  el.querySelectorAll('.pp-abre').forEach(b => { b.onclick = () => { pessoaSel = b.dataset.pessoa; aba = 'tecnico'; ctx.atualizar(); window.scrollTo(0, 0); }; });
  el.querySelectorAll('[data-pessoa-chip]').forEach(b => { b.onclick = () => { pessoaSel = b.dataset.pessoaChip; ctx.atualizar(); }; });
  if (q('.ir-ficha')) q('.ir-ficha').onclick = () => { pessoaSel = ctx.quem(); aba = 'tecnico'; ctx.atualizar(); };
  q('.relatorio').onclick = () => escolherRelatorio(ctx);
  Tarefas.ligarCartao(el, ctx);
  if (aba === 'fotos' && q('.ft-cartao')) {
    Fotos.ligarGaleria(q('.ft-cartao'), ctx, () => F.fotosDe(ctx.est.fotos, 'manutencao'));
    q('.ft-novo').onclick = async () => {
      const r = await Fotos.adicionarFotos(ctx, { origem: 'manutencao', pedirEvento: true, rotuloEvento: 'De qual evento voltou? (opcional)', rotuloLegenda: 'O que é (opcional)' });
      if (!r) return;
      await ctx.D.registrar('fotos', `pôs ${r.fotos.length === 1 ? 'uma foto' : r.fotos.length + ' fotos'} na manutenção${r.evento ? ' (' + r.evento.nome + ')' : ''}${r.legenda ? ': "' + r.legenda + '"' : ''}`);
      B.toast(r.fotos.length === 1 ? 'Foto guardada.' : r.fotos.length + ' fotos guardadas.');
      ctx.atualizar();
    };
  }
  el.querySelectorAll('[data-e] .apagar').forEach(b => {
    b.onclick = async () => {
      const id = b.closest('[data-e]').dataset.e;
      if (!(await B.confirmar('Apagar este registro?', 'Some do controle da semana. Fica anotado no registro de atividade quem apagou.', { sim: 'Apagar', perigo: true }))) return;
      const reg = ctx.est.manutlog.find(x => x.id === id);
      await ctx.D.excluir('manutlog', id, { silencioso: true });
      await ctx.D.registrar('manutencao_semana', `apagou um registro de manutenção (${reg ? nomeAcao(ctx, reg.acao) + ', ' + reg.qtd + ' ' + (ctx.UNIDADES_MANUT[reg.unidade] || '') : ''})`, id);
      ctx.atualizar();
    };
  });

  // fila de conserto
  if (q('.nova-pend')) q('.nova-pend').onclick = () => editarPendencia(ctx, null);
  const vc = q('.ver-concl');
  if (vc) vc.onclick = () => { verConcluidas = !verConcluidas; ctx.atualizar(); };
  el.querySelectorAll('[data-m]').forEach(card => {
    const m = ctx.est.manutencoes.find(x => x.id === card.dataset.m);
    if (!m) return;
    const st = card.querySelector('.st');
    if (st) st.onchange = async () => {
      await ctx.D.salvar('manutencoes', Object.assign({}, m, { status: st.value }), { silencioso: true });
      await ctx.D.registrar('manutencao_status', `mudou ${ctx.nomeItem(m.item)} (conserto) para "${B.STATUS_MANUT[st.value][0]}"`, m.id);
      ctx.atualizar();
    };
    const ed = card.querySelector('.editar');
    if (ed) ed.onclick = () => editarPendencia(ctx, m);
    const co = card.querySelector('.concluir');
    if (co) co.onclick = () => concluir(ctx, m);
  });
}

async function editarPendencia(ctx, m) {
  const { B } = ctx;
  const item = m ? m.item : await B.escolherItem(ctx.est.catalogo, { titulo: 'O que está esperando conserto?', categorias: ctx.CATEGORIAS });
  if (!item) return;
  const r = await B.modal({
    titulo: (m ? 'Editar · ' : 'Conserto · ') + ctx.nomeItem(item),
    corpo: `<div class="grade g2">
        <label class="campo"><span>Quantidade</span><input inputmode="decimal" class="f-q" value="${m ? m.qtd : 1}"></label>
        <label class="campo"><span>Previsão de volta</span><input type="date" class="f-p" value="${m && m.previsao ? m.previsao : ''}"></label></div>
      <label class="campo" style="margin-top:10px"><span>Defeito</span><select class="f-t">${ctx.DEFEITOS.map(d => `<option>${B.esc(d)}</option>`).join('')}</select></label>
      <label class="campo" style="margin-top:10px"><span>Descrição</span><textarea class="f-d" rows="3">${B.esc(m ? m.defeito || '' : '')}</textarea></label>
      <p class="dica">Enquanto estiver aqui, a quantidade fica fora do estoque disponível.</p>`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Salvar', cls: 'pri',
      validar: el => { const qq = B.lerNum(el.querySelector('.f-q').value); if (!(qq > 0)) { el.querySelector('.f-q').classList.add('erro'); return false; } return true; },
      valor: el => {
        const tipo = el.querySelector('.f-t').value, desc = el.querySelector('.f-d').value.trim();
        return { qtd: B.lerNum(el.querySelector('.f-q').value), previsao: el.querySelector('.f-p').value || null, defeito: desc && !m ? tipo + ' — ' + desc : (desc || tipo) };
      }
    }],
    aoAbrir: el => { if (m) el.querySelector('.f-t').value = ctx.DEFEITOS[ctx.DEFEITOS.length - 1]; }
  });
  if (!r) return;
  if (m) await ctx.D.salvar('manutencoes', Object.assign({}, m, r), { silencioso: true });
  else {
    const nova = Object.assign({ id: ctx.novoId(), item, status: 'aberta', aberta_em: ctx.hoje(), aberta_por: ctx.quem(), origem_lista: null, consertadas: 0, descartadas: 0, solucao: '', concluida_em: null }, r);
    await ctx.D.salvar('manutencoes', nova, { silencioso: true });
    await ctx.D.registrar('manutencao_aberta', `mandou ${B.num(r.qtd)} × ${ctx.nomeItem(item)} para conserto (${r.defeito})`, nova.id);
  }
  ctx.atualizar();
}

async function concluir(ctx, m) {
  const { B, M } = ctx;
  const resta = +m.qtd - (+m.consertadas || 0) - (+m.descartadas || 0);
  const ehPainel = (ctx.item(m.item) || {}).cat === 'led';
  const r = await B.modal({
    titulo: 'Concluir · ' + ctx.nomeItem(m.item),
    corpo: `<p class="modal-txt">${B.num(resta)} esperando conserto.</p>
      <div class="grade g2"><label class="campo"><span>Consertadas</span><input inputmode="decimal" class="f-c" value="${resta}"></label>
      <label class="campo"><span>Descartadas</span><input inputmode="decimal" class="f-x" value="0"></label></div>
      ${ehPainel ? `<div class="grade g2" style="margin-top:10px"><label class="campo"><span>O que foi feito</span><select class="f-a">${ctx.ACOES_MANUT.filter(a => a[2] === 'modulos').map(([k, t]) => `<option value="${k}">${B.esc(t)}</option>`).join('')}</select></label>
        <label class="campo"><span>Módulos mexidos</span><input inputmode="numeric" class="f-mod" placeholder="Ex.: 3"></label></div>` : ''}
      <label class="campo" style="margin-top:10px"><span>Observação</span><textarea class="f-s" rows="2" placeholder="Ex.: troquei 2 módulos e a fonte">${B.esc(m.solucao || '')}</textarea></label>
      <p class="dica">Consertadas voltam ao estoque. Descartadas saem do inventário. ${ehPainel ? 'Entra também no controle semanal de manutenção.' : 'Entra também na bancada.'}</p>`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Concluir', cls: 'ok',
      validar: el => { const c = B.lerNum(el.querySelector('.f-c').value) || 0, x = B.lerNum(el.querySelector('.f-x').value) || 0; if (c + x > resta || c < 0 || x < 0) { el.querySelector('.f-c').classList.add('erro'); return false; } return true; },
      valor: el => ({
        c: B.lerNum(el.querySelector('.f-c').value) || 0, x: B.lerNum(el.querySelector('.f-x').value) || 0, s: el.querySelector('.f-s').value.trim(),
        a: el.querySelector('.f-a') ? el.querySelector('.f-a').value : null, mod: el.querySelector('.f-mod') ? B.lerNum(el.querySelector('.f-mod').value) : null
      })
    }]
  });
  if (!r) return;
  const res = M.concluirManutencao(Object.assign({}, m, { qtd: resta, consertadas: 0, descartadas: 0 }), { consertadas: r.c, descartadas: r.x, hoje: ctx.hoje(), por: ctx.quem(), novoId: ctx.novoId, solucao: r.s });
  const final = Object.assign({}, res.manutencao, { qtd: m.qtd, consertadas: (+m.consertadas || 0) + r.c, descartadas: (+m.descartadas || 0) + r.x });
  if (res.sobra > 0) final.obs = `${res.sobra} voltaram ao estoque sem conserto registrado`;
  await ctx.D.salvar('manutencoes', final, { silencioso: true });
  if (res.movimentos.length) await ctx.D.salvar('movimentos', res.movimentos, { silencioso: true });
  if (r.c > 0 && ehPainel) {
    await ctx.D.salvar('manutlog', {
      id: ctx.novoId(), data: ctx.hoje(), tecnico: ctx.quem(), painel: m.item, case: '', acao: r.a || 'reparo_modulo', defeito: 'outro',
      qtd: r.mod || r.c, unidade: r.mod ? 'modulos' : 'cases', minutos: null, obs: (r.s || 'conserto de avaria') + (m.origem_lista ? ' (voltou de evento)' : ''), pendencia: m.id, criado_em: ctx.agora()
    }, { silencioso: true });
  } else if (r.c > 0) {
    await ctx.D.salvar('producao', {
      id: ctx.novoId(), data: ctx.hoje(), tecnico: ctx.quem(), tipo: 'cabo_reparo', item: m.item, qtd: r.c, minutos: null,
      descricao: r.s || 'Conserto', manutencao: m.id, criado_em: ctx.agora()
    }, { silencioso: true });
  }
  await ctx.D.registrar('manutencao_concluida', `concluiu conserto de ${ctx.nomeItem(m.item)}: ${r.c} consertadas${r.x ? ', ' + r.x + ' descartadas' : ''}`, m.id);
  ctx.atualizar();
}

/* Relatório: escolhe o período e imprime (ou "Salvar como PDF" no navegador) */
async function escolherRelatorio(ctx) {
  const { B, M } = ctx;
  const hoje = ctx.hoje();
  const tipos = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['semana', 'Esta semana'], ['semana_passada', 'Semana passada'], ['mes', 'Este mês'], ['mes_passado', 'Mês passado'], ['tres_meses', 'Últimos 3 meses']];
  const per = Object.fromEntries(tipos.map(([k]) => [k, M.periodoRelatorio(k, hoje)]));
  // todos geram o geral (a equipe) e o próprio; o de outro técnico, só o administrador
  const admin = ctx.admin();
  const pessoas = admin ? [...new Set(M.tecnicosDaManutencao(ctx.est.manutlog).concat(M.tecnicosDaManutencao(ctx.est.producao || []), [...ctx.cobrados(hoje).keys()], [ctx.quem()]))] : [ctx.quem()];
  const res = await B.modal({
    titulo: 'Relatório de manutenção',
    corpo: `<label class="campo"><span>Relatório de</span><select class="f-quem"><option value="">Equipe toda (geral)</option>${pessoas.map(p => `<option value="${B.esc(p)}">${B.esc(p)}</option>`).join('')}</select></label>
      <p class="dica">Indicadores, gráficos por semana, por painel, defeitos, por técnico (e o dia a dia de cada um), semanas sem registro, fila de conserto e os registros. Abre na tela; dali imprime ou salva em PDF.</p>
      <div class="lista-escolha">${tipos.map(([k, t], i) => `<label class="escolha linha-flex"><input type="radio" name="per" value="${k}" ${k === 'semana' ? 'checked' : ''} style="width:18px;height:18px">
        <span class="cresce"><b>${t}</b><small>${B.dataBR(per[k].de, true)} a ${B.dataBR(per[k].ate, true)}</small></span></label>`).join('')}
        <label class="escolha linha-flex"><input type="radio" name="per" value="datas" style="width:18px;height:18px"> <span class="cresce"><b>Escolher as datas</b></span></label></div>
      <div class="grade g2 m1" style="margin-top:8px"><label class="campo"><span>De</span><input type="date" class="f-de" value="${per.mes.de}"></label>
        <label class="campo"><span>Até</span><input type="date" class="f-ate" value="${hoje}"></label></div>`,
    aoAbrir: el => el.querySelectorAll('.f-de,.f-ate').forEach(i => { i.onfocus = () => { el.querySelector('[value="datas"]').checked = true; }; }),
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Gerar relatório', cls: 'pri',
      validar: el => {
        if (el.querySelector('[name="per"]:checked').value !== 'datas') return true;
        const de = el.querySelector('.f-de').value, ate = el.querySelector('.f-ate').value;
        if (!de || !ate || ate < de) { B.toast('Confira as datas: "até" depois de "de".'); return false; }
        return true;
      },
      valor: el => {
        const k = el.querySelector('[name="per"]:checked').value;
        const tecnico = el.querySelector('.f-quem').value || null;
        if (k === 'datas') return { de: el.querySelector('.f-de').value, ate: el.querySelector('.f-ate').value, titulo: '', tecnico };
        return Object.assign({ titulo: tipos.find(t => t[0] === k)[1], tecnico }, per[k]);
      }
    }]
  });
  if (!res) return;
  abrirRelatorio(ctx, res);
  await ctx.D.registrar('relatorio', `gerou o relatório de manutenção ${res.tecnico ? 'de ' + res.tecnico : 'geral'} de ${B.dataBR(res.de, true)} a ${B.dataBR(res.ate, true)}`, null);
}
