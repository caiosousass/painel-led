/* Produção por pessoa — as duas tabelas que a Manutenção e o relatório usam:
 *  - tabelaPessoas: uma linha por técnico com trocados, reparados, cases, bancada, horas e dias com registro;
 *  - quadroPessoas: pessoas × dias (ou × semanas, no mês), o que cada um fez em cada dia; dia útil que já passou
 *    sem nenhum registro de quem é cobrado fica em vermelho.
 * Nada é somado entre coisas diferentes (módulo, case, bancada): cada uma tem a sua coluna ou a sua linha na célula.
 * Recebe o resultado de M.producaoPorPessoa. `link(nome)` diz se o nome abre a ficha do técnico. */
import { n } from './graficos.js';

const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ddmm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const pl = (q, um, varios) => (q === 1 ? um : varios);

/* O que tem numa célula, curto: "8 mód", "2 cases", "3 banc." (só o que não for zero) */
export function partes(t) {
  const out = [];
  if (t.modulos) out.push(n(t.modulos) + ' mód');
  if (t.cases) out.push(n(t.cases) + ' ' + pl(t.cases, 'case', 'cases'));
  if (t.gabinetes) out.push(n(t.gabinetes) + ' gab.');
  if (t.bancada) out.push(n(t.bancada) + ' banc.');
  else if (t.tarefas) out.push(t.tarefas + ' ' + pl(t.tarefas, 'tarefa', 'tarefas'));
  return out;
}
/* O mesmo, por extenso (dica ao passar o mouse) */
export function detalhe(t) {
  const out = [];
  if (t.trocados) out.push(n(t.trocados) + ' ' + pl(t.trocados, 'módulo trocado', 'módulos trocados'));
  if (t.reparados) out.push(n(t.reparados) + ' ' + pl(t.reparados, 'módulo reparado', 'módulos reparados'));
  if (t.cases) out.push(n(t.cases) + ' ' + pl(t.cases, 'case revisado/limpo', 'cases revisados/limpos'));
  if (t.gabinetes) out.push(n(t.gabinetes) + ' gabinete(s)');
  if (t.tarefas) out.push('bancada: ' + (t.bancada ? n(t.bancada) + ' peça(s) em ' : '') + t.tarefas + ' ' + pl(t.tarefas, 'tarefa', 'tarefas'));
  if (t.minutos) out.push(n(t.minutos / 60) + ' h');
  return out.join(', ') || 'nada registrado';
}

const nomeCel = (B, nome, link) => (link && link(nome) ? `<button class="link pp-abre" data-pessoa="${B.esc(nome)}">${B.esc(nome)}</button>` : B.esc(nome));
const zero = v => (v ? n(v) : '<span class="pp-z">—</span>');

/* Uma linha por técnico, mais a linha da equipe */
export function tabelaPessoas(ctx, q, { link } = {}) {
  const { B } = ctx;
  if (!q.pessoas.length) return '<p class="muted vazio" style="margin:0">Ninguém registrou manutenção nem bancada no período.</p>';
  const banc = t => (t.tarefas ? `${t.bancada ? n(t.bancada) + ' pç' : ''}<small>${t.bancada ? ' · ' : ''}${t.tarefas} ${pl(t.tarefas, 'tarefa', 'tarefas')}</small>` : '<span class="pp-z">—</span>');
  const dias = (t, eq) => `${t.dias}${t.faltas && !eq ? ` <span class="pp-falta">${t.faltas} sem registro</span>` : ''}`;   // na equipe, só os dias
  const linha = (rot, t, cls = '') => `<tr class="${cls}"><th>${rot}</th><td class="n">${zero(t.trocados)}</td><td class="n">${zero(t.reparados)}</td><td class="n">${zero(t.cases)}${t.gabinetes ? `<small> · ${n(t.gabinetes)} gab.</small>` : ''}</td>
    <td class="n">${banc(t)}</td><td class="n">${t.minutos ? n(t.minutos / 60) : '<span class="pp-z">—</span>'}</td><td class="n">${dias(t, cls === 'pp-eq')}</td></tr>`;
  return `<div class="pp-rola"><table class="pp-tab">
    <thead><tr><th>Técnico</th><th class="n">Módulos trocados</th><th class="n">Módulos reparados</th><th class="n">Cases</th><th class="n">Bancada</th><th class="n">Horas</th><th class="n">Dias com registro</th></tr></thead>
    <tbody>${q.pessoas.map(p => linha(nomeCel(B, p.nome, link) + (p.cobrado ? '' : ' <small class="pp-nc" title="Não está na lista de quem registra (Equipe: sem editar Manutenção / Bancada) — não conta falta">avulso</small>'), p.total)).join('')}</tbody>
    ${q.pessoas.length > 1 ? `<tfoot>${linha('Equipe', q.total, 'pp-eq')}</tfoot>` : ''}</table></div>`;
}

