/* Tela: Bancada (produção) — o técnico registra o que fez no galpão; o acompanhamento mostra o dia, a semana ou o
 * mês: os números comparados com o período anterior, a produção dia a dia por técnico, por técnico, por tipo de
 * trabalho, os dias sem registro e os registros. */
import { COR, colunas, barras, legenda, n } from './graficos.js';
import * as Tarefas from './tarefas.js';

let tipoSel = 'cabo_montado';
let escala = 'semana';   // 'dia' | 'semana' | 'mes'
let ref = null;          // a data do período mostrado (null = hoje)
const NOME_ESC = { dia: 'Dia', semana: 'Semana', mes: 'Mês' };
const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const CORES_PESSOA = [COR.azul, COR.laranja, COR.agua, COR.violeta, '#c2417a', '#8a6d1f'];
const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

function acompanhamento(ctx, { de, ate }) {
  const { B, M } = ctx;
  const hoje = ctx.hoje(), todas = ctx.est.producao || [];
  const doPer = (a, b) => todas.filter(e => e.data >= a && e.data <= b);
  const res = M.resumoProducao(doPer(de, ate));
  const titulo = escala === 'dia' ? B.dataSemana(de) + (de === hoje ? ' (hoje)' : '')
    : escala === 'semana' ? `Semana de ${B.dataBR(de)} a ${B.dataBR(ate)}${de <= hoje && hoje <= ate ? ' (esta)' : ''}`
    : MESES_L[+de.slice(5, 7) - 1] + ' de ' + de.slice(0, 4);
  const naoPassa = de > hoje || (escala === 'dia' ? de === hoje : ate >= hoje);
  // com o que comparar: o dia útil anterior; semana/mês em andamento, o mesmo trecho do anterior
  let antP, rotAnt;
  if (escala === 'dia') {
    let d = M.D.mais(de, -1);
    while ([0, 6].includes(M.D.diaSemana(d))) d = M.D.mais(d, -1);
    antP = { de: d, ate: d }; rotAnt = 'vs ' + B.dataSemana(d);
  } else {
    const p = M.periodoVista(escala, M.deslocarVista(escala, de, -1)), qual = escala === 'semana' ? 'da semana anterior' : 'do mês anterior';
    if (de <= hoje && hoje <= ate) { const fim = M.D.mais(p.de, M.D.dif(de, hoje)); antP = { de: p.de, ate: fim > p.ate ? p.ate : fim }; rotAnt = 'vs o mesmo trecho ' + qual; }
    else { antP = p; rotAnt = 'vs ' + (escala === 'semana' ? 'a semana anterior' : 'o mês anterior'); }
  }
  const ant = M.resumoProducao(doPer(antP.de, antP.ate));
  const comp = (v, a) => { const d = v - a; return `<div class="sub ${d > 0 ? 'verde' : d < 0 ? 'vermelho' : ''}">${d === 0 ? '= ' : d > 0 ? '▲ ' + n(d) + ' ' : '▼ ' + n(-d) + ' '}${rotAnt} (${n(a)})</div>`; };
  const dias = new Set(doPer(de, ate).map(e => e.data)).size;
  const stats = `<div class="stats">
    <div class="stat"><div class="rot">Peças</div><b>${n(res.pecas)}</b>${comp(res.pecas, ant.pecas)}</div>
    <div class="stat"><div class="rot">Tarefas</div><b>${n(res.registros)}</b>${comp(res.registros, ant.registros)}</div>
    <div class="stat"><div class="rot">Horas</div><b>${res.minutos ? n(res.minutos / 60) : '—'}</b><div class="sub">${dias} dia${dias === 1 ? '' : 's'} com registro</div></div>
    <div class="stat"><div class="rot">Quem registrou</div><b>${res.porPessoa.size}</b><div class="sub">técnico${res.porPessoa.size === 1 ? '' : 's'}</div></div></div>`;
  // produção dia a dia por técnico
  const pe = M.producaoBancada(todas, { de, ate });
  const vis = pe.pessoas.slice(0, CORES_PESSOA.length), outros = pe.pessoas.slice(CORES_PESSOA.length);
  const series = vis.map((p, i) => ({ nome: p, cor: CORES_PESSOA[i], valores: pe.dias.map(d => d.porPessoa.get(p) || 0) }))
    .concat(outros.length ? [{ nome: 'Outros', cor: '#9ca3af', valores: pe.dias.map(d => outros.reduce((a, p) => a + (d.porPessoa.get(p) || 0), 0)) }] : []);
  const rot = pe.dias.map(d => (escala === 'semana' ? DS[M.D.diaSemana(d.data)] + ' ' + d.data.slice(8, 10) : String(+d.data.slice(8, 10))));
  const producao = escala === 'dia' ? '' : `<section class="mn-sec"><h3>Produção da bancada <small>peças por dia, por técnico</small></h3>
    ${pe.total ? legenda(series) + `<div class="g-quadro">${colunas({ rotulos: rot, series, dicas: pe.dias.map(d => B.dataSemana(d.data)), apagadas: pe.dias.map(d => d.data > hoje), altura: 190, largura: 720 })}</div>`
      : '<p class="muted" style="margin:0">Nenhuma peça registrada no período.</p>'}</section>`;
  // por técnico e por tipo
  const pp = [...res.porPessoa.entries()].sort((a, b) => b[1].pecas - a[1].pecas || b[1].registros - a[1].registros);
  const tt = [...res.porTipo.entries()].sort((a, b) => b[1].registros - a[1].registros);
  const porTecTipo = res.registros ? `<div class="mn-duas">
    <section class="mn-sec"><h3>Por técnico <small>peças</small></h3><div class="g-quadro">${barras({ linhas: pp.map(([p, v]) => ({ rotulo: p, valores: [v.pecas], extra: v.registros + ' tarefa' + (v.registros === 1 ? '' : 's') + (v.minutos ? ' · ' + n(v.minutos / 60) + ' h' : '') })), series: [{ nome: 'Peças', cor: COR.agua }], largura: 420, rotuloLarg: 110, extraLarg: 110 })}</div></section>
    <section class="mn-sec"><h3>Por tipo de trabalho <small>tarefas</small></h3><div class="g-quadro">${barras({ linhas: tt.map(([t, v]) => ({ rotulo: ctx.TIPOS_PRODUCAO[t] || t, valores: [v.registros], extra: v.pecas ? n(v.pecas) + ' pç' : '' })), series: [{ nome: 'Tarefas', cor: COR.violeta }], largura: 420, rotuloLarg: 170, extraLarg: 60 })}</div></section>
  </div>` : '';
  // dias sem registro
  let cobertura = '';
  if (escala !== 'dia') {
    const cel = pe.dias.map(d => {
      const ds = M.D.diaSemana(d.data), util = ds >= 1 && ds <= 5, futuro = d.data > hoje;
      const cls = futuro ? 'fut' : d.registros ? 'tem' : util && d.data < hoje ? 'falta' : 'vazio';
      return `<span class="mn-dia ${cls}" title="${B.esc(B.dataSemana(d.data))}: ${d.registros} registro(s)">${escala === 'semana' ? DS[ds] + ' ' : ''}${+d.data.slice(8, 10)}</span>`;
    }).join('');
    const faltam = pe.dias.filter(d => { const ds = M.D.diaSemana(d.data); return ds >= 1 && ds <= 5 && d.data < hoje && !d.registros; }).length;
    cobertura = `<section class="mn-sec"><h3>Registro dia a dia ${faltam ? `<span class="pill vermelho">${faltam} dia${faltam === 1 ? '' : 's'} útil${faltam === 1 ? '' : 'eis'} sem registro</span>` : pe.dias.some(d => d.data < hoje) ? '<span class="pill verde">todos os dias úteis com registro</span>' : ''}</h3>
      <div class="mn-dias">${cel}</div></section>`;
  }
  return { titulo, naoPassa, html: stats + producao + porTecTipo + cobertura };
}

export function render(ctx) {
  const { B, M } = ctx;
  const { de, ate } = M.periodoVista(escala, ref || ctx.hoje());
  const ac = acompanhamento(ctx, { de, ate });
  const entradas = ctx.est.producao.filter(e => e.data >= de && e.data <= ate).sort((a, b) => (b.data + (b.criado_em || '')).localeCompare(a.data + (a.criado_em || '')));
  const res = M.resumoProducao(entradas);
  const porDia = M.agrupar(entradas, 'data');
  return `
  <div class="cab"><div><h1>Bancada</h1><div class="sub">O que foi feito no galpão: cabos, módulos, cases, testes, limpeza — por dia, semana e mês.</div></div></div>

  ${ctx.pode('bancada') ? `<div class="card"><h2>Registrar trabalho</h2>
    <div class="chips" style="margin-bottom:12px">${Object.entries(ctx.TIPOS_PRODUCAO).map(([k, v]) => `<button class="chip ${k === tipoSel ? 'on' : ''}" data-tipo="${k}">${B.esc(v)}</button>`).join('')}</div>
    <div class="grade g3 m1">
      <label class="campo"><span>Item (opcional)</span><button class="btn f-item" data-item="" style="justify-content:flex-start">Escolher item…</button></label>
      <label class="campo"><span>Quantidade</span><input inputmode="decimal" class="f-q" data-k="b-q" placeholder="Ex.: 12"></label>
      <label class="campo"><span>Tempo (min, opcional)</span><input inputmode="numeric" class="f-min" data-k="b-m" placeholder="Ex.: 90"></label>
    </div>
    <label class="campo" style="margin-top:10px"><span>O que foi feito</span><input class="f-d" data-k="b-d" placeholder="Ex.: crimpei 12 cabos RJ45 de 20 m"></label>
    <div class="grade g2 m1" style="margin-top:10px"><label class="campo"><span>Data</span><input type="date" class="f-data" value="${ctx.hoje()}"></label>
      <div class="campo"><span>&nbsp;</span><button class="btn pri grande salvar">${B.ico('check')} Registrar</button></div></div>
  </div>
` : ''}
  ${Tarefas.cartaoHtml(ctx, { areas: ['bancada', 'teste', 'galpao'], titulo: 'Tarefas da bancada' })}
  <div class="card mn-acomp"><h2>${B.esc(ac.titulo)}
    <span class="dir"><span class="abas mn-esc">${['dia', 'semana', 'mes'].map(k => `<button data-esc="${k}" class="${escala === k ? 'on' : ''}">${NOME_ESC[k]}</button>`).join('')}</span>
      <button class="btn sm vista-nav" data-d="-1" title="Anterior">‹</button>${ac.naoPassa ? '' : '<button class="btn sm vista-nav" data-d="1" title="Próximo">›</button>'}
      ${ref && ref !== ctx.hoje() ? '<button class="btn sm vista-hoje">Hoje</button>' : ''}</span></h2>
    ${ac.html}
    <section class="mn-sec"><h3>Registros <small>${entradas.length}</small></h3>
    ${entradas.length ? [...porDia.entries()].map(([d, es]) => `<h3 class="ck-cat" style="margin:12px 0 4px">${B.dataSemana(d)}</h3>${es.map(e => `
      <div class="linha-flex" style="padding:8px 0;border-bottom:1px solid var(--line)" data-e="${B.esc(e.id)}">
        <span class="cresce"><b>${B.esc(ctx.TIPOS_PRODUCAO[e.tipo] || e.tipo)}</b>${e.item ? ' · ' + B.esc(ctx.nomeItem(e.item)) : ''}${e.qtd ? ' · <b>' + B.num(e.qtd) + '</b>' : ''}
          <br><span class="peq muted">${B.esc(e.descricao || '')}</span> <span class="peq mut2">— ${B.esc(e.tecnico || '')}${e.minutos ? ' · ' + e.minutos + ' min' : ''}</span></span>
        ${ctx.admin() || (e.tecnico === ctx.quem() && ctx.pode('bancada')) ? `<button class="icon-btn sm apagar" title="Apagar">${B.ico('trash')}</button>` : ''}
      </div>`).join('')}`).join('') : '<p class="muted" style="margin:0">Nada registrado no período.</p>'}
    </section>
  </div>`;
}