/* Pessoas × dias (semana) ou pessoas × semanas (mês). hoje: o que vem depois fica apagado. */
export function quadroPessoas(ctx, q, { hoje, link } = {}) {
  const { B, M } = ctx;
  if (!q.pessoas.length) return '';
  const cab = q.colunas.map(c => {
    if (q.porSemana) return `<th class="pp-c">${ddmm(c.de)}<br><small>a ${ddmm(c.ate)}</small></th>`;
    const ds = M.D.diaSemana(c.de);
    return `<th class="pp-c${ds === 0 || ds === 6 ? ' pp-fds' : ''}${c.de === hoje ? ' pp-hoje' : ''}">${DS[ds]}<br><small>${ddmm(c.de)}</small></th>`;
  }).join('');
  const quando = c => (q.porSemana ? 'semana de ' + ddmm(c.de) + ' a ' + ddmm(c.ate) : B.dataSemana(c.de));
  const cel = (t, c, quem) => {
    const ps = partes(t), futuro = hoje && c.de > hoje;
    const dica = `${quando(c)} — ${quem}: ${detalhe(t)}${t.faltas ? ` · ${t.faltas} dia${t.faltas === 1 ? '' : 's'} útil${t.faltas === 1 ? '' : 'eis'} sem registro` : ''}`;
    let cls = 'vazio', txt = '·';
    if (ps.length) { cls = 'tem'; txt = ps.join('<br>') + (q.porSemana && t.faltas ? `<br><b class="pp-falta">${t.faltas} sem reg.</b>` : ''); }
    else if (t.faltas) { cls = 'falta'; txt = q.porSemana ? `${t.faltas} dia${t.faltas === 1 ? '' : 's'}<br>sem registro` : 'sem<br>registro'; }
    else if (futuro) cls = 'fut';
    return `<td class="pp-cel ${cls}" title="${B.esc(dica)}">${txt}</td>`;
  };
  const tot = t => { const ps = partes(t); return `<td class="pp-cel pp-tot" title="${B.esc(detalhe(t))}">${ps.length ? ps.join('<br>') : '·'}</td>`; };
  return `<div class="pp-rola"><table class="pp-quadro">
    <thead><tr><th class="pp-n">Técnico</th>${cab}<th class="pp-c pp-tot">Total</th></tr></thead>
    <tbody>${q.pessoas.map(p => `<tr><th class="pp-n">${nomeCel(B, p.nome, link)}</th>${p.colunas.map((t, i) => cel(t, q.colunas[i], p.nome)).join('')}${tot(p.total)}</tr>`).join('')}</tbody>
    ${q.pessoas.length > 1 ? `<tfoot><tr><th class="pp-n">Equipe</th>${q.totalColunas.map((t, i) => { const ps = partes(t); return `<td class="pp-cel pp-tot" title="${B.esc(quando(q.colunas[i]) + ' — equipe: ' + detalhe(t))}">${ps.length ? ps.join('<br>') : '·'}</td>`; }).join('')}${tot(q.total)}</tr></tfoot>` : ''}
  </table></div>
  <p class="pp-leg">mód = módulos (trocados + reparados) · banc. = peças de bancada · passe o dedo/mouse na célula para o detalhe${q.pessoas.some(p => p.cobrado) ? ' · <b class="pp-falta">sem registro</b> = dia útil que já passou sem nada de quem registra' : ''}</p>`;
}