export function ligar(el, ctx) {
  const { B } = ctx;
  Tarefas.ligarCartao(el, ctx);
  el.querySelectorAll('[data-tipo]').forEach(b => { b.onclick = () => { tipoSel = b.dataset.tipo; el.querySelectorAll('[data-tipo]').forEach(x => x.classList.toggle('on', x === b)); }; });
  el.querySelectorAll('[data-esc]').forEach(b => { b.onclick = () => { escala = b.dataset.esc; ctx.atualizar(); }; });
  el.querySelectorAll('.vista-nav').forEach(b => { b.onclick = () => { ref = ctx.M.deslocarVista(escala, ref || ctx.hoje(), +b.dataset.d); if (ref > ctx.hoje()) ref = null; ctx.atualizar(); }; });
  const vh = el.querySelector('.vista-hoje');
  if (vh) vh.onclick = () => { ref = null; ctx.atualizar(); };
  const fi = el.querySelector('.f-item');
  if (fi) fi.onclick = async () => {
    const id = await B.escolherItem(ctx.est.catalogo, { titulo: 'Item trabalhado', categorias: ctx.CATEGORIAS });
    if (!id) return;
    fi.dataset.item = id;
    fi.textContent = ctx.nomeItem(id);
  };
  const sv = el.querySelector('.salvar');
  if (sv) sv.onclick = async () => {
    const desc = el.querySelector('.f-d').value.trim();
    const qtd = B.lerNum(el.querySelector('.f-q').value);
    if (!desc && !qtd) { el.querySelector('.f-d').classList.add('erro'); return B.toast('Escreva o que foi feito.'); }
    const e = {
      id: ctx.novoId(), data: el.querySelector('.f-data').value || ctx.hoje(), tecnico: ctx.quem(), tipo: tipoSel,
      item: fi.dataset.item || null, qtd: qtd || null, minutos: B.lerNum(el.querySelector('.f-min').value), descricao: desc, criado_em: ctx.agora()
    };
    await ctx.D.salvar('producao', e, { silencioso: true });
    await ctx.D.registrar('bancada', `registrou na bancada: ${ctx.TIPOS_PRODUCAO[tipoSel]}${qtd ? ' (' + qtd + ')' : ''}${desc ? ' — ' + desc : ''}`, e.id);
    B.toast('Registrado.');
    ctx.atualizar();
  };
  el.querySelectorAll('[data-e] .apagar').forEach(b => {
    b.onclick = async () => {
      const id = b.closest('[data-e]').dataset.e;
      if (!(await B.confirmar('Apagar registro?', 'Some da produção da semana.', { sim: 'Apagar', perigo: true }))) return;
      await ctx.D.excluir('producao', id, { silencioso: true });
      ctx.atualizar();
    };
  });
}
