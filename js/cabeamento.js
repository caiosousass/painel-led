/* Projetech · Cabeamento — as contas do cabeamento de uma sala e o projeto técnico (Painel de LED).
 *
 * 1) As contas (as telas lado a lado, esquerda → direita):
 *    - sinal: cada porta pega linhas inteiras (colunas na vertical, fileiras na horizontal) até o limite
 *      de pixels (e de gabinetes, se houver), repartidas por igual (9 colunas, até 4 por porta → 3, 3, 3) —
 *      a mesma conta do cabeamento do pixel map do Projetech Calculator; se nem uma linha cabe, a tela vira
 *      faixas iguais no sentido da linha; "encher a porta" = uma corrente só, cortada a cada N gabinetes;
 *    - AC: cada bloco de porta é um circuito de powercon (dividido se passar do limite por circuito); a
 *      régua Steck/Powercon junta circuitos até o limite dela; as réguas da sala vão para os racks;
 *    - controladoras (MCTRL660, Taurus) por tela.
 * 2) As folhas do projeto técnico no modelo da Projetech (Syngenta, OS 32465): AC (réguas e rack de
 *    energia) e Sinal (controladoras e processadora) — primitivas em mm → svg() ou pdf().
 *
 * Puro: não toca DOM, rede nem relógio. */

const num = v => {
  if (v == null || v === '') return 0;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/* ============================================================
 * Contas
 * ============================================================ */

/* Por tela. inicio: canto onde o cabo começa · sentido: auto | vertical | horizontal · serpentina ·
 * portas: 'colunas' (linhas inteiras, padrão) | 'cheia' (enche a porta, quebra a linha) · px_porta ·
 * max_gab_porta · kw_circuito (o "limite por cabo": 3 kW — pedido do Caio, 08/12/2026; antes 4,4 e, antes disso, 3,5) ·
 * kw_regua (7,04 kW = 32 A × 220 V; pedido do Caio, 08/12/2026 — antes 7,5) · reguas_rack (0 = até encher as saídas do rack) · rack · controladora ·
 * backup (2 cabos por porta) · bkp_mesma (a reserva nas saídas que sobram da mesma CVT/controladora, em vez da BKP) */
export const PROJETO_PADRAO = {
  inicio: 'inf-esq', sentido: 'auto', serpentina: true, portas: 'colunas', px_porta: 0, max_gab_porta: 0,
  backup: false, bkp_mesma: false, kw_circuito: 3, kw_regua: 7.04, reguas_rack: 0, rack: 'rack-9', processadora: '', controladora: 'auto'
};
export const RACKS = { 'rack-5': 5, 'rack-9': 9, 'rack-12': 12 };
/* Quantas réguas cabem num rack: todas as saídas dele — a 10ª régua abre o 2º rack de 9 (pedido do Caio,
 * 07/12/2026: "pode forçar até as 9 saídas do rack"); quem divide é dividir(), por igual (15 réguas → 8 + 7,
 * 24 → 8 + 8 + 8). Um número escrito no projeto ("Réguas por rack") vale, até as saídas do rack. */
export function reguasPorRack(valor, tipo) {
  const saidas = RACKS[tipo] || 9, v = Math.round(num(valor));
  return v >= 1 ? Math.min(v, saidas) : saidas;
}
export const CONTROLADORAS = {
  'send-660': { nome: 'MCTRL660', portas: 4, px: 2300000 },
  'taurus-tb60': { nome: 'Taurus TB60', portas: 4, px: 2300000 },
  'taurus-tb1': { nome: 'Taurus TB1', portas: 1, px: 650000 },
  // extensores de fibra da série H: perto da tela, recebem a fibra da processadora e soltam as portas de rede
  'cvt10': { nome: 'CVT10', portas: 10, px: 6500000, fibra: true },
  'cvt4k-s': { nome: 'CVT4K-S', portas: 16, px: 8847360, fibra: true }
};
/* Como a equipe chama cada aparelho, numerado por família dentro da sala: Sending card 1, 2… (MCTRL660);
 * Taurus 1, 2…; CVT 1, 2…. As saídas de cada um são sempre 1 a 4 (1 a 10 na CVT10…). */
export const FAMILIA_CTRL = { 'send-660': 'Sending card', 'taurus-tb60': 'Taurus', 'taurus-tb1': 'Taurus', 'cvt10': 'CVT', 'cvt4k-s': 'CVT' };
export const nomeCtrl = c => (FAMILIA_CTRL[c.tipo] || 'Controladora') + ' ' + (c.nf || c.n) + (c.bkp ? ' BKP' : '');
/* Reserva na mesma CVT: a saída i (0…) da controladora c leva a reserva de qual principal ("1B") — ou '' */
export function reservaNaSaida(c, i) {
  const r = ((c && c.reservas) || []).find(x => x.k === i);
  return r ? (c.saidas.indexOf(r.p) + 1) + 'B' : '';
}
/* Cada porta de painel da sala → a sending card e a saída dela: "chave da porta" → { c, p } (p = 1…4) */
export function saidasDaSala(ps) {
  const m = new Map();
  for (const c of (ps && ps.processamento && ps.processamento.ctrls) || []) c.saidas.forEach((q, k) => { if (q) m.set(q.chave, { c, p: k + 1 }); });
  return m;
}
/* Da sala: racks repartidos na sala inteira ou por tela, a processadora e as folhas (auto | separadas | juntas) */
export const SALA_PADRAO = { racks: 'sala', processadora: '', folhas: 'auto', folha: 'a3' };
export const SEM_PROCESSADORA = 'nenhuma';
/* as escolhas de processadora da sala ([valor, texto]); a escrita à mão antes continua aparecendo */
export function opcoesProcessadora(atual) {
  const hs = ['H2', 'H5', 'H9', 'H15'], a = String(atual || '');
  return [['', '— sem modelo —']].concat(hs.map(h => [h, 'Novastar ' + h]), [[SEM_PROCESSADORA, 'Nenhuma (sem processadora)']])
    .concat(a && a !== SEM_PROCESSADORA && !hs.includes(a) ? [[a, a + ' (escrita antes)']] : []);
}

export function configTela(cfg) { return Object.assign({}, PROJETO_PADRAO, cfg || {}); }

/* n itens em k grupos o mais iguais possível, na ordem: 70 em 12 → 6,6,…,6,5,5 */
export function dividir(n, k) {
  k = Math.max(1, k);
  const base = Math.floor(n / k), extra = n % k, out = [];
  for (let i = 0; i < k; i++) out.push(base + (i < extra ? 1 : 0));
  return out;
}

/* As "linhas" que o cabo percorre numa faixa da tela: colunas (vertical) ou fileiras (horizontal), na ordem
 * a partir do canto de início. faixa = [a, b): o trecho de cada linha (fileiras a..b-1 de cada coluna, na
 * vertical). celulas(li, j): os gabinetes da linha li no sentido do cabo; j = posição da linha dentro da
 * porta (com serpentina a 1ª sai do canto e a 2ª volta). Linha 0 = de cima; coluna 0 = esquerda. */
function percurso(C, L, sentido, inicio, serp, faixa) {
  const daDireita = /dir$/.test(inicio), deBaixo = /^inf/.test(inicio);
  const volta = j => serp !== false && j % 2 === 1;
  if (sentido === 'horizontal') {
    const [a, b] = faixa || [0, C];
    const ordem = Array.from({ length: L }, (_, i) => (deBaixo ? L - 1 - i : i));
    return {
      n: L, tam: b - a,
      celulas: (li, j) => {
        const r = ordem[li], praEsq = daDireita !== volta(j);
        return Array.from({ length: b - a }, (_, k) => [praEsq ? b - 1 - k : a + k, r]);
      }
    };
  }
  const [a, b] = faixa || [0, L];
  const ordem = Array.from({ length: C }, (_, i) => (daDireita ? C - 1 - i : i));
  return {
    n: C, tam: b - a,
    celulas: (li, j) => {
      const c = ordem[li], sobe = deBaixo !== volta(j);
      return Array.from({ length: b - a }, (_, k) => [c, sobe ? b - 1 - k : a + k]);
    }
  };
}

/* gabinetes que cabem numa porta: pelo limite de pixels e, se houver, pelo de gabinetes */
function cabeNaPorta(pxGab, pxPorta, maxGab, total) {
  let cabe = pxGab > 0 && pxPorta > 0 ? Math.floor(pxPorta / pxGab) : total;
  if (maxGab > 0) cabe = Math.min(cabe || maxGab, maxGab);
  return Math.max(1, cabe || 1);
}

/* Linhas inteiras por porta num sentido: blocos repartidos por igual; se nem uma linha cabe, faixas iguais */
function opcaoSentido(sentido, C, L, cabe) {
  const n = sentido === 'horizontal' ? L : C, tam = sentido === 'horizontal' ? C : L;
  if (tam <= cabe) {
    const cap = Math.min(Math.floor(cabe / tam), n);
    const blocos = dividir(n, Math.ceil(n / cap));
    return { sentido, faixas: [tam], blocos, portas: blocos.length, igual: blocos.every(x => x === blocos[0]) };
  }
  const faixas = dividir(tam, Math.ceil(tam / cabe));
  return { sentido, faixas, blocos: Array(n).fill(1), portas: n * faixas.length, igual: faixas.every(x => x === faixas[0]), excede: true };
}

/* Sentido "auto": o que usa menos portas; empatou, o que reparte por igual; empatou de novo, vertical.
 * (Foyer 4 × 3 m: vertical 3, 3, 2 colunas × horizontal 2, 2, 2 fileiras → horizontal, como no desenho.) */
export function escolherSentido(cfgSentido, C, L, cabe) {
  const v = opcaoSentido('vertical', C, L, cabe), h = opcaoSentido('horizontal', C, L, cabe);
  if (cfgSentido === 'vertical') return v;
  if (cfgSentido === 'horizontal') return h;
  // no automático, a tela inteira em faixas (linha que não cabe na porta) só entra se não tiver outro jeito
  const ops = [v, h].filter(o => !o.excede);
  return (ops.length ? ops : [v, h]).sort((a, b) => a.portas - b.portas || (b.igual - a.igual) || (a.sentido === 'vertical' ? -1 : 1))[0];
}

/* As portas desenhadas à mão no editor (cfg.portas_manual): [[ [coluna, linha], … ], …] na ordem do cabo.
 * Lista vazia = desenho à mão sem nenhuma porta ainda ("Limpar"); null/ausente = automático.
 * Fora da tela ou gabinete repetido = o desenho não serve mais (a tela mudou de tamanho) → null. */
export function portasManuais(m, C, L) {
  if (!Array.isArray(m)) return null;
  const vistos = new Set(), out = [];
  for (const cam of m) {
    if (!Array.isArray(cam)) return null;
    const p = [];
    for (const q of cam) {
      const c = Math.round(num(q && q[0])), r = Math.round(num(q && q[1]));
      if (!Array.isArray(q) || !(c >= 0 && c < C && r >= 0 && r < L)) return null;
      const k = c + ',' + r;
      if (vistos.has(k)) return null;
      vistos.add(k); p.push([c, r]);
    }
    if (p.length) out.push(p);
  }
  return out;
}

/* ============================================================
 * Placas misturadas: a mesma tela com até 4 modelos de placa do mesmo pixel — NT 0,5 × 0,5 com NT 0,5 × 1, os 3
 * lotes de NT (Flexível, Reto e Quina) numa tela de 45 m… (pedidos do Caio, 07/12/2026: "a resolução do painel é a
 * mesma, porém os modelos de placa são diferentes"; "quero usar 3 lotes diferentes de painéis"). A grade é a da
 * placa MAIS BAIXA ("fileira fina"); uma placa mais alta ocupa k fileiras dela na mesma coluna. Cada coluna é a
 * sequência das placas de cima para baixo, uma letra por placa: 'a' = o modelo da tela, 'b', 'c', 'd' = os outros,
 * na ordem (tela.mistura = { paineis: ['<b>', '<c>'], colunas: ['aaaabbb', …] }). Qualquer placa vai em qualquer
 * lugar. K = { a: kA, b: kB, … }: quantas fileiras finas cada modelo ocupa.
 * ============================================================ */
export const LETRAS = 'abcd';

/* Os modelos misturam? Todos com a mesma largura e o mesmo pixel (na largura e por metro de altura) e a altura de
 * cada um múltipla da do mais baixo (até 8 vezes). Devolve a fileira fina (u, em m; px_a dela, pelo 1º modelo) e
 * quantas fileiras finas cada um ocupa (k, na ordem). */
export function misturaDeModelos(ms) {
  if (!Array.isArray(ms) || ms.length < 2 || ms.length > LETRAS.length || ms.some(m => !m)) return null;
  const A = ms[0], larg = m => num(m.larg_m) || 0.5, alt = m => num(m.alt_m) || 0.5, dens = m => num(m.px_a) / alt(m);
  const pxl = num(A.px_l), d0 = dens(A);   // d = pixels por metro de altura
  if (!(pxl > 0) || !(d0 > 0)) return null;
  if (ms.some(m => Math.abs(larg(m) - larg(A)) > 1e-6 || num(m.px_l) !== pxl || Math.abs(dens(m) - d0) > d0 * 0.005)) return null;
  const u = Math.min(...ms.map(alt)), ks = ms.map(m => alt(m) / u);
  if (ks.some(k => Math.abs(k - Math.round(k)) > 1e-6 || Math.round(k) > 8)) return null;
  const k = ks.map(Math.round);
  return { u, k, px_a: Math.round(num(A.px_a) / k[0]) };
}
/* dois modelos: a fileira fina e as fileiras de cada um ({ u, kA, kB, px_a }) ou null */
export function misturaCompativel(A, B) {
  const r = misturaDeModelos([A, B]);
  return r && { u: r.u, kA: r.k[0], kB: r.k[1], px_a: r.px_a };
}
/* K dos modelos de uma mistura ({ a: dados, b: dados, … }); null se eles não misturam */
export function fileirasDosModelos(modelos) {
  const ls = [...LETRAS].filter(l => modelos && modelos[l]);
  const r = misturaDeModelos(ls.map(l => modelos[l]));
  if (!r) return null;
  const K = {};
  ls.forEach((l, i) => { K[l] = r.k[i]; });
  return K;
}
/* o modelo de menos fileiras (ele enche as sobras); no empate, o da tela ou o primeiro */
const maisBaixo = K => Object.keys(K).reduce((m, l) => (K[l] < K[m] ? l : m), 'a' in K ? 'a' : Object.keys(K)[0]);

/* a coluna enchida com um modelo (de baixo para cima); o que sobra em cima vai com a placa mais baixa */
export function colunaCheia(L, K, m = 'a') {
  const k = K[m] || 1, n = Math.floor(L / k), menor = maisBaixo(K);
  return blocosDaColuna(menor.repeat(Math.floor((L - n * k) / (K[menor] || 1))) + m.repeat(n), K);
}
function blocosDaColuna(s, K) {
  let r = 0;
  return [...s].map(m => { const b = { m, k: K[m] || 1, r0: r }; r += b.k; return b; });
}
export const textoDaColuna = bs => bs.map(b => b.m).join('');

/* as placas de cada coluna (de cima para baixo): [{ m, k, r0 }]. Coluna sem desenho, ou que não fecha a altura
 * (a tela mudou de tamanho), fica com o modelo da tela. */
export function colunasDaMistura(colunas, C, L, K) {
  const letras = new RegExp('^[' + Object.keys(K).join('') + ']+$');
  const out = [];
  for (let c = 0; c < C; c++) {
    const s = Array.isArray(colunas) && typeof colunas[c] === 'string' ? colunas[c] : '';
    const bs = letras.test(s) ? blocosDaColuna(s, K) : null;
    out.push(bs && bs.reduce((a, b) => a + b.k, 0) === L ? bs : colunaCheia(L, K, 'a'));
  }
  return out;
}

/* Põe uma placa do modelo m na fileira fina r da coluna (o toque do editor). Mais baixa que a tocada: a tocada vira
 * placas do pincel (a sobra, se houver, vai em cima com a mais baixa); mais alta: junta as vizinhas — primeiro na
 * altura em que as grandes se empilham a partir do chão, depois para baixo, depois para cima. Devolve a coluna
 * nova (a mesma, se já era) ou null se não cabe ali. */
export function pintarPlaca(bs, r, m, K, L) {
  const i = bs.findIndex(b => r >= b.r0 && r < b.r0 + b.k);
  if (i < 0 || !K[m]) return null;
  const alvo = bs[i], kM = K[m];
  if (alvo.m === m) return bs;
  let s;
  if (kM <= alvo.k) {
    const n = Math.floor(alvo.k / kM), menor = maisBaixo(K);
    s = textoDaColuna(bs.slice(0, i)) + menor.repeat(alvo.k - n * kM) + m.repeat(n) + textoDaColuna(bs.slice(i + 1));
  } else {
    const borda = new Set([0, ...bs.map(b => b.r0 + b.k)]);
    const ok = a => a >= 0 && a + kM <= L && borda.has(a) && borda.has(a + kM);
    const cands = [];
    for (let a = r; a > r - kM; a--) if (ok(a)) cands.push(a);
    const a = cands.find(x => (L - x - kM) % kM === 0) ?? cands[0];
    if (a == null) return null;
    s = textoDaColuna(bs.filter(b => b.r0 + b.k <= a)) + m + textoDaColuna(bs.filter(b => b.r0 >= a + kM));
  }
  return blocosDaColuna(s, K);
}

/* Tira o modelo da letra l da mistura: as placas dele voltam para o modelo da tela ('a'; se a altura não fecha,
 * para o mais baixo que fecha) e as letras de depois andam uma para trás (tirar o 'b' de a/b/c: o 'c' vira 'b').
 * Coluna que não fecha fica vazia (volta inteira para o modelo da tela). K = o da mistura antes de tirar. */
export function tirarModelo(colunas, l, K) {
  if (l === 'a' || !K || !K[l]) return (colunas || []).slice();
  const ficam = ['a', ...Object.keys(K).filter(x => x !== 'a' && x !== l).sort((p, q) => K[p] - K[q])].filter(x => K[x]);
  const anda = x => (x > l ? LETRAS[LETRAS.indexOf(x) - 1] : x);
  return (colunas || []).map(s => {
    if (typeof s !== 'string') return '';
    let out = '', vao = 0;
    const fecha = () => {
      if (!vao) return true;
      const x = ficam.find(y => vao % K[y] === 0);
      if (!x) return false;
      out += anda(x).repeat(vao / K[x]); vao = 0;
      return true;
    };
    for (const ch of s) {
      if (ch === l) { vao += K[l]; continue; }
      if (!fecha()) return '';
      out += anda(ch);
    }
    return fecha() ? out : '';
  });
}

/* a placa que cobre a fileira fina r da coluna c ({ r0, k, m }); sem mistura, a própria célula */
export function gabineteEm(pl, c, r) {
  const col = pl && pl.mistura && pl.mistura.colunas[c];
  if (col) for (const b of col) if (r >= b.r0 && r < b.r0 + b.k) return b;
  return { r0: r, k: 1, m: 'a' };
}
/* o modelo (dados do painel) de uma placa da tela */
export const modeloDaPlaca = (pl, b) => (pl && pl.mistura ? pl.mistura.modelos[b.m] || pl.mistura.modelos.a : pl && pl.painel) || {};

/* réguas (juntam circuitos vizinhos até o limite de consumo) e os racks da tela sozinha */
function reguasERacks(circuitos, cfg) {
  const limR = Math.max(0.1, num(cfg.kw_regua) || PROJETO_PADRAO.kw_regua) * 1000;
  const maiorCirc = circuitos.reduce((m, c) => Math.max(m, c.w), 0);
  const porRegua = maiorCirc ? Math.max(1, Math.floor(limR / maiorCirc)) : circuitos.length;
  const nReguas = circuitos.length ? Math.ceil(circuitos.length / porRegua) : 0;
  const reguas = [];
  let c0 = 0;
  if (nReguas) for (const qtd of dividir(circuitos.length, nReguas)) {
    const cs = circuitos.slice(c0, c0 + qtd), cels = cs.flatMap(c => c.caminho);
    const xs = cels.map(([c]) => c), ys = cels.map(([, r]) => r);
    cs.forEach(c => { c.regua = reguas.length + 1; });
    reguas.push({
      n: reguas.length + 1, circuitos: cs.map(c => c.n), w: cs.reduce((s, c) => s + c.w, 0), gabinetes: cels.length,
      col_ini: Math.min(...xs), col_fim: Math.max(...xs), lin_ini: Math.min(...ys), lin_fim: Math.max(...ys),
      colunas: Math.max(...xs) - Math.min(...xs) + 1, rack: 0
    });
    c0 += qtd;
  }
  // racks da tela sozinha (na sala, planoSala reparte as réguas de todas as telas)
  const porRack = reguasPorRack(cfg.reguas_rack, RACKS[cfg.rack] ? cfg.rack : 'rack-9');
  const racks = [];
  let r0 = 0;
  for (const qtd of dividir(nReguas, Math.ceil(nReguas / porRack))) {
    if (!qtd) continue;
    const rs = reguas.slice(r0, r0 + qtd);
    rs.forEach(r => { r.rack = racks.length + 1; });
    racks.push({ n: racks.length + 1, tipo: RACKS[cfg.rack] ? cfg.rack : 'rack-9', reguas: rs.map(r => r.n), w: rs.reduce((s, r) => s + r.w, 0) });
    r0 += qtd;
  }
  return { reguas, racks, limR };
}

/* O plano de uma tela com placas misturadas. t.painel = o da grade fina (px_a e alt_m da fileira fina);
 * t.mistura = { colunas: [[{ m, k, r0 }]], modelos: { a, b, … } }. O cabo corre sempre na vertical (as fileiras das
 * colunas não se alinham); cada placa entra uma vez na corrente e o ponto dela é a fileira fina de BAIXO (a bolinha
 * e o caminho ficam no canto de baixo, como nas outras). Portas e circuitos cortam só entre placas. */
function planoTelaMisto(t) {
  const C = Math.round(num(t.colunas)), L = Math.round(num(t.linhas));
  if (!(C > 0 && L > 0)) return null;
  const mx = t.mistura, modelos = mx.modelos, A = modelos.a || {}, cols = mx.colunas;
  const p = t.painel || {};
  const cfg = configTela(t.cfg);
  const pxCel = num(p.px_l) * num(p.px_a);
  const pxPorta = num(cfg.px_porta) || num(p.px_porta) || 650000;
  const cabe = cabeNaPorta(pxCel, pxPorta, 0, C * L);   // fileiras finas por porta, pelos pixels
  const cheia = cfg.portas === 'cheia';
  const serp = cfg.serpentina !== false;
  const dono = cols.map(col => { const a = []; col.forEach((b, i) => { for (let j = 0; j < b.k; j++) a[b.r0 + j] = i; }); return a; });
  const placa = ([c, r]) => cols[c][dono[c][r]];
  const mod = b => modelos[b.m] || A;
  const pxB = b => b.k * pxCel, wB = b => num(mod(b).w_max);
  const vistos = new Set();
  // as placas de uma sequência de células finas, na ordem, cada uma uma vez só na tela inteira
  const corrente = cels => {
    const out = [];
    for (const q of cels) {
      const b = placa(q), a = [q[0], b.r0 + b.k - 1], k = a[0] + ',' + a[1];
      if (!vistos.has(k)) { vistos.add(k); out.push(a); }
    }
    return out;
  };
  const op = escolherSentido('vertical', C, L, cabe);
  const deBaixo = /^inf/.test(cfg.inicio);
  const faixas = [];
  let feito = 0;
  for (const tam of cheia ? [L] : op.faixas) { faixas.push(deBaixo ? [L - feito - tam, L - feito] : [feito, feito + tam]); feito += tam; }

  let portas = [];
  const manual = portasManuais(cfg.portas_manual, C, L);
  if (manual) manual.forEach(cam => portas.push({ caminho: corrente(cam), manual: true }));
  else for (const fx of faixas) {
    const pc = percurso(C, L, 'vertical', cfg.inicio, serp, fx);
    if (cheia) {
      const tudo = [];
      for (let li = 0; li < pc.n; li++) tudo.push(...pc.celulas(li, li));
      let cur = null, px = 0;
      for (const q of corrente(tudo)) {
        const pq = pxB(placa(q));
        if (!cur || px + pq > pxPorta) { cur = []; px = 0; portas.push({ caminho: cur }); }
        cur.push(q); px += pq;
      }
    } else {
      let li0 = 0;
      for (const nl of op.blocos) {
        const cels = [];
        for (let j = 0; j < nl; j++) cels.push(...pc.celulas(li0 + j, j));
        portas.push({ linhas: nl, caminho: corrente(cels) });
        li0 += nl;
      }
    }
  }
  portas = portas.filter(pt => pt.caminho.length);
  portas.forEach((pt, i) => {
    pt.n = i + 1; pt.gabinetes = pt.caminho.length;
    pt.pixels = pt.caminho.reduce((s, q) => s + pxB(placa(q)), 0);
    pt.cols = [...new Set(pt.caminho.map(([c]) => c))];
  });

  // ---- circuitos: cada porta é um circuito — sobe e desce como o cabo de sinal, sejam quais forem as placas (pedido
  // do Caio, 07/12/2026: "pode fazer o cabeamento subindo e descendo independente dos modelos estarem misturados");
  // passando do limite do cabo (3 kW), divide em colunas inteiras. O máximo de placas por circuito do modelo
  // (NT 0,5 × 1: 3) não vale aqui: cortava a coluna no meio (3 grandes | 1 + 2 | 2) ----
  const limW = Math.max(0.1, num(cfg.kw_circuito) || PROJETO_PADRAO.kw_circuito) * 1000;
  const parte = b => {   // quanto do circuito a placa ocupa (pelo consumo dela: 1 / quantas cabem num circuito)
    const w = wB(b), n = w > 0 ? Math.floor(limW / w) : Infinity;
    return Number.isFinite(n) ? 1 / Math.max(1, n) : 0;
  };
  const carga = cam => cam.reduce((s, q) => s + parte(placa(q)), 0);
  const cabeNum = cam => carga(cam) <= 1 + 1e-9;
  // Pedaços seguidos, o mínimo de circuitos (só quando uma coluna sozinha passa do consumo): com o mesmo número de
  // placas em cada (como numa tela de um modelo só) quando dá; senão, o consumo mais por igual.
  const cortar = cam => {
    if (cabeNum(cam)) return [cam];
    const encher = wMax => {   // enche cada circuito até o limite (e até wMax watts)
      const out = [];
      let cur = null, s = 0, w = 0;
      for (const q of cam) {
        const b = placa(q), x = parte(b), wq = wB(b);
        if (!cur || s + x > 1 + 1e-9 || w + wq > wMax + 1e-6) { cur = []; s = 0; w = 0; out.push(cur); }
        cur.push(q); s += x; w += wq;
      }
      return out;
    };
    const n = encher(Infinity).length;
    let a = 0;
    const iguais = dividir(cam.length, n).map(q => cam.slice(a, a += q));
    if (iguais.every(cabeNum)) return iguais;
    let lo = Math.max(...cam.map(q => wB(placa(q)))), hi = cam.reduce((s, q) => s + wB(placa(q)), 0);
    if (encher(lo).length <= n) return encher(lo);
    for (let i = 0; i < 40 && hi - lo > 0.01; i++) { const mid = (lo + hi) / 2; if (encher(mid).length <= n) hi = mid; else lo = mid; }
    return encher(hi);
  };
  const circuitos = [];
  for (const pt of portas) {
    let pedacos;
    if (cabeNum(pt.caminho)) pedacos = [pt.caminho];
    else if (!pt.manual && !cheia) {
      // linhas inteiras: as colunas da porta, na ordem do cabo, juntas até o limite
      const porCol = [];
      for (const q of pt.caminho) { const u = porCol[porCol.length - 1]; if (u && u.c === q[0]) u.cam.push(q); else porCol.push({ c: q[0], cam: [q] }); }
      const maior = Math.max(...porCol.map(x => carga(x.cam)));
      if (maior <= 1 + 1e-9 && maior > 0) {
        const por = Math.max(1, Math.floor((1 + 1e-9) / maior));
        let a = 0;
        pedacos = dividir(porCol.length, Math.ceil(porCol.length / por)).map(q => porCol.slice(a, a += q).flatMap(x => x.cam));
      } else pedacos = cortar(pt.caminho);
    } else pedacos = cortar(pt.caminho);
    for (const cam of pedacos) circuitos.push({ n: circuitos.length + 1, porta: pt.n, gabinetes: cam.length, w: cam.reduce((s, q) => s + wB(placa(q)), 0), caminho: cam });
  }
  const { reguas, racks, limR } = reguasERacks(circuitos, cfg);

  const todas = cols.flatMap(col => col);
  const n = {};   // placas de cada modelo
  for (const l of Object.keys(modelos)) n[l] = 0;
  for (const b of todas) n[b.m] = (n[b.m] || 0) + 1;
  const soma = k => Object.keys(n).reduce((s, l) => s + n[l] * num((modelos[l] || {})[k]), 0);
  const casesDe = (q, m) => (q && num(m.por_case) ? Math.ceil(q / num(m.por_case)) : 0);
  const wTotal = todas.reduce((s, b) => s + wB(b), 0);
  const maiorBloco = cheia || manual ? 0 : Math.max(...op.blocos);
  const usados = portas.reduce((a, pt) => a + pt.caminho.length, 0);
  return {
    colunas: C, linhas: L, gabinetes: todas.length,
    largura_m: +(C * (num(p.larg_m) || 0.5)).toFixed(3), altura_m: +(L * (num(p.alt_m) || 0.5)).toFixed(3),
    px_l: num(p.px_l), px_a: num(p.px_a), cfg,
    mistura: { colunas: cols, modelos, K: fileirasDosModelos(modelos), n },
    totais: {
      gabinetes: todas.length, pixels: C * L * pxCel, potencia_max_w: soma('w_max'), potencia_med_w: soma('w_med'),
      peso_kg: +soma('kg').toFixed(1), cases: Object.keys(n).reduce((s, l) => s + casesDe(n[l], modelos[l] || {}), 0)
    },
    dados: {
      modo: manual ? 'manual' : cheia ? 'cheia' : 'colunas', sentido: manual ? 'manual' : 'vertical', faixas: manual ? 0 : faixas.length,
      coluna_excede: !manual && !!op.excede && !cheia, manual: !!manual,
      manual_invalido: !manual && Array.isArray(cfg.portas_manual),
      sem_porta: todas.length - usados, portas_excedem: portas.filter(pt => pt.pixels > pxPorta).length,
      linhas_por_porta: maiorBloco, cols_por_porta: cheia ? 0 : maiorBloco,
      gab_por_porta: Math.max(0, ...portas.map(pt => pt.gabinetes)),
      px_porta: pxPorta, cabe, portas, cabos: portas.length * (cfg.backup ? 2 : 1)
    },
    energia: {
      w_gab: todas.length ? wTotal / todas.length : 0, w_coluna: Math.max(0, ...cols.map(col => col.reduce((s, b) => s + wB(b), 0))),
      limite_w: limR, limite_circuito_w: limW, max_gab_circuito: Math.max(0, ...circuitos.map(c => c.gabinetes)), circuitos, reguas, racks, w_total: wTotal
    }
  };
}

/* O plano de UMA tela: t = { colunas, linhas, painel: { px_l, px_a, w_max, px_porta, por_circuito }, cfg }
 * (com t.mistura: placas misturadas, planoTelaMisto) */
export function planoTela(t) {
  if (t && t.mistura && Array.isArray(t.mistura.colunas) && t.mistura.modelos) return planoTelaMisto(t);
  const C = Math.round(num(t.colunas)), L = Math.round(num(t.linhas));
  if (!(C > 0 && L > 0)) return null;
  const p = t.painel || {};
  const cfg = configTela(t.cfg);
  const pxGab = num(p.px_l) * num(p.px_a);
  const pxPorta = num(cfg.px_porta) || num(p.px_porta) || 650000;
  const cabe = cabeNaPorta(pxGab, pxPorta, num(cfg.max_gab_porta), C * L);
  const cheia = cfg.portas === 'cheia';
  const serp = cfg.serpentina !== false;
  const op = cheia ? { sentido: cfg.sentido === 'horizontal' ? 'horizontal' : 'vertical', faixas: [cfg.sentido === 'horizontal' ? C : L] }
    : escolherSentido(cfg.sentido, C, L, cabe);
  const sentido = op.sentido;
  const deBaixo = /^inf/.test(cfg.inicio), daDireita = /dir$/.test(cfg.inicio);

  // as faixas (normalmente uma só, a tela inteira); a 1ª é a do lado onde o cabo começa
  const tamLinha = sentido === 'horizontal' ? C : L;
  const doFim = sentido === 'vertical' ? deBaixo : daDireita;
  const faixas = [];
  let feito = 0;
  for (const tam of op.faixas) {
    faixas.push(doFim ? [tamLinha - feito - tam, tamLinha - feito] : [feito, feito + tam]);
    feito += tam;
  }

  const portas = [], blocosLinhas = [];
  const manual = portasManuais(cfg.portas_manual, C, L);
  if (manual) manual.forEach(cam => portas.push({ n: portas.length + 1, gabinetes: cam.length, pixels: cam.length * pxGab, caminho: cam, manual: true }));
  else for (const fx of faixas) {
    const pc = percurso(C, L, sentido, cfg.inicio, serp, fx);
    if (cheia) {
      const tudo = [];
      for (let li = 0; li < pc.n; li++) tudo.push(...pc.celulas(li, li));
      for (let i = 0; i < tudo.length; i += cabe) {
        const caminho = tudo.slice(i, i + cabe);
        portas.push({ n: portas.length + 1, gabinetes: caminho.length, pixels: caminho.length * pxGab, caminho });
      }
      blocosLinhas.push({ pc, li0: 0, n: pc.n, global: true, porta: portas.length });
    } else {
      let li0 = 0;
      for (const nl of op.blocos) {
        const caminho = [];
        for (let j = 0; j < nl; j++) caminho.push(...pc.celulas(li0 + j, j));
        portas.push({ n: portas.length + 1, linhas: nl, gabinetes: caminho.length, pixels: caminho.length * pxGab, caminho });
        blocosLinhas.push({ pc, li0, n: nl, porta: portas.length });
        li0 += nl;
      }
    }
  }
  portas.forEach(pt => { pt.cols = [...new Set(pt.caminho.map(([c]) => c))]; });

  // ---- circuitos de energia: cada bloco de porta é um circuito, dividido se passar do limite ----
  const wGab = num(p.w_max);
  const limW = Math.max(0.1, num(cfg.kw_circuito) || PROJETO_PADRAO.kw_circuito) * 1000;
  const limGab = num(p.por_circuito) > 0 ? num(p.por_circuito) : Infinity;
  const maxGab = Math.max(1, Math.min(limGab, wGab ? Math.floor(limW / wGab) : Infinity));
  const circuitos = [];
  if (manual) for (const pt of portas) {
    let a = 0;
    for (const q of dividir(pt.caminho.length, Math.ceil(pt.caminho.length / maxGab))) {
      const cam = pt.caminho.slice(a, a + q);
      circuitos.push({ n: circuitos.length + 1, porta: pt.n, gabinetes: cam.length, w: cam.length * wGab, caminho: cam });
      a += q;
    }
  }
  for (const b of blocosLinhas) {
    const { pc } = b;
    const linhaDe = j => pc.celulas(b.li0 + j, b.global ? b.li0 + j : j);
    const todo = [];
    for (let j = 0; j < b.n; j++) todo.push(...linhaDe(j));
    let pedacos;
    if (todo.length <= maxGab) pedacos = [todo];
    else {
      // o máximo de placas do modelo (NT 0,5 × 1: 3, da L'Oréal — 1 tronco por coluna) não corta a linha no meio:
      // painel de 4 m = 1 coluna de 4 placas por circuito. Só o consumo (o limite do cabo) corta uma linha.
      const porW = wGab ? Math.floor(limW / wGab) : Infinity;
      const linhasPor = Math.max(Math.floor(maxGab / pc.tam), porW >= pc.tam ? 1 : 0);
      pedacos = [];
      if (linhasPor >= 1) {
        let a = 0;
        for (const nl of dividir(b.n, Math.ceil(b.n / linhasPor))) {
          const cam = [];
          for (let j = 0; j < nl; j++) cam.push(...pc.celulas(b.li0 + a + j, j));
          pedacos.push(cam); a += nl;
        }
      } else {
        let a = 0;
        for (const q of dividir(todo.length, Math.ceil(todo.length / maxGab))) { pedacos.push(todo.slice(a, a + q)); a += q; }
      }
    }
    for (const cam of pedacos) circuitos.push({ n: circuitos.length + 1, porta: b.porta, gabinetes: cam.length, w: cam.length * wGab, caminho: cam });
  }

  // ---- réguas (juntam circuitos vizinhos até o limite de consumo) e racks ----
  const { reguas, racks, limR } = reguasERacks(circuitos, cfg);

  const maiorBloco = cheia || manual ? 0 : Math.max(...op.blocos);
  const usados = portas.reduce((a, pt) => a + pt.caminho.length, 0);
  return {
    colunas: C, linhas: L, gabinetes: C * L,
    largura_m: +(C * (num(p.larg_m) || 0.5)).toFixed(3), altura_m: +(L * (num(p.alt_m) || 0.5)).toFixed(3),
    px_l: num(p.px_l), px_a: num(p.px_a), cfg,
    dados: {
      modo: manual ? 'manual' : cheia ? 'cheia' : 'colunas', sentido: manual ? 'manual' : sentido, faixas: manual ? 0 : faixas.length,
      coluna_excede: !manual && !!op.excede && !cheia, manual: !!manual,
      manual_invalido: !manual && Array.isArray(cfg.portas_manual),
      sem_porta: C * L - usados, portas_excedem: portas.filter(pt => pt.pixels > pxPorta).length,
      linhas_por_porta: maiorBloco, cols_por_porta: cheia ? 0 : sentido === 'vertical' ? maiorBloco : C,
      gab_por_porta: manual ? Math.max(0, ...portas.map(pt => pt.gabinetes)) : cheia ? cabe : maiorBloco * (faixas.length > 1 ? Math.max(...op.faixas) : tamLinha),
      px_porta: pxPorta, cabe, portas, cabos: portas.length * (cfg.backup ? 2 : 1)
    },
    energia: { w_gab: wGab, w_coluna: L * wGab, limite_w: limR, limite_circuito_w: limW, max_gab_circuito: maxGab, circuitos, reguas, racks, w_total: C * L * wGab }
  };
}

/* Quantas controladoras a tela pede: cabe nas portas E nos pixels de cada uma */
export function controladorasDaTela(cfg, portas, pixels) {
  if (!portas) return { item: null, qtd: 0 };
  const c = cfg && cfg.controladora;
  if (c === 'nenhuma') return { item: null, qtd: 0 };
  const id = CONTROLADORAS[c] ? c : 'send-660';
  const k = CONTROLADORAS[id];
  return { item: id, qtd: Math.max(Math.ceil(portas / k.portas), Math.ceil((pixels || 0) / k.px)) };
}

/* Texto da prancha: o padrão, ou o que a pessoa escreveu por cima (projeto.textos[chave]; vazio = padrão) */
export function textoDe(ps, chave, padrao) {
  const t = ps.cfg && ps.cfg.textos && ps.cfg.textos[chave];
  return t != null && String(t).trim() !== '' ? String(t) : padrao;
}
// a alça de um texto editável (caixa em volta da linha de texto)
function alvoTexto(alvos, ps, chave, nome, padrao, x, yb, size, bold, align) {
  if (!alvos) return;
  const mm = size * MM_PT, valor = textoDe(ps, chave, padrao), w = Math.max(larguraTexto(valor, size, bold), 6 * mm);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  alvos.push({ tipo: 'texto', chave, nome, padrao, valor, x: x0 - mm * 0.2, y: yb - mm * 0.85, w: w + mm * 0.4, h: mm * 1.15 });
}

/* a chave de lugar de uma controladora na prancha: a automática pela tela e 1ª porta dela (o id muda quando outra
 * tela ganha uma); a que a pessoa montou, pelo id */
export function chaveCtrl(ps, c) {
  if (c.bkp && c.de) return chaveCtrl(ps, c.de) + ':bkp';
  const s0 = c.saidas.find(Boolean), t0 = s0 && ps.telas[s0.ti];
  return !c.manual && s0 ? 'ctrl:' + ((t0 && t0.tela && t0.tela.id) || s0.ti) + ':' + s0.n : 'ctrl:' + c.id;
}
/* Quando a sugestão automática vira montagem da pessoa (ids novos), os lugares arrastados vão junto */
export function layoutRenomeado(ps, novo, layout) {
  const ren = new Map();
  for (const c of ps.processamento.ctrls) if (!c.manual) {
    ren.set(chaveCtrl(ps, c), 'ctrl:' + novo(c.id));
    ren.set('txt:rotulo:' + chaveCtrl(ps, c), 'txt:rotulo:ctrl:' + novo(c.id));
    ren.set(chaveCtrl(ps, c) + ':bkp', 'ctrl:' + novo(c.id) + ':bkp');
    ren.set('txt:rotulo:' + chaveCtrl(ps, c) + ':bkp', 'txt:rotulo:ctrl:' + novo(c.id) + ':bkp');
  }
  const out = {};
  for (const [folha, lay] of Object.entries(layout || {})) {
    out[folha] = {};
    for (const [k, v] of Object.entries(lay || {})) out[folha][ren.get(k) || k] = v;
  }
  return out;
}
export function textosRenomeados(ps, novo, textos) {
  const ren = new Map();
  for (const c of ps.processamento.ctrls) if (!c.manual) {
    ren.set('rotulo:' + chaveCtrl(ps, c), 'rotulo:ctrl:' + novo(c.id));
    ren.set('rotulo:' + chaveCtrl(ps, c) + ':bkp', 'rotulo:ctrl:' + novo(c.id) + ':bkp');
  }
  const out = {};
  for (const [k, v] of Object.entries(textos || {})) out[ren.get(k) || k] = v;
  return out;
}

/* Aparelho que ganhou id novo (rack automático que virou da pessoa): o lugar arrastado, o rótulo arrastado e o
 * texto escrito por cima vão junto. ren = Map('rack:auto-k1' → 'rack:<id novo>') */
export function chavesRenomeadas(ren, layout, textos) {
  const r = k => ren.get(k) || (k.startsWith('txt:rotulo:') && ren.has(k.slice(11)) ? 'txt:rotulo:' + ren.get(k.slice(11)) : k);
  const lay = {}, tx = {};
  for (const [f, L] of Object.entries(layout || {})) { lay[f] = {}; for (const [k, v] of Object.entries(L || {})) lay[f][r(k)] = v; }
  for (const [k, v] of Object.entries(textos || {})) tx[k.startsWith('rotulo:') && ren.has(k.slice(7)) ? 'rotulo:' + ren.get(k.slice(7)) : k] = v;
  return { layout: lay, textos: tx };
}

/* a chave de um circuito na sala: "<id da tela>:<número do circuito>" */
export const chaveCircuito = (it, n) => String((it.tela && it.tela.id) || it.nome || "tela") + ":" + n;

/* O projeto da SALA: telas = [{ tela, nome, colunas, linhas, painel, cfg, estimativa? }] na ordem da folha.
 * estimativa ({ gabinetes, pixels, portas, circuitos }) = tela sem desenho (m², nº de gabinetes).
 * As réguas de todas as telas vão para os racks da sala (Syngenta, Plenária: 8 réguas → 2 racks de 4). */
export function planoSala(telas, sala) {
  const sc = Object.assign({}, SALA_PADRAO, sala || {});
  // processadora 'nenhuma': tirada na prancha (sem ela, 2+ telas desenhariam a caixa genérica)
  const semProc = sc.processadora === SEM_PROCESSADORA;
  if (semProc) sc.processadora = '';
  const out = [];
  // com processadora série H na sala, a controladora automática é o CVT (a H manda pela fibra; sem sending card):
  // CVT10 até 8 cabos, CVT4K-S acima (regra da equipe, 06/12/2026)
  const comH = !!modeloProcessadora(sc.processadora);
  for (const t of telas || []) {
    const p = t.painel || {};
    const cfg = configTela(t.cfg);
    const pl = planoTela(t);
    const e = t.estimativa || {};
    const gab = pl ? pl.gabinetes : num(e.gabinetes);
    if (!gab) continue;
    // placas misturadas: as contas vêm de cada placa (peso, consumo e cases de cada modelo)
    const g = pl && pl.totais ? Object.assign({}, pl.totais, { largura_m: pl.largura_m, altura_m: pl.altura_m }) : {
      gabinetes: gab, pixels: pl ? gab * pl.px_l * pl.px_a : num(e.pixels),
      potencia_max_w: gab * num(p.w_max), potencia_med_w: gab * num(p.w_med), peso_kg: +(gab * num(p.kg)).toFixed(1),
      cases: num(p.por_case) ? Math.ceil(gab / num(p.por_case)) : 0,
      largura_m: pl ? pl.largura_m : 0, altura_m: pl ? pl.altura_m : 0
    };
    const mx = pl && pl.mistura;
    const modelos = mx ? [...new Set(Object.keys(mx.n).filter(l => mx.n[l]).map(l => (mx.modelos[l] || {}).modelo).filter(Boolean))] : [p.modelo].filter(Boolean);
    let portas, circuitos, reguas;
    if (pl) { portas = pl.dados.portas.length; circuitos = pl.energia.circuitos.length; reguas = pl.energia.reguas.length; }
    else {
      portas = num(e.portas);
      // sem desenho: circuitos pelo máximo de gabinetes do painel ou pelo consumo, até o limite por cabo desta sala
      const porCirc = num(p.por_circuito) || (num(p.w_max) ? Math.max(1, Math.floor((num(cfg.kw_circuito) || PROJETO_PADRAO.kw_circuito) * 1000 / num(p.w_max))) : 0);
      circuitos = porCirc ? Math.ceil(gab / porCirc) : num(e.circuitos);
      reguas = g.potencia_max_w ? Math.ceil(g.potencia_max_w / ((num(cfg.kw_regua) || PROJETO_PADRAO.kw_regua) * 1000)) : 0;
    }
    // reserva na mesma CVT: cada CVT leva os 2 cabos de cada porta (o "até 8 cabos" conta os dois)
    const cabosCvt = portas * (cfg.backup && cfg.bkp_mesma ? 2 : 1);
    if (comH && !CONTROLADORAS[cfg.controladora] && cfg.controladora !== 'nenhuma') cfg.controladora = cabosCvt <= 8 ? 'cvt10' : 'cvt4k-s';
    out.push({ tela: t.tela || t, nome: t.nome || '', painel: p, modelos, cat: t.cat || null, cfg, pl, g, portas, cabos_dados: portas * (cfg.backup ? 2 : 1), circuitos, reguas, ctrl: controladorasDaTela(cfg, portas, g.pixels) });
  }
  // ---- energia da sala: réguas (uma régua pode pegar circuitos de mais de uma tela) e racks ----
  // sc.energia (do editor) = { reguas: [{ id, circuitos: ['<tela>:<n>', …], rack: '<id do rack>' }], racks: [{ id, tipo }] }
  // O que o editor não diz (circuito sem régua, régua sem rack) o sistema completa sozinho.
  const t0 = out[0];
  const tipo = RACKS[sc.rack] ? sc.rack : t0 && RACKS[t0.cfg.rack] ? t0.cfg.rack : 'rack-9';
  const porRack = reguasPorRack(num(sc.reguas_rack) || (t0 ? num(t0.cfg.reguas_rack) : 0), tipo);
  const circs = new Map();
  out.forEach((it, ti) => { if (it.pl) for (const c of it.pl.energia.circuitos) circs.set(chaveCircuito(it, c.n), { ti, n: c.n, w: c.w, gabinetes: c.gabinetes }); });
  const man = sc.energia && Array.isArray(sc.energia.reguas) ? sc.energia : null;
  const reguasSala = [], usados = new Set();
  if (man) for (const r of man.reguas) {
    const cs = (Array.isArray(r.circuitos) ? r.circuitos : []).filter(k => circs.has(k) && !usados.has(k));
    cs.forEach(k => usados.add(k));
    reguasSala.push({ id: String(r.id || 'r' + (reguasSala.length + 1)), circuitos: cs, rackId: r.rack || null, manual: true });
  }
  out.forEach((it, ti) => {
    if (!it.pl) {   // sem desenho: as réguas estimadas pela potência
      for (let k = 0; k < it.reguas; k++) reguasSala.push({ id: `est-${ti}-${k + 1}`, circuitos: [], tela: ti, estimada: true });
      return;
    }
    if (!man) {     // automático: as réguas que a própria tela montou
      for (const r of it.pl.energia.reguas) reguasSala.push({ id: `auto-${ti}-${r.n}`, circuitos: r.circuitos.map(n => chaveCircuito(it, n)), auto: true });
      return;
    }
    // com o editor: os circuitos que ficaram sem régua vão para réguas novas (até o limite da régua)
    const sobra = it.pl.energia.circuitos.filter(c => !usados.has(chaveCircuito(it, c.n)));
    if (!sobra.length) return;
    const limR = Math.max(0.1, num(it.cfg.kw_regua) || PROJETO_PADRAO.kw_regua) * 1000, maior = Math.max(...sobra.map(c => c.w));
    const por = maior ? Math.max(1, Math.floor(limR / maior)) : sobra.length;
    let a = 0;
    for (const q of dividir(sobra.length, Math.ceil(sobra.length / por))) {
      reguasSala.push({ id: `sobra-${ti}-${a}`, circuitos: sobra.slice(a, a + q).map(c => chaveCircuito(it, c.n)), auto: true });
      a += q;
    }
  });
  // a régua conta para a tela do 1º circuito dela (é assim que a lista soma as réguas); vazia não conta
  const vivas = reguasSala.filter(r => r.estimada || r.circuitos.length);
  vivas.forEach((r, i) => {
    r.n = i + 1;
    if (!r.estimada) r.tela = circs.get(r.circuitos[0]).ti;
    r.refs = r.circuitos.map(k => ({ ti: circs.get(k).ti, n: circs.get(k).n }));
    r.w = r.circuitos.reduce((s, k) => s + circs.get(k).w, 0);
    r.gabinetes = r.circuitos.reduce((s, k) => s + circs.get(k).gabinetes, 0);
  });
  const locais = new Map();
  for (const r of vivas) { const k = (locais.get(r.tela) || 0) + 1; locais.set(r.tela, k); r.local = k; }
  out.forEach((it, ti) => { it.reguas = locais.get(ti) || 0; });
  const ref = r => ({ tela: r.tela, n: r.local, rg: r.n, id: r.id });

  // racks: os que o editor fixou e, para o resto, a divisão automática (sala inteira ou por tela)
  const racks = [];
  const fixos = man && Array.isArray(man.racks) ? man.racks.filter(k => k && k.id) : [];
  for (const k of fixos) {
    const rs = vivas.filter(r => r.rackId === k.id);
    racks.push({ id: String(k.id), tipo: RACKS[k.tipo] ? k.tipo : tipo, reguas: rs.map(ref), manual: true });
  }
  const livres = vivas.filter(r => !fixos.some(k => k.id === r.rackId));
  if (sc.racks === 'tela') {
    out.forEach((it, ti) => {
      const rs = livres.filter(r => r.tela === ti);
      const tp = RACKS[it.cfg.rack] ? it.cfg.rack : 'rack-9', pr = reguasPorRack(it.cfg.reguas_rack, tp);
      let a = 0;
      if (rs.length) for (const q of dividir(rs.length, Math.ceil(rs.length / pr))) {
        racks.push({ id: `auto-k${racks.length + 1}`, tipo: tp, reguas: rs.slice(a, a + q).map(ref), auto: true });
        a += q;
      }
    });
  } else if (livres.length) {
    let a = 0;
    for (const q of dividir(livres.length, Math.ceil(livres.length / porRack))) {
      racks.push({ id: `auto-k${racks.length + 1}`, tipo, reguas: livres.slice(a, a + q).map(ref), auto: true });
      a += q;
    }
  }
  racks.forEach((k, i) => {
    k.n = i + 1;
    k.w = k.reguas.reduce((s, q) => s + vivas[q.rg - 1].w, 0);
    k.reguas.forEach(q => { vivas[q.rg - 1].rack = k.n; });
  });
  // ---- processamento: cada porta numa saída de controladora; as controladoras vão para a processadora ----
  // sc.processamento (do editor) = { ctrls: [{ id, tipo }], ligacoes: { '<tela>:<porta>': { ctrl: '<id>', saida: 1… } } }
  // Porta sem ligação vai para as controladoras automáticas da tela dela: tantas quantas a tela precisa (cada
  // uma até as saídas ou os pixels dela acabarem: 12 portas de 592 mil px → 3 por MCTRL660 → 4 controladoras)
  // e as portas repartidas POR IGUAL entre elas — 45 portas em 3 CVT4K-S = 15 + 15 + 15, não 16 + 16 + 13:
  // cada controladora fica com a mesma largura de imagem e os EDIDs saem iguais (pedido do Caio). Não dando
  // conta exata, as primeiras levam uma porta a mais (44 → 15 + 15 + 14).
  const portasSala = [], porPorta = new Map();
  out.forEach((it, ti) => {
    if (it.pl) for (const p of it.pl.dados.portas) portasSala.push({ chave: chaveCircuito(it, p.n), ti, n: p.n, px: p.pixels });
    else for (let k = 0; k < it.portas; k++) portasSala.push({ chave: `est-${ti}-${k + 1}`, ti, n: k + 1, px: it.portas ? it.g.pixels / it.portas : 0, estimada: true });
  });
  portasSala.forEach(p => porPorta.set(p.chave, p));
  const proc = sc.processamento && Array.isArray(sc.processamento.ctrls) ? sc.processamento : null;
  const ctrls = [], ligadas = new Set(), soltas = [];
  if (proc) {
    for (const c of proc.ctrls) if (c && c.id) ctrls.push({ id: String(c.id), tipo: CONTROLADORAS[c.tipo] ? c.tipo : 'send-660', saidas: [], manual: true, sugerida: !!c.sugerida });
    for (const [chave, l] of Object.entries(proc.ligacoes || {})) {
      const p = porPorta.get(chave);
      if (p && l && l.solta) { if (!ligadas.has(chave)) { ligadas.add(chave); soltas.push(p); } continue; }
      const c = l && ctrls.find(x => x.id === l.ctrl);
      if (!p || !c || ligadas.has(chave)) continue;
      const cap = CONTROLADORAS[c.tipo].portas;
      let k = Math.round(num(l.saida)) - 1;
      if (!(k >= 0 && k < cap) || c.saidas[k]) { k = -1; for (let j = 0; j < cap; j++) if (!c.saidas[j]) { k = j; break; } }
      if (k < 0) continue;                       // controladora cheia: a porta vai para a automática
      c.saidas[k] = p; ligadas.add(chave);
    }
  }
  out.forEach((it, ti) => {
    const resto = portasSala.filter(p => p.ti === ti && !ligadas.has(p.chave));
    const tipoC = it.cfg.controladora === 'nenhuma' ? null : CONTROLADORAS[it.cfg.controladora] ? it.cfg.controladora : 'send-660';
    if (!resto.length || !tipoC) return;
    const C = CONTROLADORAS[tipoC], pxDe = g => g.reduce((s, p) => s + p.px, 0);
    // reserva na mesma controladora: cada porta ocupa 2 saídas (a principal e a reserva). Os pixels não dobram: a
    // reserva liga no fim da mesma corrente (as mesmas receiving cards), a carga da controladora é a mesma
    const x = it.cfg.backup && it.cfg.bkp_mesma ? 2 : 1;
    const cheias = [];   // enchendo uma por uma: é o mínimo de controladoras
    for (const p of resto) {
      const cur = cheias[cheias.length - 1];
      if (!cur || (cur.length + 1) * x > C.portas || (cur.length && pxDe(cur) + p.px > C.px)) cheias.push([p]);
      else cur.push(p);
    }
    let a = 0;
    const iguais = dividir(resto.length, cheias.length).map(q => resto.slice(a, a += q));
    // a mesma quantidade de controladoras, por igual (se alguma passasse dos pixels, fica como enchia)
    const grupos = iguais.every(g => g.length < 2 || pxDe(g) <= C.px) ? iguais : cheias;
    for (const g of grupos) ctrls.push({ id: `auto-c-${ti}-${ctrls.length + 1}`, tipo: tipoC, saidas: g, auto: true });
  });
  const porFamilia = {};
  ctrls.forEach((c, i) => {
    c.n = i + 1;
    const fam = FAMILIA_CTRL[c.tipo] || c.tipo;
    c.nf = porFamilia[fam] = (porFamilia[fam] || 0) + 1;
    const ps_ = c.saidas.filter(Boolean);
    c.px = ps_.reduce((s, p) => s + p.px, 0);
    c.usadas = ps_.length;
    c.tela = ps_.length ? ps_[0].ti : (out.length ? 0 : null);   // a lista conta a controladora na tela da 1ª porta dela
  });
  // redundância (tela com "2 por porta"): cada controladora ganha a gêmea de reserva — o mesmo aparelho, as
  // mesmas saídas (16 principais num CVT → 16 reservas no CVT BKP); o cabo dela entra pelo fim da corrente (1B…).
  // "Reserva na mesma CVT" (pouca CVT no galpão): as reservas vão nas saídas que sobram da própria controladora,
  // depois das principais (CVT10 com 4 portas: saídas 1–4 principais, 5–8 as reservas 1B–4B) — c.reservas =
  // [{ k: saída (0…), p: a porta }]; os pixels não mudam (a reserva repete a corrente). Sem saídas livres para
  // todas, vão para a gêmea, como no padrão.
  const bkps = [];
  for (const c of ctrls) {
    const C = CONTROLADORAS[c.tipo];
    c.reservas = [];
    const mesmas = c.saidas.filter(p => p && out[p.ti] && out[p.ti].cfg.backup && out[p.ti].cfg.bkp_mesma);
    if (mesmas.length) {
      const livres = [];
      for (let j = 0; j < C.portas; j++) if (!c.saidas[j]) livres.push(j);
      if (livres.length >= mesmas.length) {
        c.reservas = mesmas.map((p, i) => ({ k: livres[i], p }));
        c.usadas += mesmas.length;
      }
    }
    const naMesma = new Set(c.reservas.map(r => r.p));
    const saidas = c.saidas.map(p => (p && out[p.ti] && out[p.ti].cfg.backup && !naMesma.has(p) ? p : null));
    const usadas = saidas.filter(Boolean);
    if (!usadas.length) continue;
    for (const p of usadas) if (out[p.ti].cfg.bkp_mesma) out[p.ti].bkp_nao_coube = true;   // o aviso na tela
    bkps.push({ id: c.id + ':bkp', tipo: c.tipo, saidas, bkp: true, de: c, n: c.n, nf: c.nf, usadas: usadas.length,
      px: usadas.reduce((s_, p) => s_ + p.px, 0), tela: c.tela, manual: c.manual });
  }
  const todas = ctrls.concat(bkps);
  // por tela (é assim que a lista soma as controladoras): quantas de cada tipo (as de reserva também)
  out.forEach((it, ti) => {
    const mine = todas.filter(c => c.tela === ti), por = {};
    mine.forEach(c => { por[c.tipo] = (por[c.tipo] || 0) + 1; });
    it.ctrls = por;
    const tipos = Object.keys(por);
    it.ctrl = { item: tipos.length ? tipos[0] : null, qtd: mine.length };
  });
  const ctrl = {};
  for (const c of todas) ctrl[c.tipo] = (ctrl[c.tipo] || 0) + 1;
  const soma = k => out.reduce((s, it) => s + it[k], 0);
  return {
    cfg: sc, telas: out, racks, reguasSala: vivas, controladoras: ctrl, energia_manual: !!man, sem_proc: semProc,
    processamento: { ctrls, bkps, manual: !!proc, portas: portasSala, soltas },
    portas: soma('portas'), circuitos: soma('circuitos'), reguas: vivas.length,
    w_total: out.reduce((s, it) => s + it.g.potencia_max_w, 0)
  };
}

/* ============================================================
 * Desenho: medida de texto (a Helvetica do jsPDF) e posição das caixas
 * ============================================================ */

const MM_PT = 25.4 / 72;
// larguras da Helvetica (1/1000 em) dos caracteres 32–126 — as mesmas que o jsPDF usa para medir
const W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const W_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const W_EXTRA = { '×': 584, '—': 1000, '–': 556, '·': 278, '°': 400, 'º': 365, 'ª': 370, '²': 333, '…': 1000 };
/* largura de um texto em mm (pt = corpo da letra; cs = espaço entre letras em mm) */
export function larguraTexto(txt, pt, bold, cs) {
  const s = String(txt == null ? '' : txt);
  const tab = bold ? W_BOLD : W_REG;
  let u = 0;
  for (const ch of s) {
    const base = ch.normalize('NFD')[0];
    const c = base.charCodeAt(0);
    u += W_EXTRA[ch] || (c >= 32 && c <= 126 ? tab[c - 32] : 556);
  }
  return u / 1000 * pt * MM_PT + (cs || 0) * Math.max(0, s.length - 1);
}
const corta = (txt, maxMm, pt, bold) => {
  let s = String(txt == null ? '' : txt);
  while (s.length > 1 && larguraTexto(s, pt, bold) > maxMm) s = s.slice(0, -1);
  return s;
};

/* onde o cabo sai de cada grupo (x da coluna do 1º gabinete; a mesma coluna repetida vai lado a lado) */
function saidas(g, caminhos) {
  const cw = g.w / g.pl.colunas, usados = new Map();
  return caminhos.map(cam => {
    const [c] = cam[0], k = usados.get(c) || 0;
    usados.set(c, k + 1);
    return g.x0 + (c + 0.5) * cw + k * Math.min(cw * 0.22, 1.6);
  });
}
function espalhar(caixas, w, xMin, xMax) {
  const gap = w * 1.3;
  for (let i = 1; i < caixas.length; i++) if (caixas[i].x - caixas[i - 1].x < gap) caixas[i].x = caixas[i - 1].x + gap;
  const sobra = caixas.length ? caixas[caixas.length - 1].x + w / 2 - xMax : 0;
  if (sobra > 0) caixas.forEach(c => { c.x -= sobra; });
  const falta = caixas.length ? xMin - (caixas[0].x - w / 2) : 0;
  if (falta > 0) caixas.forEach(c => { c.x += falta; });
}

/* ============================================================
 * Projeto técnico de cabeamento
 * O desenho é o do modelo da Projetech (projeto da Syngenta, OS 32465) e a PRANCHA é a do Projetech
 * Calculator, igual (moldura, carimbo de dados | logo | identificação | folha; A3, 16:9 ou A4):
 *  - AC: cada circuito com a sua cor e o caminho do powercon; os circuitos descem até a régua
 *    Steck/Powercon (triângulo azul) e as réguas até o rack de energia da sala;
 *  - AC: em cada gabinete, a etiqueta R (régua da sala) · CI (circuito, o nº da bolinha) · G (ordem do gabinete
 *    no circuito) · W (consumo máximo dele);
 *  - Sinal: cada porta com a sua cor, a etiqueta Novastar (C · P · RV · A · WH) em cada gabinete; as portas
 *    de cada tela descem até a controladora dela e as controladoras até a processadora;
 *  - sala pequena (1 tela, 1 régua): uma folha só, "AC e Sinal", como o Foyer.
 * As telas ficam lado a lado na ordem da sala; com posição (tela.pos.x, em metros, do editor) ficam onde
 * foram postas.
 * ============================================================ */

export const FORMATOS = { a3: { w: 420, h: 297, nome: 'A3' }, '169': { w: 528, h: 297, nome: '16:9' }, a4: { w: 297, h: 210, nome: 'A4' } };
// a ordem de cores do projeto da Syngenta: ciano, rosa, verde, azul, amarelo, laranja, salmão, azul claro…
export const CORES_PORTA = ['#5fd8ca', '#e290ea', '#7fd17f', '#8b8ff2', '#f2e35c', '#f3a862', '#f29191', '#90baf2', '#c9baf6', '#f8c9d7', '#dceef8', '#a6d873'];
export const TIPOS_TECNICO = { ac: 'Cabeamento de AC', sinal: 'Cabeamento de Sinal', ambos: 'Cabeamento de AC e Sinal' };
const n2t = v => String(+(+v).toFixed(2)).replace('.', ',');
const fmtNum = (n, casas = 0) => { const v = (+n || 0).toFixed(casas).split('.'); return v[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (v[1] ? ',' + v[1] : ''); };
const fmtKw = n => fmtNum(n, 2).replace(/,?0+$/, '');   // 7,04 · 4,4 · 7 (com 1 casa, 7,04 virava 7,0)
const dataCurta = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim()); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : String(iso || ''); };

/* Onde cada tela fica na sala, em metros a partir da esquerda: a posição que o editor gravou (tela.pos.x)
 * ou, sem ela, lado a lado depois da anterior, com um vão. */
export function posicoesDaSala(ps) {
  const its = ps.telas.filter(it => it.pl);
  const media = its.length ? its.reduce((a, it) => a + it.pl.largura_m, 0) / its.length : 0;
  const vao = its.length > 1 ? Math.min(3, Math.max(0.6, media * 0.3)) : 0;
  const out = new Map();
  let cursor = 0;
  for (const it of its) {
    const p = it.tela && it.tela.pos, x = p && Number.isFinite(+p.x) ? +p.x : cursor;
    out.set(it, x);
    cursor = Math.max(cursor, x + it.pl.largura_m + vao);
  }
  return out;
}

// bolinha com texto no meio (o número do cabo), do tamanho que cabe nela
/* Por onde cada cabo chega à bolinha dele (verde = onde a porta entra; vermelha 1B… = a reserva), na folha e no
 * editor de montagem. bolas: [{ chave, tela, col, lin, bk }]; tela = { cx(col), cy(lin), r, x0, w, cw, linhas,
 * colunas, passo } (y cresce para baixo). Devolve chave → { x, y, pts }: x = a descida, y = onde ela começa,
 * pts = o trecho curto que liga à bolinha. Quem não está no mapa sai da borda de baixo, embaixo da bolinha.
 *  · bolinha no alto e sozinha no alto da coluna: desce reto pela faixa livre entre a bolinha e a borda do
 *    gabinete — passa ao lado das bolinhas de baixo, longe das letras e do caminho azul;
 *  · 2+ bolinhas no alto da mesma coluna (faixas deitadas): todas as dessa coluna saem pelo lado mais perto do
 *    painel, por baixo das letras, e descem por fora dele, lado a lado e no mesmo passo — a mais baixa por
 *    dentro, assim nenhum trecho cruza outro.
 * O trecho sai da bolinha um pouco abaixo do centro: não encosta no caminho azul, que passa pelo centro dela. */
export function rotasAteBolinhas(bolas) {
  const rotas = new Map(), porTela = new Map();
  for (const b of bolas) {
    if (!porTela.has(b.tela)) porTela.set(b.tela, new Map());
    const cols = porTela.get(b.tela);
    if (!cols.has(b.col)) cols.set(b.col, []);
    cols.get(b.col).push(b);
  }
  for (const [t, cols] of porTela) {
    const lados = { esq: [], dir: [] }, r = t.r, dy = r * 0.75, dx = r * 0.66;
    for (const [col, bs] of cols) {
      const altas = bs.filter(b => b.lin < t.linhas - 1);
      if (altas.length > 1) { lados[col < t.colunas / 2 ? 'esq' : 'dir'].push(...bs); continue; }
      for (const b of altas) {
        const xc = t.cx(col), y = t.cy(b.lin, b.col) + dy, x = xc + (r + t.x0 + (col + 1) * t.cw - xc) / 2;
        rotas.set(b.chave, { x, y, pts: [[xc + dx, y], [x, y]] });
      }
    }
    for (const [lado, bs] of Object.entries(lados)) {
      const e = lado === 'esq';
      bs.sort((a, b) => b.lin - a.lin || (e ? a.col - b.col : b.col - a.col) || (a.bk ? 1 : 0) - (b.bk ? 1 : 0));
      bs.forEach((b, j) => {
        const xc = t.cx(b.col), y = t.cy(b.lin, b.col) + dy, x = e ? t.x0 - (j + 1) * t.passo : t.x0 + t.w + (j + 1) * t.passo;
        rotas.set(b.chave, { x, y, pts: [[xc + (e ? -dx : dx), y], [x, y]] });
      });
    }
  }
  return rotas;
}

function bolinha(P, x, y, r, fill, stroke, txt) {
  P.push({ t: 'circle', x, y, r, fill, stroke, sw: 0.15 });
  if (!txt) return;
  const mm = r * (txt.length >= 3 ? 0.88 : txt.length === 2 ? 1.08 : 1.3);
  P.push({ t: 'text', x, y: y + mm * 0.36, txt, size: mm / MM_PT, bold: true, align: 'center', color: '#ffffff' });
}

function gradeTecnica(P, g, modo, ondeLiga, alvos, ondeRegua) {
  const pl = g.pl, sinal = modo !== 'ac';
  const grupos = sinal ? pl.dados.portas : pl.energia.circuitos;
  const cor = new Map();
  grupos.forEach((gp, i) => gp.caminho.forEach(([c, r]) => cor.set(c + ',' + r, i)));
  const cw = g.w / pl.colunas, ch = g.h / pl.linhas, m = Math.min(cw, ch);
  const sw = Math.max(0.05, m * 0.018);
  // as placas (misturadas: a grande ocupa as fileiras dela; a cor é a da porta/circuito do ponto dela, embaixo)
  for (let c = 0; c < pl.colunas; c++) {
    const placas = (pl.mistura && pl.mistura.colunas[c]) || Array.from({ length: pl.linhas }, (_, r) => ({ r0: r, k: 1 }));
    for (const b of placas) {
      const i = cor.get(c + ',' + (b.r0 + b.k - 1));
      P.push({ t: 'rect', x: g.x0 + c * cw, y: g.y0 + b.r0 * ch, w: cw, h: b.k * ch, fill: i == null ? '#d1d5db' : CORES_PORTA[i % CORES_PORTA.length], stroke: '#ffffff', sw });
    }
  }
  // Com a etiqueta Novastar, as letras ficam em cima à esquerda do gabinete e o cabo (linha, setas e
  // bolinhas) corre no canto de baixo à direita: nada passa por cima das letras. Gabinete pequeno demais
  // na folha (sem etiqueta): o cabo passa pelo meio. No AC é igual, com a etiqueta R · CI · G · W.
  const pt = m * 0.1 / MM_PT, etiqueta = pt >= 1.6;
  const cx = etiqueta ? c => g.x0 + (c + 1) * cw - m * 0.18 : c => g.x0 + (c + 0.5) * cw;
  const cy = etiqueta ? r => g.y0 + (r + 1) * ch - m * 0.18 : r => g.y0 + (r + 0.5) * ch;
  g.cx = cx; g.cy = cy; g.rr = Math.max(0.55, m * 0.13);   // a descida até a controladora sai do mesmo ponto (a da reserva, da bolinha vermelha)
  if (etiqueta && sinal) {
    // C = qual controladora da sala (MCTRL660 1, 2…) e P = a saída dela onde entra o cabo desta porta;
    // sem controladora (Nenhuma), C-1 e a ordem do cabo
    for (const p of pl.dados.portas) {
      const lg = (ondeLiga && ondeLiga.get(g.ti + ':' + p.n)) || { c: 1, p: p.n };
      p.caminho.forEach(([c, r], k) => {
        const b = gabineteEm(pl, c, r);   // a etiqueta vai no alto da placa e diz o tamanho dela (WH-168x336 na de 0,5 × 1)
        ['C-' + lg.c, 'P-' + lg.p, 'RV-' + (k + 1), 'A-0°', 'WH-' + pl.px_l + 'x' + pl.px_a * b.k]
          .forEach((t, j) => P.push({ t: 'text', x: g.x0 + c * cw + m * 0.06, y: g.y0 + b.r0 * ch + m * (0.14 + j * 0.12), txt: t, size: pt, color: '#1f2937' }));
      });
    }
  }
  if (etiqueta && !sinal) {
    // AC: R = a régua da sala onde o circuito liga (R1, R2… como no desenho), CI = o circuito (o nº da bolinha
    // verde), G = a ordem do gabinete na corrente do powercon, W = o consumo máximo do gabinete
    for (const ci of pl.energia.circuitos) {
      const rg = ondeRegua && ondeRegua.get(g.ti + ':' + ci.n), wg = ci.gabinetes ? ci.w / ci.gabinetes : 0;
      ci.caminho.forEach(([c, r], k) => {
        const b = gabineteEm(pl, c, r), wb = pl.mistura ? num(modeloDaPlaca(pl, b).w_max) : wg;
        ['R-' + (rg || '?'), 'CI-' + ci.n, 'G-' + (k + 1), wb ? 'W-' + Math.round(wb) : '']
          .filter(Boolean)
          .forEach((t, j) => P.push({ t: 'text', x: g.x0 + c * cw + m * 0.06, y: g.y0 + b.r0 * ch + m * (0.14 + j * 0.12), txt: t, size: pt, color: '#1f2937' }));
      });
    }
  }
  const tr = Math.max(0.4, m * 0.11), azul = '#1d4ed8';
  for (const gp of grupos) {
    const pts = gp.caminho.map(([c, r]) => [cx(c), cy(r)]);
    P.push({ t: 'poly', pts, stroke: azul, sw: Math.max(0.12, m * 0.035) });
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], mx = (ax + bx) / 2, my = (ay + by) / 2, ang = Math.atan2(by - ay, bx - ax);
      P.push({ t: 'tri', fill: azul, pts: [[mx + Math.cos(ang) * tr, my + Math.sin(ang) * tr], [mx + Math.cos(ang + 2.5) * tr, my + Math.sin(ang + 2.5) * tr], [mx + Math.cos(ang - 2.5) * tr, my + Math.sin(ang - 2.5) * tr]] });
    }
    // bolinhas: verde = onde o cabo entra; vermelha = fim da corrente, onde entra o cabo da redundância (1B…)
    // quando ela está ligada. No sinal o número é a saída da sending card (1–4, recomeça em cada uma); porta
    // sem controladora fica com a ordem dela na tela. No AC, a verde leva o número do circuito.
    const rr = Math.max(0.55, m * 0.13);
    const lgB = sinal && ondeLiga && ondeLiga.get(g.ti + ':' + gp.n), nB = lgB ? lgB.p : gp.n;
    const ini = String(nB), fim = sinal && g.it.cfg && g.it.cfg.backup ? nB + 'B' : '';
    bolinha(P, pts[0][0], pts[0][1], rr, '#16a34a', '#14532d', ini);
    if (sinal && alvos) alvos.push({ tipo: 'porta', chave: chaveCircuito(g.it, gp.n), nome: 'Cabo ' + gp.n + ' · ' + (g.it.nome || 'Painel'), x: pts[0][0] - rr * 1.4, y: pts[0][1] - rr * 1.4, w: rr * 2.8, h: rr * 2.8, redondo: true });
    bolinha(P, pts[pts.length - 1][0], pts[pts.length - 1][1], rr, '#dc2626', '#7f1d1d', fim);
  }
  P.push({ t: 'rect', x: g.x0, y: g.y0, w: g.w, h: g.h, stroke: '#64748b', sw: 0.2 });
}

/* O rack de energia no padrão da Projetech: caixa escura, painel cinza arredondado e, em cada saída, a tomada
 * Steck (cinza, com o círculo azul e o encaixe em cima), o disjuntor (branco, alavancas vermelhas) e o LED verde.
 * Devolve onde fica cada tomada, para o cabo da prolonga entrar nela. */
function rackTecnico(P, x, y, w, h, tipo, rotulo, k, idTxt) {
  const nS = RACKS[tipo] || 9, cols = nS === 12 ? 4 : 3, lins = Math.ceil(nS / cols);
  const tr = w * 0.006, x0 = x - w / 2;
  P.push({ t: 'rect', x: x0, y, w, h, fill: '#3a3838', stroke: '#111111', sw: tr });
  const pad = w * 0.022;
  P.push({ t: 'rect', x: x0 + pad, y: y + pad, w: w - 2 * pad, h: h - 2 * pad, fill: '#767171', stroke: '#111111', sw: tr, r: h * 0.12 });
  const gx = x0 + w * 0.08, gw = w * 0.86, gy = y + h * 0.08, gh = h * 0.84;
  const cw = gw / cols, ch = gh / lins, s = Math.min(cw * 0.5, ch * 0.68);
  const socks = [];
  for (let i = 0; i < nS; i++) {
    const col = i % cols, row = Math.floor(i / cols);
    const sx = gx + col * cw + cw * 0.3, sy = gy + row * ch + ch * 0.5;
    // a tomada
    P.push({ t: 'rect', x: sx - s / 2, y: sy - s / 2, w: s, h: s, fill: '#d0cece', stroke: '#111111', sw: s * 0.05, r: s * 0.16 });
    P.push({ t: 'circle', x: sx, y: sy + s * 0.04, r: s * 0.37, fill: '#0070c0' });
    P.push({ t: 'rect', x: sx - s * 0.13, y: sy - s * 0.43, w: s * 0.26, h: s * 0.2, fill: '#0070c0' });
    // o disjuntor e o LED
    const bx = sx + s * 0.74, bw = s * 0.5, bh = s * 0.66, by = sy - s * 0.16;
    P.push({ t: 'rect', x: bx, y: by, w: bw, h: bh, fill: '#f8f8f8' });
    P.push({ t: 'rect', x: bx + bw * 0.12, y: by + bh * 0.5, w: bw * 0.76, h: bh * 0.32, fill: '#c00000' });
    P.push({ t: 'rect', x: bx + bw * 0.24, y: by + bh * 0.24, w: bw * 0.16, h: bh * 0.3, fill: '#c00000' });
    P.push({ t: 'rect', x: bx + bw * 0.6, y: by + bh * 0.24, w: bw * 0.16, h: bh * 0.3, fill: '#c00000' });
    P.push({ t: 'circle', x: bx + bw / 2, y: by - s * 0.2, r: s * 0.08, fill: '#00b050' });
    socks.push({ x: sx, y: sy, m: s, col, row, cols });
  }
  // os pés
  const pw = w * 0.075, ph = h * 0.14;
  P.push({ t: 'rect', x: x0 + w * 0.035, y: y + h, w: pw, h: ph, fill: '#3a3838', stroke: '#111111', sw: tr, r: pw * 0.2 });
  P.push({ t: 'rect', x: x0 + w - w * 0.035 - pw, y: y + h, w: pw, h: ph, fill: '#3a3838', stroke: '#111111', sw: tr, r: pw * 0.2 });
  P.push({ t: 'text', id: idTxt, x, y: y + h + ph + 3.6 * k, txt: rotulo, size: 6.5 * k, align: 'center', color: '#111827' });
  return socks;
}

/* A ponta da prolonga Steck (azul): o corpo quadrado na linha das réguas e a ponta afunilando para baixo,
 * de onde sai o cabo grosso até o rack. Devolve o y da ponta. */
function plugueSteck(P, x, y, pw) {
  P.push({ t: 'rect', x: x - pw / 2, y: y - pw / 2, w: pw, h: pw, fill: '#0070c0' });
  const yA = y + pw / 2, yB = y + pw * 1.12, a = pw / 2, b = pw * 0.27;
  P.push({ t: 'tri', fill: '#0070c0', pts: [[x - a, yA - pw * 0.02], [x + a, yA - pw * 0.02], [x + b, yB], [x - b, yB]] });   // um polígono só (sem emenda)
  return yB;
}

/* Qual tomada do rack cada prolonga pega: quem vem da esquerda entra pela coluna da esquerda (a mais perto
 * na tomada de cima), da direita pela coluna da direita, e quem vem de cima (ou sobrou) desce nas tomadas do
 * meio — sempre na mesma ordem da esquerda para a direita, para os cabos não se cruzarem. */
function tomadasDoRack(rs, socks, xr, w) {
  const esqL = xr - w / 2, dirL = xr + w / 2, cols = socks.length ? socks[0].cols : 3;
  const usadas = new Set(), out = [];
  const coluna = c => socks.filter(s => s.col === c).sort((a, b) => a.row - b.row);
  const lado = (lista, col, nome) => {
    const sobra = [];
    lista.forEach((r, i) => { const s = coluna(col)[i]; if (s) { usadas.add(s); out.push({ r, s, lado: nome }); } else sobra.push(r); });
    return sobra;
  };
  const cima = rs.filter(r => r.xm >= esqL && r.xm <= dirL)
    .concat(lado(rs.filter(r => r.xm < esqL).sort((a, b) => b.xm - a.xm), 0, 'esq'))
    .concat(lado(rs.filter(r => r.xm > dirL).sort((a, b) => a.xm - b.xm), cols - 1, 'dir'));
  const meio = (cols - 1) / 2;
  const livres = socks.filter(s => !usadas.has(s)).sort((a, b) => a.row - b.row || Math.abs(a.col - meio) - Math.abs(b.col - meio));
  const escolhidas = livres.slice(0, cima.length).sort((a, b) => a.x - b.x);
  cima.sort((a, b) => a.xm - b.xm).forEach((r, i) => { if (escolhidas[i]) out.push({ r, s: escolhidas[i], lado: 'cima' }); });
  return out;
}

/* Rack de 9 saídas: é balanceado na VERTICAL (cada fileira é uma fase), então as réguas descem pela coluna —
 * 1ª tomada de cima, a do meio, a de baixo — e só depois passam para a coluna seguinte (regra da equipe, 06/12/2026).
 * Enche a partir do lado de onde vem a maioria das réguas. Na coluna da ponta o cabo entra pelo lado, por fora do
 * rack; nas outras, a tomada de cima recebe por cima e as de baixo pelo vão entre as colunas. A régua mais de
 * fora vai na tomada mais de baixo e faz a curva mais alto — assim nenhum cabo cruza outro.
 * Devolve [{ r, s, lado: 'vert', pts }] (pts já é o caminho do cabo, da ponta da prolonga até a tomada). */
export function tomadasVerticais(rs, socks, xr, w, yTip, yRk, k) {
  const cols = socks.length ? socks[0].cols : 3;
  const espelho = rs.filter(r => r.xm > xr).length > rs.filter(r => r.xm < xr).length;
  const X = x => (espelho ? 2 * xr - x : x);            // trabalha sempre como se enchesse pela esquerda
  const colF = s => (espelho ? cols - 1 - s.col : s.col);
  const ordem = socks.slice().sort((a, b) => colF(a) - colF(b) || a.row - b.row);
  const regs = rs.slice().sort((a, b) => X(a.xm) - X(b.xm));
  const n = Math.min(regs.length, ordem.length);
  const passo = Math.min(2 * k, (yRk - yTip) / (n + 2));
  const vao = Math.min(1.3 * k, w * 0.05);
  const esqF = xr - w / 2;                               // a borda do rack do lado de onde enche
  const out = [];
  for (let i = 0; i < n;) {
    const c = colF(ordem[i]), grupo = [];
    while (i < n && colF(ordem[i]) === c) grupo.push(i++);
    const m = grupo.length;
    // faixa livre entre esta coluna e a anterior (para as tomadas de baixo das colunas de dentro)
    let fa = 0, fb = 0;
    if (c > 0) {
      const s = ordem[grupo[0]], sP = socks.find(x => colF(x) === c - 1 && x.row === s.row) || s;
      const [a, b] = sP.x < s.x ? [sP.x + 1.24 * s.m, s.x - s.m / 2] : [s.x + 1.24 * s.m, sP.x - s.m / 2];
      fa = Math.min(X(a), X(b)); fb = Math.max(X(a), X(b));
    }
    grupo.forEach((idx, j) => {
      const r = regs[idx], s = ordem[grupo[m - 1 - j]];  // a de mais de fora vai na tomada mais de baixo
      const yP = yRk - passo * (n - idx), xm = X(r.xm), sx = X(s.x), m2 = s.m / 2;
      let p;
      if (c === 0) {
        const xl = Math.min(xm, esqF - vao * (m - j));
        p = Math.abs(xl - xm) < 1e-6 ? [[xm, yTip], [xm, s.y], [sx - m2, s.y]]
          : [[xm, yTip], [xm, yP], [xl, yP], [xl, s.y], [sx - m2, s.y]];
      } else if (j === m - 1) {
        p = [[xm, yTip], [xm, yP], [sx, yP], [sx, s.y - m2]];
      } else {
        const xl = fa + (fb - fa) * (j + 1) / m;
        p = [[xm, yTip], [xm, yP], [xl, yP], [xl, s.y], [sx - m2, s.y]];
      }
      out.push({ r, s, lado: 'vert', pts: p.map(([x, y]) => [X(x), y]) });
    });
  }
  return out;
}

/* Rack de 12 saídas: as fases andam na HORIZONTAL, uma em cada tomada — R, S, T, R / S, T, R, S / T, R, S, T
 * (regra da equipe, 06/12/2026). As réguas ocupam as tomadas nessa ordem (a fileira de cima inteira, depois a
 * do meio…), então 3 réguas seguidas caem sempre em 3 fases diferentes. Fileira de cima: o cabo desce por cima
 * da tomada. Fileiras de baixo: desce pelo vão à esquerda da tomada (na 1ª coluna, por fora do rack) e entra
 * pelo lado; no mesmo vão, quem vai mais fundo passa mais por fora. Quem sai mais à esquerda pega a tomada mais à
 * esquerda e quem anda mais faz a curva mais alto — assim os cabos não se cruzam.
 * Devolve [{ r, s, lado: 'horiz', pts }]. */
export const FASES = ['R', 'S', 'T'];
export function faseDaTomada(nS, s) {
  if (nS === 12) return FASES[(s.row * s.cols + s.col) % 3];
  if (nS === 9) return FASES[s.row % 3];
  return null;
}
export function tomadasHorizontais(rs, socks, xr, w, yTip, yRk, k) {
  const ordem = socks.slice().sort((a, b) => a.row - b.row || a.col - b.col);
  const n = Math.min(rs.length, ordem.length);
  const alvo = ordem.slice(0, n);
  const vao = Math.min(1.3 * k, w * 0.05), esqF = xr - w / 2;
  // por onde cada cabo entra: a tomada de cima pelo x dela; as de baixo pelo vão da esquerda (mais fundo = mais por fora)
  const porVao = new Map();
  for (const t of alvo) if (t.row > 0) { const q = porVao.get(t.col) || []; q.push(t); porVao.set(t.col, q); }
  const entra = new Map();
  for (const t of alvo) if (t.row === 0) entra.set(t, t.x);
  for (const [col, ts] of porVao) {
    ts.sort((a, b) => b.row - a.row);   // a mais funda primeiro (mais por fora)
    let fa, fb;
    if (col === 0) { fb = esqF - vao * 0.4; fa = fb - vao * ts.length; }
    else {
      const ant = socks.find(q => q.row === ts[0].row && q.col === col - 1);
      fa = ant ? ant.x + 1.24 * ant.m : ts[0].x - ts[0].m; fb = ts[0].x - ts[0].m / 2;
    }
    ts.forEach((t, i) => entra.set(t, fa + (fb - fa) * (i + 1) / (ts.length + 1)));
  }
  const regs = rs.slice().sort((a, b) => a.xm - b.xm).slice(0, n);
  const tgs = alvo.slice().sort((a, b) => entra.get(a) - entra.get(b));
  const pares = regs.map((r, i) => ({ r, s: tgs[i], ex: entra.get(tgs[i]) }));
  // níveis: os que andam para a direita — o que sai mais à esquerda passa mais baixo; para a esquerda, espelhado
  const dir = pares.filter(p => p.ex > p.r.xm + 1e-6).sort((a, b) => a.r.xm - b.r.xm);
  const esq = pares.filter(p => p.ex < p.r.xm - 1e-6).sort((a, b) => b.r.xm - a.r.xm);
  // (os dois lados em níveis diferentes: duas curvas na mesma altura pareceriam um cabo só)
  const niveis = Math.max(dir.length + esq.length, 1);
  const passo = Math.min(2 * k, (yRk - yTip) / (niveis + 2));
  dir.forEach((p, i) => { p.y = yRk - passo * (1 + i); });
  esq.forEach((p, i) => { p.y = yRk - passo * (1 + dir.length + i); });
  return pares.map(({ r, s: t, ex, y }) => {
    const m2 = t.m / 2, yL = y != null ? y : (yTip + yRk) / 2;
    const p = t.row === 0
      ? (Math.abs(ex - r.xm) < 1e-6 ? [[r.xm, yTip], [r.xm, t.y - m2]] : [[r.xm, yTip], [r.xm, yL], [ex, yL], [ex, t.y - m2]])
      : (Math.abs(ex - r.xm) < 1e-6 ? [[r.xm, yTip], [ex, t.y], [t.x - m2, t.y]] : [[r.xm, yTip], [r.xm, yL], [ex, yL], [ex, t.y], [t.x - m2, t.y]]);
    return { r, s: t, lado: 'horiz', pts: p };
  });
}

/* ---------------- os aparelhos Novastar, desenhados pela frente real de cada um ----------------
 * Mesmo traço do rack: chapas escuras, portas claras, nome do modelo na frente. Cada função desenha com o
 * topo em y, centrada em cx, na largura w, e devolve { w, h } do que desenhou. */
const ptMM = mm => mm / MM_PT;
function orelhasRack(P, x0, y, w, h, e, furos) {
  for (const x of [x0, x0 + w - e]) {
    P.push({ t: 'rect', x, y, w: e, h, fill: '#0d0d0d', stroke: '#000000', sw: h * 0.02 });
    for (let i = 0; i < furos; i++) P.push({ t: 'circle', x: x + e / 2, y: y + h * (i + 0.5) / furos, r: Math.min(e * 0.2, h * 0.08), fill: '#6b7280' });
  }
}
function portaRJ45(P, x, y, s) {
  P.push({ t: 'rect', x, y, w: s, h: s * 0.82, fill: '#d1d5db', stroke: '#111111', sw: s * 0.05, r: s * 0.08 });
  P.push({ t: 'rect', x: x + s * 0.18, y: y + s * 0.14, w: s * 0.64, h: s * 0.4, fill: '#1f2937' });
  P.push({ t: 'rect', x: x + s * 0.36, y: y + s * 0.54, w: s * 0.28, h: s * 0.14, fill: '#1f2937' });
}
function portaFibra(P, x, y, s) {
  P.push({ t: 'rect', x, y, w: s, h: s * 0.72, fill: '#a7f3d0', stroke: '#065f46', sw: s * 0.05, r: s * 0.06 });
  P.push({ t: 'rect', x: x + s * 0.16, y: y + s * 0.18, w: s * 0.26, h: s * 0.36, fill: '#064e3b' });
  P.push({ t: 'rect', x: x + s * 0.58, y: y + s * 0.18, w: s * 0.26, h: s * 0.36, fill: '#064e3b' });
}
function etherCON(P, cx, cy, r) {
  P.push({ t: 'circle', x: cx, y: cy, r, fill: '#9ca3af', stroke: '#111111', sw: r * 0.1 });
  P.push({ t: 'circle', x: cx, y: cy, r: r * 0.6, fill: '#111111' });
  P.push({ t: 'rect', x: cx - r * 0.16, y: cy - r * 0.98, w: r * 0.32, h: r * 0.3, fill: '#d1d5db' });
}
// fileira de n portas iguais, alinhada à direita em [xa, xb], centrada na altura yc
function fileira(P, n, xa, xb, yc, sMax, desenha) {
  const s = Math.min(sMax, (xb - xa) / (n * 1.2));
  for (let i = 0; i < n; i++) desenha(xb - (n - i) * s * 1.2 + s * 0.1, yc, s);
  return s;
}

/* MCTRL660 e CVT10: 1U de rack (orelhas, nome, portas de rede na frente; a 660 tem o visor e o botão) */
function aparelho1U(P, cx, y, w, nome, op) {
  const h = w / 6.2, x0 = cx - w / 2, e = h * 0.32;
  P.push({ t: 'rect', x: x0, y, w, h, fill: '#1a1a1a', stroke: '#000000', sw: h * 0.03, r: h * 0.05 });
  orelhasRack(P, x0, y, w, h, e, 1);
  const xi = x0 + e + h * 0.22;
  P.push({ t: 'text', x: xi, y: y + h * 0.36, txt: nome, size: ptMM(h * 0.24), bold: true, color: '#ffffff' });
  let xa = x0 + w * 0.36;
  if (op.visor) {
    P.push({ t: 'rect', x: xi, y: y + h * 0.48, w: w * 0.13, h: h * 0.34, fill: '#0284c7', stroke: '#0c4a6e', sw: h * 0.02 });
    P.push({ t: 'circle', x: xi + w * 0.13 + h * 0.42, y: y + h * 0.62, r: h * 0.2, fill: '#9ca3af', stroke: '#111111', sw: h * 0.02 });
    P.push({ t: 'rect', x: xi + w * 0.13 + h * 0.78, y: y + h * 0.54, w: h * 0.22, h: h * 0.16, fill: '#9ca3af' });
  }
  if (op.fibras) {
    const s = h * 0.42;
    for (let i = 0; i < op.fibras; i++) portaFibra(P, xi + i * s * 1.2, y + h * 0.5, s);
    xa = Math.max(xa, xi + op.fibras * s * 1.2 + h * 0.3);
  }
  fileira(P, op.portas, xa, x0 + w - e - h * 0.2, 0, h * 0.46, (x, _, s) => {
    P.push({ t: 'circle', x: x + s / 2, y: y + h * 0.2, r: s * 0.08, fill: '#22c55e' });
    portaRJ45(P, x, y + h * 0.55 - s * 0.41, s);
  });
  return { w, h };
}

/* CVT4K-S: 2U, faixa verde em cima, 16 etherCON na fileira de cima; embaixo a fibra (4), USB e a energia */
function aparelhoCVT4K(P, cx, y, w) {
  const h = w / 5, x0 = cx - w / 2, e = h * 0.2;
  P.push({ t: 'rect', x: x0, y, w, h, fill: '#141414', stroke: '#000000', sw: h * 0.02, r: h * 0.04 });
  orelhasRack(P, x0, y, w, h, e, 2);
  P.push({ t: 'rect', x: x0 + e, y: y + h * 0.05, w: w - 2 * e, h: h * 0.03, fill: '#22c55e' });
  const xa = x0 + e + h * 0.12, xb = x0 + w - e - h * 0.12, passo = (xb - xa) / 16, r = Math.min(passo * 0.38, h * 0.15);
  for (let i = 0; i < 16; i++) etherCON(P, xa + passo * (i + 0.5), y + h * 0.32, r);
  const yb = y + h * 0.72;
  P.push({ t: 'circle', x: xa + h * 0.16, y: yb, r: h * 0.12, fill: '#9ca3af', stroke: '#111111', sw: h * 0.015 });
  P.push({ t: 'rect', x: xa + h * 0.36, y: yb - h * 0.07, w: h * 0.14, h: h * 0.14, fill: '#d1d5db' });
  const gx = x0 + w * 0.28, gw = w * 0.2;
  P.push({ t: 'rect', x: gx, y: yb - h * 0.17, w: gw, h: h * 0.34, stroke: '#9ca3af', sw: h * 0.012 });
  for (let i = 0; i < 4; i++) portaFibra(P, gx + gw * 0.06 + i * gw * 0.235, yb - h * 0.09, gw * 0.2);
  P.push({ t: 'text', x: x0 + w * 0.52, y: yb + h * 0.06, txt: 'CVT4K-S', size: ptMM(h * 0.15), bold: true, color: '#ffffff' });
  P.push({ t: 'rect', x: x0 + w * 0.73, y: yb - h * 0.12, w: h * 0.36, h: h * 0.24, fill: '#2563eb', stroke: '#111111', sw: h * 0.012, r: h * 0.04 });
  P.push({ t: 'rect', x: x0 + w * 0.73 + h * 0.46, y: yb - h * 0.08, w: h * 0.08, h: h * 0.16, fill: '#6b7280' });
  P.push({ t: 'rect', x: xb - h * 0.3, y: yb - h * 0.15, w: h * 0.3, h: h * 0.3, fill: '#1d4ed8', r: h * 0.04 });
  P.push({ t: 'circle', x: xb - h * 0.15, y: yb, r: h * 0.1, fill: '#dbeafe' });
  return { w, h };
}

/* Taurus TB60 e TB1: caixa compacta de cantos arredondados (não é de rack) */
function aparelhoTaurus(P, cx, y, w, nome, portas) {
  const h = w / (portas > 1 ? 3.6 : 2.6), x0 = cx - w / 2;
  P.push({ t: 'rect', x: x0, y, w, h, fill: '#262626', stroke: '#000000', sw: h * 0.025, r: h * 0.16 });
  P.push({ t: 'text', x: x0 + h * 0.18, y: y + h * 0.34, txt: nome, size: ptMM(h * 0.24), bold: true, color: '#ffffff' });
  P.push({ t: 'circle', x: x0 + h * 0.26, y: y + h * 0.62, r: h * 0.06, fill: '#22c55e' });
  P.push({ t: 'rect', x: x0 + h * 0.42, y: y + h * 0.53, w: h * 0.42, h: h * 0.2, fill: '#d1d5db', stroke: '#111111', sw: h * 0.015 });   // HDMI
  P.push({ t: 'rect', x: x0 + h * 0.92, y: y + h * 0.55, w: h * 0.2, h: h * 0.16, fill: '#d1d5db' });   // USB
  fileira(P, portas, x0 + h * 1.25, x0 + w - h * 0.16, 0, h * 0.42, (x, _, s) => portaRJ45(P, x, y + h * 0.58 - s * 0.41, s));
  return { w, h };
}

export function desenhaControladora(P, tipo, cx, y, w) {
  if (tipo === 'taurus-tb1') return aparelhoTaurus(P, cx, y, w * 0.48, 'TB1', 1);
  if (tipo === 'taurus-tb60') return aparelhoTaurus(P, cx, y, w * 0.72, 'TB60', 4);
  if (tipo === 'cvt4k-s') return aparelhoCVT4K(P, cx, y, w);
  if (tipo === 'cvt10') return aparelho1U(P, cx, y, w, 'CVT10', { portas: 10, fibras: 2 });
  return aparelho1U(P, cx, y, w, (CONTROLADORAS[tipo] || {}).nome || 'MCTRL660', { portas: 4, visor: true });
}

/* Processadoras H (H2, H5, H9, H15): a frente da série H — chapas com as listras na diagonal, a faixa cinza
 * com a tela touch no meio, o selo com o modelo, alças nas laterais. A altura cresce com o modelo. */
export const PROCESSADORAS = {
  H2: { nome: 'H2', alt: 0.27, faixa: [0.12, 0.88] },
  H5: { nome: 'H5', alt: 0.5, faixa: [0.2, 0.6] },
  H9: { nome: 'H9', alt: 0.83, faixa: [0.22, 0.52] },
  H15: { nome: 'H15', alt: 1.25, faixa: [0.2, 0.42] }
};
export function modeloProcessadora(txt) {
  const m = /(^|[^a-z0-9])h\s?-?(15|2|5|9)(?![0-9])/i.exec(String(txt || ''));
  return m ? 'H' + m[2] : null;
}
export function desenhaProcessadoraH(P, mod, cx, y, w) {
  const M = PROCESSADORAS[mod], h = w * M.alt, x0 = cx - w / 2, e = w * 0.045, lw = w * 0.0032;
  const yf0 = y + h * M.faixa[0], yf1 = y + h * M.faixa[1], fh = yf1 - yf0;
  if (mod !== 'H2') for (const x of [x0 - w * 0.03, x0 + w - w * 0.01]) {
    P.push({ t: 'rect', x, y: yf0 + fh * 0.05, w: w * 0.04, h: Math.max(fh * 0.9, h * 0.3), fill: '#2b2b2b', stroke: '#111111', sw: lw * 1.5, r: w * 0.012 });
  }
  P.push({ t: 'rect', x: x0 + e, y, w: w - 2 * e, h, fill: '#3d3d3d', stroke: '#111111', sw: lw * 1.5 });
  const furos = Math.max(1, Math.min(8, Math.round(h / (w * 0.09))));
  for (const x of [x0, x0 + w - e]) {
    P.push({ t: 'rect', x, y, w: e, h, fill: '#2e2e2e', stroke: '#111111', sw: lw * 1.5, r: e * 0.15 });
    for (let i = 0; i < furos; i++) P.push({ t: 'circle', x: x + e / 2, y: y + h * (i + 0.5) / furos, r: e * 0.13, fill: '#e5e7eb' });
  }
  // as listras na diagonal (em cima à esquerda, embaixo no meio)
  const listras = (xIni, yIni, alto) => {
    for (let i = 0; i < 12; i++) {
      const xs = xIni + i * w * 0.012, d = Math.min(alto, x0 + w - e - xs);
      if (d > 0) P.push({ t: 'line', x1: xs, y1: yIni, x2: xs + d, y2: yIni + d, stroke: '#5a5a5a', sw: lw });
    }
  };
  if (yf0 - y > h * 0.06) listras(x0 + e + w * 0.04, y + h * 0.01, yf0 - y - h * 0.02);
  if (y + h - yf1 > h * 0.06) listras(x0 + w * 0.42, yf1 + h * 0.01, y + h - yf1 - h * 0.02);
  // a faixa cinza com o "X" e a tela
  P.push({ t: 'rect', x: x0 + e, y: yf0, w: w - 2 * e, h: fh, fill: '#8a8f98', stroke: '#2b2b2b', sw: lw * 1.5 });
  const sw_ = w * (mod === 'H2' ? 0.2 : 0.3), sx = cx - sw_ / 2, sh = Math.min(fh * 0.86, sw_ * 0.62), sy = yf0 + (fh - sh) / 2, ym = yf0 + fh / 2;
  if (mod !== 'H2') {
    P.push({ t: 'tri', fill: '#6b7079', pts: [[sx - w * 0.12, yf0], [sx - w * 0.07, yf0], [sx - w * 0.01, ym], [sx - w * 0.07, yf1], [sx - w * 0.12, yf1], [sx - w * 0.06, ym]] });
    P.push({ t: 'tri', fill: '#6b7079', pts: [[sx + sw_ + w * 0.12, yf0], [sx + sw_ + w * 0.07, yf0], [sx + sw_ + w * 0.01, ym], [sx + sw_ + w * 0.07, yf1], [sx + sw_ + w * 0.12, yf1], [sx + sw_ + w * 0.06, ym]] });
  }
  P.push({ t: 'rect', x: sx, y: sy, w: sw_, h: sh, fill: '#111111', r: sh * 0.05 });
  const ix = sx + sw_ * 0.05, iy = sy + sh * 0.1, iw = sw_ * 0.9, ih = sh * 0.82;
  P.push({ t: 'rect', x: ix, y: iy, w: iw, h: ih, fill: '#1e1b4b' });
  P.push({ t: 'rect', x: ix + iw * 0.04, y: iy + ih * 0.2, w: iw * 0.27, h: ih * 0.72, fill: '#312e81' });
  P.push({ t: 'rect', x: ix + iw * 0.33, y: iy + ih * 0.2, w: iw * 0.27, h: ih * 0.72, fill: '#312e81' });
  P.push({ t: 'circle', x: ix + iw * 0.175, y: iy + ih * 0.5, r: ih * 0.06, fill: '#ef4444' });
  P.push({ t: 'circle', x: ix + iw * 0.465, y: iy + ih * 0.5, r: ih * 0.06, fill: '#10b981' });
  for (let i = 0; i < 3; i++) P.push({ t: 'rect', x: ix + iw * 0.63, y: iy + ih * (0.2 + i * 0.25), w: iw * 0.33, h: ih * 0.21, fill: '#3730a3' });
  // o selo com o modelo
  const bw = w * 0.11, bh = Math.min(fh * 0.22, bw * 0.4), bx = x0 + e + w * 0.03, by = yf0 + fh * 0.12;
  P.push({ t: 'rect', x: bx, y: by, w: bw, h: bh, stroke: '#ffffff', sw: lw * 1.5, r: bh * 0.45 });
  P.push({ t: 'text', x: bx + bw / 2, y: by + bh * 0.74, txt: M.nome, size: ptMM(bh * 0.72), bold: true, align: 'center', color: '#ffffff' });
  P.push({ t: 'text', x: bx + bw / 2, y: by + bh + bh * 0.55, txt: 'VIDEO WALL SPLICER', size: ptMM(bh * 0.32), align: 'center', color: '#f3f4f6' });
  // pés
  for (const x of [x0 + w * 0.14, x0 + w * 0.86 - w * 0.04]) P.push({ t: 'rect', x, y: y + h, w: w * 0.04, h: w * 0.012, fill: '#111111', r: w * 0.004 });
  return { w, h };
}


/* ---------------- prancha livre: textos que andam, textos novos (com seta) ----------------
 * Os textos de nome (título, telas, aparelhos) podem ser arrastados: o deslocamento fica em
 * projeto.layout[folha]['txt:<chave>'] = { dx, dy } (mm), relativo ao lugar padrão — se o aparelho anda,
 * o nome anda junto. Os campos do carimbo ficam no lugar (fixo). */
function moverTextos(P, alvos, lay) {
  for (const a of alvos) {
    if (a.tipo !== 'texto' || a.fixo) continue;
    const d = lay && lay['txt:' + a.chave];
    if (!d || !(+d.dx || +d.dy)) continue;
    for (const p of P) if (p.id === 'txt:' + a.chave) { p.x += +d.dx || 0; p.y += +d.dy || 0; }
    a.x += +d.dx || 0; a.y += +d.dy || 0;
  }
}
/* Textos livres da folha (projeto.notas): [{ id, folha, txt, fx, fy, cor, tam, seta: { fx, fy } | null }] — fx/fy em
 * frações da folha (o canto de cima à esquerda do texto); a seta aponta para onde a pessoa puser a ponta. */
export const CORES_NOTA = { vermelho: '#c00000', preto: '#111827', azul: '#1d4ed8' };
function notasDaFolha(P, alvos, ps, modo, F, U) {
  for (const n of ps.cfg.notas || []) {
    if (!n || n.folha !== modo) continue;
    const size = (+n.tam || 8) * U, mm = size * MM_PT, cor = CORES_NOTA[n.cor] || n.cor || CORES_NOTA.vermelho;
    const linhas = String(n.txt || '').split('\n');
    const x = (+n.fx || 0) * F.w, y = (+n.fy || 0) * F.h;
    const w = Math.max(6 * mm, ...linhas.map(l => larguraTexto(l, size, false))), h = mm * (0.3 + linhas.length * 1.2);
    linhas.forEach((l, i) => P.push({ t: 'text', x, y: y + mm * (1.0 + i * 1.2), txt: l, size, color: cor }));
    if (n.seta && Number.isFinite(+n.seta.fx)) {
      const sx = +n.seta.fx * F.w, sy = +n.seta.fy * F.h;
      const ox = sx < x ? x - mm * 0.3 : sx > x + w ? x + w + mm * 0.3 : x + w / 2;
      const oy = sx < x || sx > x + w ? y + mm * 0.6 : sy < y ? y : y + h;
      P.push({ t: 'line', x1: ox, y1: oy, x2: sx, y2: sy, stroke: cor, sw: 0.22 * U });
      const a = Math.atan2(sy - oy, sx - ox), t = 1.6 * U;
      P.push({ t: 'tri', fill: cor, pts: [[sx, sy], [sx - Math.cos(a - 0.35) * t, sy - Math.sin(a - 0.35) * t], [sx - Math.cos(a + 0.35) * t, sy - Math.sin(a + 0.35) * t]] });
      alvos.push({ tipo: 'seta', id: n.id, chave: 'seta:' + n.id, nome: 'Ponta da seta', x: sx - 1.6 * U, y: sy - 1.6 * U, w: 3.2 * U, h: 3.2 * U, redondo: true });
    }
    alvos.push({ tipo: 'nota', id: n.id, chave: 'nota:' + n.id, nome: 'Texto', x: x - mm * 0.2, y: y + mm * 0.1, w: w + mm * 0.4, h });
  }
}

/* A folha de título da sala — a capa de cada sala nas implantações da Projetech, medida na capa de referência
 * (A3: moldura de 404 × 281 mm). Tudo em mm da moldura vezes s (A4 encolhe; a 16:9 só alarga: o que é da
 * esquerda fica preso na esquerda, o da direita na direita e o logo no meio):
 *  - as faixas claras finas de alto a baixo e as azuis grossas — a da esquerda na altura do texto, a da direita
 *    desce do alto e some embaixo do anel;
 *  - o logo no meio, o nome da sala grande com as DUAS linhas embaixo (azul comprida, clara curta, as duas
 *    saindo da faixa azul) e JOB / Cliente / Local;
 *  - o símbolo do canto (anel + bola, em degradê do ciano para o azul), cortado pela moldura.
 * Os textos são editáveis. */
export const SIMBOLO_CORES = { anel: ['#0cd5fd', '#204df2'], disco: ['#10bafa', '#1888f6'] };
export function folhaTitulo(ps, meta, { formato, razaoLogo } = {}) {
  const F = FORMATOS[formato] || FORMATOS.a3, W = F.w, H = F.h, MG = 8;
  const L = MG, T = MG, R = W - MG, B = H - MG, s = (B - T) / 281, m = v => v * s;
  const P = [], alvos = [], azul = '#14a0f8', claro = '#c6e8fd';
  const its = ps.telas.filter(it => it.pl);
  const salaPad = meta.sala || (its.length === 1 ? its[0].nome : '') || 'Sala';
  const cx = R - m(39.75), cy = B - m(42.95), ro = m(75.32);
  // faixas (as da direita acabam embaixo do anel)
  P.push({ t: 'rect', x: L + m(7.52), y: T, w: m(2.02), h: B - T, fill: claro });
  P.push({ t: 'rect', x: R - m(9.4), y: T, w: m(2.02), h: cy - m(60) - T, fill: claro });
  P.push({ t: 'rect', x: L + m(12.43), y: T + m(78.39), w: m(10.12), h: m(129.76), fill: azul });
  P.push({ t: 'rect', x: R - m(22.69), y: T, w: m(10.12), h: cy - m(62) - T, fill: azul });
  // o símbolo do canto, cortado pela moldura
  P.push({ t: 'simbolo', cx, cy, ro, ri: m(58.52), rd: m(35.34), x0: cx - ro, y0: cy - ro, x1: R, y1: B, cores: SIMBOLO_CORES });
  P.push({ t: 'rect', x: L, y: T, w: R - L, h: B - T, stroke: '#333333', sw: m(0.3) });
  // logo (o logo.png tem margem transparente: a parte que aparece fica com 116 mm, como na capa)
  const lw = m(121.4), lh = lw / (razaoLogo || 3.5);
  P.push({ t: 'img', src: 'logo', x: (L + R - lw) / 2, y: T + m(25.11), w: lw, h: lh });
  // nome da sala, as duas linhas e os dados
  const x0 = L + m(48.6), yT = T + m(123.97);
  // os textos encolhem para não entrar na faixa azul da direita nem no anel do canto (até 40%; mais que isso, corta)
  const yFaixa = cy - m(62), xFaixa = R - m(22.69) - m(4), folga = m(4);
  const limite = yb => {
    let x = yb - m(4) < yFaixa ? xFaixa : R - folga;
    const d = cy - yb;
    if (Math.abs(d) < ro) x = Math.min(x, cx - Math.sqrt(ro * ro - d * d) - folga);
    return x - x0;
  };
  const caber = (txt, yb, pt) => {
    const w = larguraTexto(txt, pt, false), max = limite(yb);
    const size = w > max ? Math.max(pt * 0.4, pt * max / w) : pt;
    return { size, txt: larguraTexto(txt, size, false) > max ? corta(txt, max - larguraTexto('…', size, false), size, false).replace(/\s+$/, '') + '…' : txt };
  };
  const nome = caber(textoDe(ps, 'sala', salaPad), yT, 73.4 * s), sT = nome.size;
  P.push({ t: 'text', id: 'txt:sala', x: x0, y: yT, txt: nome.txt, size: sT, color: '#0a0a0a' });
  alvoTexto(alvos, ps, 'sala', 'Nome da sala', salaPad, x0, yT, sT, false);
  const xb = L + m(22.55);   // as linhas saem da beira da faixa azul
  P.push({ t: 'line', x1: xb, y1: T + m(127.64), x2: L + m(197.42), y2: T + m(127.64), stroke: '#48b5f9', sw: m(0.38) });
  P.push({ t: 'line', x1: xb, y1: T + m(130.44), x2: L + m(130.03), y2: T + m(130.44), stroke: claro, sw: m(0.41) });
  const sL = 36.7 * s, passo = m(14.73);
  [['os', 'JOB: ', meta.os], ['cliente', 'Cliente: ', meta.cliente], ['local', 'Local: ', meta.local]].forEach(([ch, rot, pad], i) => {
    const v = textoDe(ps, ch, pad || ''), yb = T + m(153.0) + i * passo;
    if (!v) return;
    const c = caber(rot + v, yb, sL);
    P.push({ t: 'text', id: 'txt:' + ch, x: x0, y: yb, txt: c.txt, size: c.size, color: '#0a0a0a' });
    alvos.push({ tipo: 'texto', chave: ch, nome: rot.replace(': ', ''), padrao: pad || '', valor: v, x: x0, y: yb - sL * MM_PT * 0.85, w: larguraTexto(c.txt, c.size, false), h: sL * MM_PT * 1.15 });
  });
  notasDaFolha(P, alvos, ps, 'titulo', F, Math.max(1, H / 210));   // os textos livres no tamanho das outras folhas
  moverTextos(P, alvos, (ps.cfg.layout || {}).titulo);
  return { tipo: 'titulo', prims: P, formato: F, escala: 0, area: { x: MG, y: MG, w: W - 2 * MG, h: H - 2 * MG }, alvos };
}

/* A escala do desenho da sala na folha (mm por m) e as medidas que ela usa — a MESMA conta nas folhas de AC, de
 * Sinal e na de lotes (pedido do Caio, 08/12/2026: "deixa na mesma escala da parte de AC e sinal").
 * k = o U da prancha; modo = 'ac' | 'sinal' | 'ambos' (o zoom é o da folha desse modo). */
function escalaDaSala(ps, area, modo, k) {
  const its = ps.telas.map((it, ti) => ({ it, ti })).filter(o => o.it.pl);
  if (!its.length) return null;
  // processadora alta (H9, H15) ganha mais espaço embaixo das telas (a H15 é da largura do CVT: precisa de mais)
  const mProc = modo !== 'ac' ? modeloProcessadora(ps.cfg.processadora) : null, aP = mProc ? PROCESSADORAS[mProc].alt : 0;
  const alta = aP > 1 ? 26 * k : aP > 0.6 ? 12 * k : 0;
  const hBaixo = Math.min(area.h * (aP > 1 ? 0.6 : alta ? 0.54 : 0.46), 58 * k + alta);
  const pos = posicoesDaSala(ps);
  const x0m = Math.min(...its.map(o => pos.get(o.it)));
  const x1m = Math.max(...its.map(o => pos.get(o.it) + o.it.pl.largura_m));
  const totW = Math.max(0.5, x1m - x0m);
  const maxH = Math.max(...its.map(o => o.it.pl.altura_m));
  const hNome = its.length > 1 ? 5 * k : 0;
  // o tamanho do desenho na folha (projeto.layout[folha].zoom; 1 = o que cabe) — a escala do carimbo acompanha
  const zoom = Math.min(3, Math.max(0.3, +(((ps.cfg.layout || {})[modo]) || {}).zoom || 1));
  const s = Math.min(area.w / totW, (area.h - hBaixo - hNome) / maxH) * zoom;
  return { its, pos, x0m, totW, maxH, hNome, hBaixo, s };
}

/* desenha a sala na área; k = tamanho dos aparelhos e letras (o U da prancha). Devolve a escala (mm por m). */
function salaTecnica(P, ps, area, modo, k, alvos = []) {
  const E = escalaDaSala(ps, area, modo, k);
  if (!E) return 0;
  const { its, pos, x0m, totW, maxH, hNome, hBaixo, s } = E;
  // folha única ("AC e Sinal", sala pequena): os dois desenhos embaixo do painel — o rack na metade da
  // esquerda e a controladora → processadora na da direita
  const comAC = modo !== 'sinal', comSinal = modo !== 'ac', juntas = modo === 'ambos';
  const yTop = area.y + Math.max(0, (area.h - (hNome + maxH * s + hBaixo)) / 2);
  let yBase = yTop + hNome + maxH * s;
  const xIni = area.x + (area.w - totW * s) / 2;
  const geo = its.map(({ it, ti }) => {
    const w = it.pl.largura_m * s, h = it.pl.altura_m * s, x = xIni + (pos.get(it) - x0m) * s;
    return { it, ti, pl: it.pl, x0: x, y0: yBase - h, w, h, xm: x + w / 2 };
  });
  const lay = (ps.cfg.layout && ps.cfg.layout[modo]) || {};
  for (const g of geo) {
    const p = lay['tela:' + (g.it.tela && g.it.tela.id)];
    if (!p || !Number.isFinite(+p.fx) || !Number.isFinite(+p.fy)) continue;
    const xc = Math.min(area.x + area.w - g.w / 2, Math.max(area.x + g.w / 2, area.x + +p.fx * area.w));
    g.x0 = xc - g.w / 2; g.xm = xc;
    g.y0 = Math.min(area.y + area.h - g.h, Math.max(area.y + hNome, area.y + +p.fy * area.h));
  }
  yBase = Math.max(...geo.map(g => g.y0 + g.h));   // embaixo da tela mais baixa
  // onde cada porta liga: "ti:n" → { c: nº da controladora na sala, p: saída dela }
  const ondeLiga = new Map();
  for (const c of (ps.processamento && ps.processamento.ctrls) || []) c.saidas.forEach((p, k) => { if (p) ondeLiga.set(p.ti + ':' + p.n, { c: c.nf || c.n, p: k + 1 }); });
  // onde cada circuito liga: "ti:n" → nº da régua na sala (R1, R2…)
  const ondeRegua = new Map();
  for (const r of ps.reguasSala || []) for (const f of r.refs || []) ondeRegua.set(f.ti + ':' + f.n, r.n);
  for (const g of geo) {
    const idT = g.it.tela && g.it.tela.id;
    alvos.push({ tipo: 'tela', chave: 'tela:' + idT, nome: g.it.nome || 'Painel', x: g.x0, y: g.y0, w: g.w, h: g.h });
    gradeTecnica(P, g, modo, ondeLiga, alvos, ondeRegua);
    if (geo.length > 1) {
      // nome, medida e a resolução de cada painel (com 2+ painéis o carimbo só tem o total); encolhe até 60% antes de cortar
      const pxT = g.pl.px_l ? ` · ${fmtNum(g.pl.colunas * g.pl.px_l)} × ${fmtNum(g.pl.linhas * g.pl.px_a)} px` : '';
      const pad = `${g.it.nome || 'Painel'} · ${n2t(g.pl.largura_m)} x ${n2t(g.pl.altura_m)} m${pxT}`, t0 = textoDe(ps, 'tela:' + idT, pad);
      const maxW = Math.max(g.w * 1.2, 24 * k), w0 = larguraTexto(t0, 6.5 * k, true);
      const sz = w0 > maxW ? Math.max(6.5 * k * 0.6, 6.5 * k * maxW / w0) : 6.5 * k, txt = corta(t0, maxW, sz, true);
      P.push({ t: 'text', id: 'txt:tela:' + idT, x: g.xm, y: g.y0 - 1.6 * k, txt, size: sz, bold: true, align: 'center', color: '#111827' });
      alvoTexto(alvos, ps, 'tela:' + idT, 'Nome do painel na folha', pad, g.xm, g.y0 - 1.6 * k, sz, true, 'center');
    }
  }
  const xMin = area.x, xMax = area.x + area.w, xMeio = (xMin + xMax) / 2;
  const acMin = xMin, acMax = juntas ? xMeio - 4 * k : xMax, siMin = juntas ? xMeio + 4 * k : xMin, siMax = xMax;
  const yBusAC = yBase + Math.min(8 * k, hBaixo * 0.15), yRack = yBase + hBaixo * 0.42;
  // onde o usuário arrastou cada aparelho na prancha (frações da área de desenho, por tipo de folha);
  // sem isso, o lugar automático. Os cabos são refeitos a partir do lugar.
  const doUsuario = (chave, x, y, w, h) => {
    const p = lay[chave];
    if (!p || !Number.isFinite(+p.fx) || !Number.isFinite(+p.fy)) return { x, y };
    return {
      x: Math.min(area.x + area.w - w / 2, Math.max(area.x + w / 2, area.x + +p.fx * area.w)),
      y: Math.min(area.y + area.h - h, Math.max(yBase + 2 * k, area.y + +p.fy * area.h)), manual: true
    };
  };
  if (comAC) {
    // fino: o powercon de cada circuito descendo do painel até a prolonga Steck; grosso: a prolonga até o rack
    const fino = 0.24 * k, grosso = 0.6 * k, pw = 1.9 * k;
    const yBus = yBusAC;
    const larg = rk => ((RACKS[rk.tipo] || 9) === 12 ? 1.75 : 1.36);   // rack de 12 é mais largo (4 colunas)
    const propMax = Math.max(1.36, ...ps.racks.map(larg));
    const caber = area.w / Math.max(1, ps.racks.length * 1.6);
    const rackH = Math.min(17 * k, hBaixo * 0.36, caber / propMax), rackW = rackH * propMax;
    const yR = yRack;
    // as réguas da sala (uma régua pode juntar circuitos de mais de uma tela)
    const reg = new Map(), geoDe = new Map(geo.map(g => [g.ti, g])), repetida = new Map();
    for (const r of ps.reguasSala || []) {
      const xs = [], pes = [];
      for (const { ti, n } of r.refs || []) {
        const g = geoDe.get(ti), c = g && g.pl.energia.circuitos[n - 1];
        if (!c) continue;
        const col = c.caminho[0][0], cw = g.w / g.pl.colunas, chave = ti + ':' + col, q = repetida.get(chave) || 0;
        repetida.set(chave, q + 1);
        xs.push(g.x0 + (col + 0.5) * cw - q * Math.min(cw * 0.22, 1.6)); pes.push(g.y0 + g.h);
      }
      if (!xs.length) continue;
      const xm = (Math.min(...xs) + Math.max(...xs)) / 2;
      xs.forEach((xx, i) => P.push({ t: 'line', x1: xx, y1: pes[i] + 0.4, x2: xx, y2: yBus, stroke: '#111111', sw: fino }));
      if (xs.length > 1) P.push({ t: 'line', x1: Math.min(...xs), y1: yBus, x2: Math.max(...xs), y2: yBus, stroke: '#111111', sw: fino });
      reg.set(r.n, { xm });
    }
    const racks = ps.racks.map(rk => {
      const rs = rk.reguas.map(q => reg.get(q.rg)).filter(Boolean);
      return Object.assign({}, rk, { rs, x: rs.length ? rs.reduce((a, r) => a + r.xm, 0) / rs.length : (acMin + acMax) / 2 });
    });
    espalhar(racks, rackW, acMin, acMax);
    const yTip = yBus + pw * 1.12;
    for (const rk of racks) {
      const nS = RACKS[rk.tipo] || 9, w = rackH * larg(rk), chave = 'rack:' + (rk.id || rk.n);
      const pr = doUsuario(chave, rk.x, yR, w, rackH * 1.14 + 4.5 * k);
      rk.x = pr.x;
      const yRk = Math.max(yTip + 3 * k, pr.y);
      alvos.push({ tipo: 'rack', chave, nome: 'Rack ' + rk.n, x: rk.x - w / 2, y: yRk, w, h: rackH * 1.14 });
      const padR = `Rack ${rk.n} · ${nS} saídas · ${rk.reguas.length} régua${rk.reguas.length === 1 ? '' : 's'}`;
      const socks = rackTecnico(P, rk.x, yRk, w, rackH, rk.tipo, textoDe(ps, 'rotulo:' + chave, padR), k, 'txt:rotulo:' + chave);
      alvoTexto(alvos, ps, 'rotulo:' + chave, 'Nome do rack', padR, rk.x, yRk + rackH * 1.14 + 3.6 * k, 6.5 * k, false, 'center');
      // rack de 9: balanceado na vertical — as réguas descem pela coluna (uma em cada fase)
      // rack de 12: as fases andam na horizontal (R S T R…) — as réguas vão na ordem das tomadas
      const lig = nS === 9 ? tomadasVerticais(rk.rs, socks, rk.x, w, yTip, yRk, k)
        : nS === 12 ? tomadasHorizontais(rk.rs, socks, rk.x, w, yTip, yRk, k) : tomadasDoRack(rk.rs, socks, rk.x, w);
      // quem desce por cima: um nível de passagem para cada um, sem cruzar (o que vai mais longe passa mais alto)
      const dir = lig.filter(l => l.lado === 'cima' && l.s.x > l.r.xm + 0.3).sort((a, b) => a.r.xm - b.r.xm);
      const esq = lig.filter(l => l.lado === 'cima' && l.s.x < l.r.xm - 0.3).sort((a, b) => b.r.xm - a.r.xm);
      const niveis = Math.max(dir.length, esq.length);
      const passo = Math.min(2 * k, (yRk - yTip) / (niveis + 2));
      dir.forEach((l, i) => { l.y = yRk - passo * (1 + i); });
      esq.forEach((l, i) => { l.y = yRk - passo * (1 + i); });
      for (const l of lig) {
        const { r, s: t } = l, m2 = t.m / 2;
        const pts = l.pts ? l.pts : l.lado === 'esq' ? [[r.xm, yTip], [r.xm, t.y], [t.x - m2, t.y]]
          : l.lado === 'dir' ? [[r.xm, yTip], [r.xm, t.y], [t.x + m2, t.y]]
          : l.y != null ? [[r.xm, yTip], [r.xm, l.y], [t.x, l.y], [t.x, t.y - m2]]
          : [[r.xm, yTip], [r.xm, l.y = (yTip + yRk) / 2], [t.x, l.y], [t.x, t.y - m2]];
        P.push({ t: 'poly', pts, stroke: '#111111', sw: grosso });
      }
      // prolonga sem tomada livre (rack cheio): desce até o rack
      for (const r of rk.rs) if (!lig.some(l => l.r === r)) P.push({ t: 'poly', pts: [[r.xm, yTip], [r.xm, yRk]], stroke: '#111111', sw: grosso });
      for (const r of rk.rs) plugueSteck(P, r.xm, yBus, pw);
    }
  }
  if (comSinal) {
    const yBusS = juntas ? yBusAC + 4 * k : yBase + Math.min(7 * k, hBaixo * 0.13);
    const bkpDe = new Map(((ps.processamento && ps.processamento.bkps) || []).map(b => [b.de, b]));
    const lista = ((ps.processamento && ps.processamento.ctrls) || []).flatMap(c => (bkpDe.has(c) ? [c, bkpDe.get(c)] : [c]));
    const cW = Math.min(30 * k, Math.max(18 * k, (siMax - siMin) / Math.max(1, lista.length * 1.6)));
    const yBusB = yBusS + 2.2 * k, vermelho = '#dc2626';   // o barramento da reserva, um pouco abaixo do principal
    const yC = juntas ? yRack : yBase + hBaixo * 0.3;
    // cada controladora: as portas ligadas nela descem até um barramento e dele até a controladora
    const geoDe = new Map(geo.map(g => [g.ti, g])), repetida = new Map();
    // os cabos de cada aparelho: os principais (da bolinha verde) e os de reserva (da vermelha, 1B…) — os da gêmea
    // BKP ou, com a reserva na mesma CVT, os das saídas que sobram dela
    const cabosDe = c => c.saidas.map(p => (p ? { p, bk: !!c.bkp } : null)).filter(Boolean)
      .concat((c.reservas || []).map(r => ({ p: r.p, bk: true })));
    const bolaDe = (bk, pt) => (bk ? pt.caminho[pt.caminho.length - 1] : pt.caminho[0]);
    // todo cabo vai até a bolinha dele (verde = principal, vermelha = reserva): rotasAteBolinhas diz por onde
    const bolas = [], telaG = new Map();
    for (const c of lista) for (const { p, bk } of cabosDe(c)) {
      const g = geoDe.get(p.ti), pt = g && g.pl.dados.portas[p.n - 1];
      if (!pt || !g.cy) continue;
      if (!telaG.has(g)) {
        const cw = g.w / g.pl.colunas;
        telaG.set(g, { cx: g.cx, cy: g.cy, r: g.rr || 0, x0: g.x0, w: g.w, cw, linhas: g.pl.linhas, colunas: g.pl.colunas, passo: Math.max(0.6 * k, Math.min(cw * 0.07, 1.8 * k)) });
      }
      const [col, lin] = bolaDe(bk, pt);
      bolas.push({ chave: (bk ? 'b:' : 'p:') + p.ti + ':' + p.n, tela: telaG.get(g), col, lin, bk });
    }
    const subida = rotasAteBolinhas(bolas);
    // cada cor desce até o barramento dela (preto: principais; vermelho, um pouco abaixo: reservas) e dele vai até o
    // aparelho — a CVT com a reserva na mesma recebe os dois
    const ctrls = lista.map(c => {
      const vias = [];
      for (const bk of [false, true]) {
        const xs = [], pes = [], yb = bk ? yBusB : yBusS, cor = bk ? vermelho : '#111827';
        for (const { p } of cabosDe(c).filter(q => q.bk === bk)) {
          const g = geoDe.get(p.ti), pt = g && g.pl.dados.portas[p.n - 1];
          if (!pt) continue;
          const sb = subida.get((bk ? 'b:' : 'p:') + p.ti + ':' + p.n);
          if (sb) {
            if (sb.pts) P.push({ t: 'poly', pts: sb.pts, stroke: cor, sw: 0.25 * k });
            xs.push(sb.x); pes.push(sb.y - 0.4);
            continue;
          }
          // bolinha na fileira de baixo: o cabo sai da borda, embaixo dela
          const col = bolaDe(bk, pt)[0], cw = g.w / g.pl.colunas, chave = p.ti + ':' + col, q = repetida.get(chave) || 0;
          repetida.set(chave, q + 1);
          xs.push((g.cx ? g.cx(col) : g.x0 + (col + 0.5) * cw) - q * Math.min(cw * 0.22, 1.6)); pes.push(g.y0 + g.h);
        }
        if (!xs.length) continue;
        xs.forEach((xx, i) => P.push({ t: 'line', x1: xx, y1: pes[i] + 0.4, x2: xx, y2: yb, stroke: cor, sw: 0.25 * k }));
        const a = Math.min(...xs), b = Math.max(...xs);
        if (xs.length > 1) P.push({ t: 'line', x1: a, y1: yb, x2: b, y2: yb, stroke: cor, sw: 0.25 * k });
        vias.push({ a, b, xb: (a + b) / 2, yb, cor });
      }
      const g0 = c.tela != null ? geoDe.get(c.tela) : null;
      if (!vias.length) return { c, x: g0 && !juntas ? g0.xm : (siMin + siMax) / 2, vias };
      return { c, x: (Math.min(...vias.map(v => v.a)) + Math.max(...vias.map(v => v.b))) / 2, vias };
    });
    espalhar(ctrls, cW, siMin, siMax);
    for (const c of ctrls) {
      // a controladora automática é reconhecida pela tela e pela 1ª porta dela (o id muda quando outra tela ganha uma)
      c.chave = chaveCtrl(ps, c.c);
      const p = doUsuario(c.chave, c.x, yC, cW, 9 * k);
      c.x = p.x; c.y = Math.max(yBusB + 3 * k, p.y);
    }
    let baixoC = yC;   // onde acabam as controladoras e as legendas delas
    for (const cc of ctrls) {
      const c = cc, ct = cc.c, nome = (CONTROLADORAS[ct.tipo] || {}).nome || 'Controladora';
      // legenda: as saídas (o mesmo nº da bolinha no painel) → qual painel. Saídas seguidas do mesmo painel
      // juntas: "P1–P4: Central"; misturado: "P1–P2: Central · P3: Lateral"
      const nomeT = ti => (ps.telas[ti] && ps.telas[ti].nome) || 'Painel';
      const nomes = [];
      for (let i = 0; i < ct.saidas.length; i++) {
        const p = ct.saidas[i];
        if (!p) continue;
        let j = i;
        while (ct.saidas[j + 1] && ct.saidas[j + 1].ti === p.ti) j++;
        const B_ = ct.bkp ? 'B' : '';   // a reserva liga nas bolinhas vermelhas: 1B, 2B…
        nomes.push((j > i ? `P${i + 1}${B_}–P${j + 1}${B_}` : `P${i + 1}${B_}`) + ': ' + nomeT(p.ti));
        i = j;
      }
      // reserva na mesma CVT: em vermelho, embaixo — a saída → a bolinha vermelha da principal ("P5–P8: reserva 1B–4B")
      const rs = (ct.reservas || []).map(r => ({ k: r.k, m: ct.saidas.indexOf(r.p) + 1 })).sort((a, b) => a.k - b.k), nomesR = [];
      for (let i = 0; i < rs.length; i++) {
        let j = i;
        while (rs[j + 1] && rs[j + 1].k === rs[j].k + 1 && rs[j + 1].m === rs[j].m + 1) j++;
        nomesR.push(j > i ? `P${rs[i].k + 1}–P${rs[j].k + 1}: reserva ${rs[i].m}B–${rs[j].m}B` : `P${rs[i].k + 1}: reserva ${rs[i].m}B`);
        i = j;
      }
      // um cabo por cor até o aparelho; com as duas cores, o preto entra um pouco à esquerda e o vermelho à direita
      c.vias.forEach((v, i) => {
        const dx = c.vias.length > 1 ? (i ? 1 : -1) * Math.min(1.5 * k, cW * 0.08) : 0, ym = (v.yb + c.y) / 2;
        P.push({ t: 'poly', pts: [[v.xb, v.yb], [v.xb, ym], [c.x + dx, ym], [c.x + dx, c.y]], stroke: v.cor, sw: 0.3 * k });
      });
      // o aparelho (MCTRL660, Taurus, CVT…) desenhado pela frente real dele
      const d = desenhaControladora(P, ct.tipo, c.x, c.y, cW);
      c.w = d.w; c.h = d.h;
      // as legendas ficam na largura da caixa: o cabo até a processadora sai pelo lado, sem passar por cima delas
      const padC = `${nomeCtrl(ct)} · ${ct.usadas} porta${ct.usadas === 1 ? '' : 's'}`;
      P.push({ t: 'text', id: 'txt:rotulo:' + c.chave, x: c.x, y: c.y + d.h + 3.2 * k, txt: corta(textoDe(ps, 'rotulo:' + c.chave, padC), cW * 0.95, 5.5 * k), size: 5.5 * k, align: 'center', color: '#111827' });
      alvoTexto(alvos, ps, 'rotulo:' + c.chave, 'Nome da controladora', padC, c.x, c.y + d.h + 3.2 * k, 5.5 * k, false, 'center');
      if (nomes.length) P.push({ t: 'text', x: c.x, y: c.y + d.h + 6 * k, txt: corta(nomes.join(' · '), cW * 0.95, 4.4 * k), size: 4.4 * k, align: 'center', color: '#475569' });
      if (nomesR.length) P.push({ t: 'text', x: c.x, y: c.y + d.h + (nomes.length ? 8.6 : 6) * k, txt: corta(nomesR.join(' · '), cW * 0.95, 4.4 * k), size: 4.4 * k, align: 'center', color: vermelho });
      baixoC = Math.max(baixoC, c.y + d.h + ((nomes.length ? 7 : 4.4) + (nomesR.length ? 2.6 : 0)) * k);
      const la = Math.max(d.w, cW * 0.95);
      // a reserva só muda de lugar (o tipo e as ligações são os da principal)
      alvos.push({ tipo: ct.bkp ? 'ctrlbkp' : 'ctrl', id: ct.bkp ? '' : ct.id, chave: c.chave, nome: nomeCtrl(ct) + ' · ' + nome + (ct.bkp ? ' (reserva: segue a principal)' : ''), x: c.x - la / 2, y: c.y, w: la, h: d.h });
    }
    for (const p of (ps.processamento && ps.processamento.soltas) || []) {
      const g = geoDe.get(p.ti), pt = g && g.pl.dados.portas[p.n - 1];
      if (!pt) continue;
      const col = pt.caminho[0][0], x = g.cx ? g.cx(col) : g.x0 + (col + 0.5) * (g.w / g.pl.colunas), y1 = yBusS + 2.5 * k;
      P.push({ t: 'line', x1: x, y1: g.y0 + g.h + 0.4, x2: x, y2: y1, stroke: '#dc2626', sw: 0.3 * k });
      P.push({ t: 'circle', x, y: y1 + 0.8 * k, r: 0.8 * k, stroke: '#dc2626', sw: 0.3 * k });
      P.push({ t: 'text', x: x + 1.3 * k, y: y1 + 1.4 * k, txt: 'solta', size: 4.4 * k, bold: true, color: '#dc2626' });
    }
    // a processadora vem antes da controladora: com 2+ telas, ou com CVT (o CVT recebe a fibra da série H), ela
    // aparece mesmo sem modelo escolhido
    const temFibra = ctrls.some(c => (CONTROLADORAS[c.c.tipo] || {}).fibra);
    const proc = ps.sem_proc ? '' : ps.cfg.processadora || (geo.length > 1 || temFibra ? 'Processadora' : '');
    if (proc) {
      // processadora H: o desenho da série H, na altura do modelo (encolhe se não couber até o carimbo)
      const mod = modeloProcessadora(proc), alt = mod ? PROCESSADORAS[mod].alt : 13 / 34;
      let yP = baixoC + 5 * k;
      // a série H é de rack 19", como a controladora/CVT: a mesma largura da caixa delas, se couber até o fim da área
      const livre = Math.max(8 * k, Math.max(yBase + hBaixo, area.y + area.h) - yP - 6 * k);
      const pW = Math.max(12 * k, Math.min(mod ? Math.max(cW, 24 * k) : 34 * k, livre / alt)), pH = pW * alt;
      const xRef = juntas && ctrls.length ? ctrls.reduce((a, c) => a + c.x, 0) / ctrls.length : (geo[0].x0 + geo[geo.length - 1].x0 + geo[geo.length - 1].w) / 2;
      let xP = Math.min(siMax - pW / 2, Math.max(siMin + pW / 2, xRef));
      const pp = doUsuario('proc', xP, yP, pW, pH + 6 * k);
      xP = pp.x; yP = pp.y;
      alvos.push({ tipo: 'proc', chave: 'proc', nome: 'Processadora', x: xP - pW / 2, y: yP, w: pW, h: pH });
      const yJ = pp.manual ? yP - 3 * k : (baixoC + yP) / 2;
      // cada controladora liga pelo lado (o cabo não passa por cima das legendas); a fibra (CVT) é preta e
      // mais grossa, com "fibra" escrito ao lado
      for (const c of ctrls) {
        const fib = !!(CONTROLADORAS[c.c.tipo] || {}).fibra, ym = c.y + c.h / 2, xl = c.x + cW * 0.5 + 0.8 * k;
        P.push({ t: 'poly', pts: [[c.x + c.w / 2, ym], [xl, ym], [xl, yJ], [xP, yJ]], stroke: '#111111', sw: (fib ? 0.75 : 0.3) * k });
        if (fib) P.push({ t: 'text', x: xl + 0.9 * k, y: (ym + yJ) / 2 + 1.2 * k, txt: 'fibra', size: 4.4 * k, bold: true, color: '#111111' });
      }
      P.push({ t: 'line', x1: xP, y1: yJ, x2: xP, y2: yP, stroke: '#111111', sw: (ctrls.some(c => (CONTROLADORAS[c.c.tipo] || {}).fibra) ? 0.75 : 0.3) * k });
      if (mod) {
        desenhaProcessadoraH(P, mod, xP, yP, pW);
        P.push({ t: 'text', id: 'txt:rotulo:proc', x: xP, y: yP + pH + pW * 0.012 + 4.2 * k, txt: textoDe(ps, 'rotulo:proc', 'Processadora ' + mod), size: 6.5 * k, bold: true, align: 'center', color: '#111827' });
        alvoTexto(alvos, ps, 'rotulo:proc', 'Nome da processadora', 'Processadora ' + mod, xP, yP + pH + pW * 0.012 + 4.2 * k, 6.5 * k, true, 'center');
      } else {
        // outra processadora: a caixa genérica, com a tela azul e os botões
        P.push({ t: 'rect', x: xP - pW / 2, y: yP, w: pW, h: pH, fill: '#374151', stroke: '#111827', sw: 0.35 * k, r: 1 * k });
        P.push({ t: 'rect', x: xP - pW * 0.32, y: yP + pH * 0.22, w: pW * 0.34, h: pH * 0.5, fill: '#60a5fa' });
        for (let i = 0; i < 3; i++) P.push({ t: 'rect', x: xP + pW * 0.1 + i * pW * 0.09, y: yP + pH * 0.3, w: pW * 0.06, h: pH * 0.12, fill: '#d1d5db' });
        P.push({ t: 'rect', x: xP - pW / 2 + 1.2 * k, y: yP + pH, w: 1.6 * k, h: 1.2 * k, fill: '#111827' });
        P.push({ t: 'rect', x: xP + pW / 2 - 2.8 * k, y: yP + pH, w: 1.6 * k, h: 1.2 * k, fill: '#111827' });
        P.push({ t: 'text', id: 'txt:rotulo:proc', x: xP, y: yP + pH + 4.6 * k, txt: textoDe(ps, 'rotulo:proc', proc), size: 6.5 * k, bold: true, align: 'center', color: '#111827' });
        alvoTexto(alvos, ps, 'rotulo:proc', 'Nome da processadora', proc, xP, yP + pH + 4.6 * k, 6.5 * k, true, 'center');
      }
    }
  }
  return s;
}

function juntarNomes(nomes) {
  const ns = nomes.filter(Boolean);
  if (ns.length <= 1) return ns[0] || '';
  const pal = ns.map(n => n.split(' '));
  let k = 0;
  while (pal.every(p => p.length > k + 1 && p[k] === pal[0][k])) k++;
  const pre = k ? pal[0].slice(0, k).join(' ') + ' ' : '';
  const fins = ns.map((n, i) => (k ? pal[i].slice(k).join(' ') : n));
  return pre + fins.slice(0, -1).join(', ') + ' e ' + fins[fins.length - 1];
}
/* "2 Painéis de Led (Lateral esq. e dir.) – 4,5 x 2,5 m + Painel de Led (Central) – 18 x 3,5 m" */
export function descricaoDasTelas(ps, titulo) {
  const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const util = n => n && norm(n) !== norm(titulo) && !/^(painel|tela|screen)( de led)?( \d+)?$/i.test(String(n).trim());
  const grupos = [];
  for (const it of ps.telas.filter(t => t.pl)) {
    const med = `${n2t(it.pl.largura_m)} x ${n2t(it.pl.altura_m)} m`;
    const g = grupos.find(x => x.med === med);
    if (g) g.nomes.push(it.nome); else grupos.push({ med, nomes: [it.nome] });
  }
  return grupos.map(g => {
    const nomes = juntarNomes(g.nomes.filter(util));
    return `${g.nomes.length > 1 ? g.nomes.length + ' Painéis de Led' : 'Painel de Led'}${nomes ? ' (' + nomes + ')' : ''} – ${g.med}`;
  }).join(' + ');
}

/* ---------------- a prancha do Projetech Calculator (igual) ---------------- */
/* a moldura e as medidas fixas da folha — as do Calculator (U: o A4 vira a unidade) */
function quadro(F) {
  const PW = F.w, PH = F.h, MG = 8, U = Math.max(1, PH / 210);
  const blockH = 23 * U, blockTop = PH - MG - blockH;
  return { PW, PH, MG, U, blockH, blockTop, drawTop: MG + 8 * U, drawBottom: blockTop - 4 * U };
}

/* o carimbo do Calculator: logo | três colunas de dados | identificação | O.S. e folha */
function carimbo(P, Q, { grupos, esq, dir, com, numero, total, razaoLogo, alvos, ps }) {
  const { MG, U, PW } = Q;
  const cbY = Q.blockTop, cbH = Q.blockH, cbW = PW - 2 * MG, LOGO_MIN = (U > 1 ? 52 : 42) * U, PAD = 3.6 * U;
  const LBL = 0.70, CS = 0.13 * U, BUL = 2.2 * U, SEP = 1.8 * U;
  const largRotulo = (fs, rot) => BUL + larguraTexto(rot.toUpperCase(), fs * LBL, false, CS);
  const largDado = (fs, rot, val) => largRotulo(fs, rot) + SEP + larguraTexto(String(val || '—'), fs, true) + PAD;
  const largPar = (fs, r, v) => larguraTexto(r + ': ', fs, false) + larguraTexto(String(v || '—'), fs, true) + PAD;
  const medir = fs => {
    const g = grupos.map(col => col.reduce((mx, r) => Math.max(mx, largDado(fs, r[0], r[1])), 0));
    const e = esq.reduce((mx, r) => Math.max(mx, largPar(fs, r[0], r[1])), 0);
    const d = dir.reduce((mx, r) => Math.max(mx, largPar(fs, r[0], r[1])), 0);
    const c = Math.max(largPar(fs, com[0], com[1]), 15 * U);
    return { g, e, d, c, total: g[0] + g[1] + g[2] + e + d + c + LOGO_MIN };
  };
  let FS = 6.8 * U, med = medir(FS);
  while (FS > 4.8 * U && med.total > cbW) { FS -= 0.1; med = medir(FS); }
  grupos = grupos.map(col => col.slice().sort((a, b) => largDado(FS, a[0], a[1]) - largDado(FS, b[0], b[1])));
  const wD = med.g, wE = med.e, wDi = med.d, wF = med.c;
  const wLogo = cbW - (wD[0] + wD[1] + wD[2]) - wE - wDi - wF;
  const xLogo = MG, x0d = MG + wLogo;
  const xD = [x0d, x0d + wD[0], x0d + wD[0] + wD[1]];
  const xIdent = xD[2] + wD[2], xMeio = xIdent + wE, xFolha = xMeio + wDi;
  const rh = cbH / 4;
  P.push({ t: 'rect', x: MG, y: cbY, w: cbW, h: cbH, stroke: '#191919', sw: 0.35 * U });
  [xD[0], xIdent, xFolha].forEach(x => P.push({ t: 'line', x1: x, y1: cbY, x2: x, y2: cbY + cbH, stroke: '#191919', sw: 0.25 * U }));
  P.push({ t: 'line', x1: xMeio, y1: cbY, x2: xMeio, y2: cbY + cbH, stroke: '#969696', sw: 0.15 * U });
  for (let i = 1; i < 4; i++) P.push({ t: 'line', x1: xIdent, y1: cbY + i * rh, x2: xFolha, y2: cbY + i * rh, stroke: '#969696', sw: 0.15 * U });
  P.push({ t: 'line', x1: xFolha, y1: cbY + rh, x2: PW - MG, y2: cbY + rh, stroke: '#969696', sw: 0.15 * U });
  const par = (rot, valor, x0, yb, maxW, cp) => {
    const lw = larguraTexto(rot + ': ', FS, false);
    P.push({ t: 'text', x: x0, y: yb, txt: rot + ': ', size: FS, color: '#696969' });
    P.push({ t: 'text', x: x0 + lw, y: yb, txt: corta(valor || '—', maxW - lw, FS, true), size: FS, bold: true, color: '#191919' });
    if (alvos && cp && cp[2]) { const mm = FS * MM_PT; alvos.push({ tipo: 'texto', fixo: true, chave: cp[2], nome: rot, padrao: cp[3], valor: valor || '', x: x0, y: yb - mm * 0.9, w: maxW, h: mm * 1.25 }); }
  };
  const parDado = (rot, valor, x0, yb, maxW) => {
    P.push({ t: 'circle', x: x0 + 0.75 * U, y: yb - 0.75 * U, r: 0.36 * U, fill: '#969696' });
    const tx = rot.toUpperCase();
    P.push({ t: 'text', x: x0 + BUL, y: yb, txt: tx, size: FS * LBL, color: '#8c8c8c', cs: CS });
    const lw = BUL + larguraTexto(tx, FS * LBL, false, CS);
    P.push({ t: 'text', x: x0 + lw + SEP, y: yb, txt: corta(valor || '—', maxW - lw - SEP, FS, true), size: FS, bold: true, color: '#191919' });
  };
  const passo = (cbH - 2.4 * U) / 5;
  grupos.forEach((col, i) => col.forEach((l, j) => parDado(l[0], l[1], xD[i] + 1.8 * U, cbY + 3.4 * U + j * passo, wD[i] - 2.6 * U)));
  let lh = cbH - 5 * U, lw2 = lh * (razaoLogo || 3.5);
  if (lw2 > wLogo - 4 * U) { lw2 = wLogo - 4 * U; lh = lw2 / (razaoLogo || 3.5); }
  P.push({ t: 'img', src: 'logo', x: xLogo + (wLogo - lw2) / 2, y: cbY + (cbH - lh) / 2, w: lw2, h: lh });
  for (let i = 0; i < 4; i++) {
    const yb = cbY + i * rh + rh / 2 + 0.9 * U;
    par(esq[i][0], esq[i][1], xIdent + 1.8 * U, yb, wE - 2.6 * U, esq[i]);
    par(dir[i][0], dir[i][1], xMeio + 1.8 * U, yb, wDi - 2.6 * U, dir[i]);
  }
  par(com[0], com[1], xFolha + 1.8 * U, cbY + rh / 2 + 0.9 * U, wF - 2.6 * U, com);
  const nf = numero || 1, tf = total || 1, cxF = xFolha + wF / 2, texto = tf > 1 ? `${nf}/${tf}` : String(nf);
  const yRot = cbY + rh + 3.6 * U;
  P.push({ t: 'text', x: cxF, y: yRot, txt: 'Folha:', size: FS, color: '#696969', align: 'center' });
  let fsF = (tf > 1 ? 17 : 21) * U;
  while (fsF > 9 * U && larguraTexto(texto, fsF, true) > wF - 4 * U) fsF -= 1;
  P.push({ t: 'text', x: cxF, y: (cbY + cbH + yRot + fsF * 0.254) / 2, txt: texto, size: fsF, bold: true, color: '#0a0a0a', align: 'center' });
}

/* uma folha do projeto técnico: modo 'ac' | 'sinal' | 'ambos'; formato 'a3' | '169' | 'a4' */
export function folhaTecnica(ps, modo, meta, { numero, total, razaoLogo, formato } = {}) {
  const F = FORMATOS[formato] || FORMATOS.a3;
  const Q = quadro(F), { U, MG, PW } = Q;
  const P = [];
  P.push({ t: 'rect', x: MG, y: MG, w: PW - 2 * MG, h: F.h - 2 * MG, stroke: '#1e1e1e', sw: 0.4 * U });
  const alvos = [], { sala, salaPad } = salaDaFolha(ps, meta);
  // o que é a folha, como as legendas das páginas de vista do Calculator (tudo editável na prancha)
  const titPad = TIPOS_TECNICO[modo] + (sala ? ' · ' + sala : '');
  P.push({ t: 'text', id: 'txt:titulo:' + modo, x: MG + 4 * U, y: MG + 5.6 * U, txt: textoDe(ps, 'titulo:' + modo, titPad), size: 9 * U, bold: true, color: '#464646' });
  alvoTexto(alvos, ps, 'titulo:' + modo, 'Título da folha', titPad, MG + 4 * U, MG + 5.6 * U, 9 * U, true);
  const subPad = descricaoDasTelas(ps, sala), sub = textoDe(ps, 'subtitulo', subPad);
  if (sub) {
    P.push({ t: 'text', id: 'txt:subtitulo', x: MG + 4 * U, y: MG + 9.8 * U, txt: corta(sub, PW - 2 * MG - 8 * U, 7 * U), size: 7 * U, color: '#787878' });
    alvoTexto(alvos, ps, 'subtitulo', 'Descrição dos painéis', subPad, MG + 4 * U, MG + 9.8 * U, 7 * U, false);
  }
  const area = { x: MG + 6 * U, y: MG + 13 * U, w: PW - 2 * MG - 12 * U, h: Q.drawBottom - (MG + 13 * U) };
  const esc = salaTecnica(P, ps, area, modo, U, alvos);
  const sem = ps.telas.filter(it => !it.pl).map(it => it.nome || 'tela');
  if (sem.length) P.push({ t: 'text', x: area.x, y: Q.drawBottom - 1 * U, txt: `Sem desenho (informadas em m² ou nº de gabinetes): ${sem.join(', ')}`, size: 6.5 * U, color: '#92400e' });
  carimboDaSala(P, Q, ps, meta, modo, esc, alvos, { numero, total, razaoLogo, sala, salaPad });
  notasDaFolha(P, alvos, ps, modo, F, U);
  moverTextos(P, alvos, (ps.cfg.layout || {})[modo]);
  return { tipo: modo, prims: P, formato: F, escala: esc, area, alvos };
}

/* a sala no carimbo: o nome da lista (ou da única tela), ou o escrito por cima */
function salaDaFolha(ps, meta) {
  const its = ps.telas.filter(it => it.pl);
  const salaPad = meta.sala || (its.length === 1 ? its[0].nome : '') || '';
  return { sala: textoDe(ps, 'sala', salaPad), salaPad };
}

/* o carimbo das folhas da sala: os dados de cada tipo de folha (AC, Sinal ou os dois) e os campos editáveis */
function carimboDaSala(P, Q, ps, meta, modo, esc, alvos, { numero, total, razaoLogo, sala, salaPad }) {
  const its = ps.telas.filter(it => it.pl), g0 = its[0];
  const tot = ps.telas.reduce((a, it) => ({ gab: a.gab + it.g.gabinetes, cases: a.cases + it.g.cases, kg: a.kg + it.g.peso_kg, med: a.med + it.g.potencia_med_w, max: a.max + it.g.potencia_max_w }), { gab: 0, cases: 0, kg: 0, med: 0, max: 0 });
  const pxW = its.reduce((a, it) => a + it.pl.colunas * it.pl.px_l, 0), pxH = Math.max(0, ...its.map(it => it.pl.linhas * it.pl.px_a));
  const modelos = [...new Set(ps.telas.flatMap(it => it.modelos || [it.painel.modelo]).filter(Boolean))];
  const pitch = g0 && g0.pl.px_l ? (g0.pl.largura_m / g0.pl.colunas) * 1000 / g0.pl.px_l : 0;
  // pitch de cada modelo da sala (P2.9 com P3.9: os dois)
  const pitches = [...new Set(its.filter(it => it.pl.px_l).map(it => fmtNum((it.pl.largura_m / it.pl.colunas) * 1000 / it.pl.px_l, 2)))];
  const dimensao = its.length === 1 ? `${fmtNum(g0.pl.largura_m, 2)} × ${fmtNum(g0.pl.altura_m, 2)} m` : its.length ? `${its.length} painéis` : '—';
  const escala = esc > 0 ? '1:' + fmtNum(Math.round(1000 / esc)) : '—';
  const kw = w => fmtNum(w / 1000, 2) + ' kW';
  const fisico = [['Gabinetes', fmtNum(tot.gab) + ' un'], ['Cases', fmtNum(tot.cases) + ' un'], ['Peso total', fmtNum(tot.kg, 1) + ' kg'], ['Consumo médio', kw(tot.med)], ['Consumo máximo', kw(tot.max)]];
  const ctrls = Object.entries(ps.controladoras).map(([c, q]) => q + ' × ' + CONTROLADORAS[c].nome).join(' + ');
  const cfg0 = g0 ? g0.cfg : PROJETO_PADRAO;
  // um valor por painel: iguais viram um só; diferentes ficam lado a lado (como o pitch: 650.000 / 520.000 px)
  const cada = (f, fmt) => { const v = [...new Set(its.map(it => fmt(f(it.cfg || PROJETO_PADRAO, it))))]; return v.length ? v.join(' / ') : fmt(f(PROJETO_PADRAO)); };
  const comBkp = its.filter(it => it.cfg && it.cfg.backup);
  // reserva na mesma CVT: o carimbo avisa (quem separa o material não leva a CVT BKP)
  const naMesma = comBkp.length && comBkp.every(it => it.cfg.bkp_mesma && !it.bkp_nao_coube);
  const dois = '2 por porta' + (naMesma ? ` (mesma ${comBkp.every(it => /^cvt/.test(it.cfg.controladora)) ? 'CVT' : 'controladora'})` : '');
  const caboDados = !comBkp.length ? '1 por porta' : comBkp.length === its.length ? dois : dois + ': ' + comBkp.map(it => it.nome || 'Painel').join(', ');
  const racksTxt = ps.racks.length ? ps.racks.length + ' × ' + (RACKS[ps.racks[0].tipo] || 9) + ' saídas' : '—';
  // com 2+ painéis: o total lado a lado (cada painel leva a dele em cima do desenho)
  const sinal = [[its.length > 1 ? 'Resolução total' : 'Resolução', `${fmtNum(pxW)} × ${fmtNum(pxH)} px`], ['Pixel pitch', pitches.length ? pitches.join(' / ') + ' mm' : pitch ? fmtNum(pitch, 2) + ' mm' : '—'], ['Portas', fmtNum(ps.portas)], ['Dimensão', dimensao], ['Escala', escala]];
  const lotes = modo === 'lotes' ? lotesDaSala(ps) : [];
  const grupos = modo === 'lotes'
    ? [fisico, [['Lotes', fmtNum(lotes.length)], sinal[0], sinal[1], ['Dimensão', dimensao], ['Escala', escala]],
      [['Modelo', modelos.join(' + ') || '—'], ['Placas por lote', lotes.map(l => fmtNum(l.placas)).join(' + ') || '—'], ['Cases por lote', lotes.map(l => fmtNum(l.cases)).join(' + ') || '—']]]
    : modo === 'ac'
    ? [fisico, [['Circuitos', fmtNum(ps.circuitos)], ['Réguas', fmtNum(ps.reguas)], ['Racks', racksTxt], ['Dimensão', dimensao], ['Escala', escala]],
      [['Modelo', modelos.join(' + ') || '—'], ['Limite por cabo', cada(c => c.kw_circuito, fmtKw) + ' kW'], ['Limite por régua', cada(c => c.kw_regua, fmtKw) + ' kW'], ['Réguas por rack', ps.racks.length ? ps.racks.map(k => k.reguas.length).join(' + ') : '—'], ['Processadora', ps.cfg.processadora || '—']]]
    : modo === 'sinal'
      ? [fisico, sinal, [['Modelo', modelos.join(' + ') || '—'], ['Controladora', ctrls || '—'], ['Processadora', ps.cfg.processadora || '—'], ['Limite por porta', g0 ? cada((c, it) => it.pl.dados.px_porta, fmtNum) + ' px' : '—'], ['Cabo de dados', caboDados]]]
      : [fisico, sinal, [['Modelo', modelos.join(' + ') || '—'], ['Controladora', ctrls || '—'], ['Circuitos', fmtNum(ps.circuitos)], ['Réguas', fmtNum(ps.reguas)], ['Racks', racksTxt]]];
  const tag = ((modelos[0] || '').match(/P\d+(?:[.,]\d+)?/i) || [''])[0].toUpperCase().replace(',', '.');
  // cada campo do carimbo: [rótulo, valor, chave, padrão] — o padrão vem da lista; dá para escrever por cima
  const campo = (rot, chave, padrao) => [rot, textoDe(ps, chave, padrao || ''), chave, padrao || ''];
  carimbo(P, Q, {
    grupos, alvos, ps,
    esq: [campo('Projeto', 'projeto', meta.projeto || 'Painel de LED ' + tag), campo('Local', 'local', meta.local), ['Ambiente/Sala', sala, 'sala', salaPad], campo('Responsável Técnico(a)', 'responsavel', meta.responsavel)],
    dir: [campo('Data de montagem', 'montagem', dataCurta(meta.montagem)), campo('Data de emissão', 'emissao', dataCurta(meta.emissao)), campo('Cliente', 'cliente', meta.cliente), campo('Agência', 'agencia', meta.agencia)],
    com: campo('Nº O.S', 'os', meta.os), numero, total, razaoLogo
  });
}

/* ---------------- a folha de lotes ----------------
 * Pedido do Caio (08/12/2026): "uma página no projeto pra mostrar onde, quantos e quais são os lotes" — o desenho
 * do editor (cada placa na cor do modelo dela, cotas da largura e da altura), no layout do projeto, logo depois do
 * título e na mesma escala das folhas de AC e Sinal. Lote = cada modelo de placa da sala (NT Flexível, NT Reto,
 * NT Quina…: os misturados na mesma tela ou os de telas diferentes); o mesmo modelo em duas telas é um lote só. */
export const CORES_LOTE = ['#93c5fd', '#fde047', '#86efac', '#f0abfc', '#fdba74', '#67e8f9', '#fca5a5', '#c4b5fd', '#d9f99d', '#cbd5e1'];

/* as colunas da tela onde o modelo (letra; sem mistura, 'a') aparece, em faixas seguidas:
 * [{ c0, c1, x0, x1, cheia }] — x em m da esquerda da tela; cheia = as colunas são inteiras desse modelo */
export function faixasDoModelo(pl, l) {
  const C = pl.colunas, cw = pl.largura_m / C, out = [];
  for (let c = 0; c < C; c++) {
    const bs = pl.mistura ? pl.mistura.colunas[c] : null;
    const tem = bs ? bs.some(b => b.m === l) : l === 'a', cheia = bs ? bs.every(b => b.m === l) : l === 'a';
    if (!tem) continue;
    const u = out[out.length - 1];
    if (u && u.c1 === c - 1) { u.c1 = c; u.cheia = u.cheia && cheia; } else out.push({ c0: c, c1: c, cheia });
  }
  for (const f of out) { f.x0 = +(f.c0 * cw).toFixed(3); f.x1 = +((f.c1 + 1) * cw).toFixed(3); }
  return out;
}

// a chave do lote de uma placa: o item do catálogo (o mesmo modelo em telas diferentes é o mesmo lote)
const dadosDoModelo = (it, l) => (it.pl && it.pl.mistura ? it.pl.mistura.modelos[l] : it.painel) || {};
const chaveDoLote = (it, l) => { const c = it.cat && it.cat[l]; return (c && c.id) || dadosDoModelo(it, l).modelo || 'painel'; };

/* Os lotes da sala, na ordem em que aparecem (telas da esquerda para a direita; na tela, a, b, c, d):
 * [{ chave, nome, cor, placas, cases, m2, onde: [{ ti, nome, letra, faixas }] }] */
export function lotesDaSala(ps) {
  const lotes = [], porChave = new Map();
  ps.telas.forEach((it, ti) => {
    const pl = it.pl;
    if (!pl) return;
    const mx = pl.mistura;
    for (const l of mx ? Object.keys(mx.modelos) : ['a']) {
      const n = mx ? mx.n[l] || 0 : pl.gabinetes;
      if (!n) continue;
      const d = dadosDoModelo(it, l), cat = it.cat && it.cat[l], chave = chaveDoLote(it, l);
      let lote = porChave.get(chave);
      if (!lote) {
        lote = { chave, nome: (cat && cat.nome) || d.modelo || 'Painel', cor: CORES_LOTE[lotes.length % CORES_LOTE.length], placas: 0, cases: 0, m2: 0, onde: [] };
        porChave.set(chave, lote);
        lotes.push(lote);
      }
      lote.placas += n;
      lote.cases += num(d.por_case) ? Math.ceil(n / num(d.por_case)) : 0;
      lote.m2 = +(lote.m2 + n * (num(d.larg_m) || 0.5) * (num(d.alt_m) || 0.5)).toFixed(3);
      lote.onde.push({ ti, nome: it.nome || '', letra: l, faixas: faixasDoModelo(pl, l) });
    }
  });
  return lotes;
}

// "a, b e c"
const juntarE = xs => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1] : xs[0] || '');
/* Onde vai o lote, em texto: "0–2 m (col. 1–4) e 43–45 m (col. 87–90)"; "a tela inteira"; com 2+ painéis na sala,
 * o nome do painel na frente ("Central: …; Lateral esq.: a tela inteira") */
export function ondeDoLote(lote, ps) {
  const multi = ps.telas.filter(it => it.pl).length > 1;
  return lote.onde.map(o => {
    const pl = ps.telas[o.ti].pl, fs = o.faixas, f0 = fs[0];
    const inteira = fs.length === 1 && f0.c0 === 0 && f0.c1 === pl.colunas - 1 && f0.cheia;
    let txt = inteira ? 'a tela inteira'
      : juntarE(fs.slice(0, 4).map(f => `${n2t(f.x0)}–${n2t(f.x1)} m (col. ${f.c0 + 1}${f.c1 > f.c0 ? '–' + (f.c1 + 1) : ''})`))
        + (fs.length > 4 ? ` e mais ${fs.length - 4} faixa${fs.length - 4 === 1 ? '' : 's'}` : '');
    if (!inteira && fs.some(f => !f.cheia)) txt += ', parte da altura';
    return multi ? (o.nome || 'Painel') + ': ' + txt : txt;
  }).join('; ');
}

/* a sala tem folha de lotes? Só quando pedida: projeto.lotes === '1' ("Folha de lotes: Com" ou "Acrescentar
 * folha › Lotes"). Por padrão não entra, nem com 2+ modelos de placa — nem todo evento manda o detalhamento dos
 * lotes (pedido do Caio, 11/12/2026). */
export function temFolhaDeLotes(ps) {
  return !!(ps.cfg && ps.cfg.lotes === '1');
}

// colunas seguidas com as mesmas placas (os trechos da tela, para a cota de "onde" embaixo dela)
function trechosDaTela(pl) {
  const out = [];
  for (let c = 0; c < pl.colunas; c++) {
    const t = pl.mistura ? textoDaColuna(pl.mistura.colunas[c]) : 'a';
    const u = out[out.length - 1];
    if (u && u.txt === t) u.c1 = c; else out.push({ c0: c, c1: c, txt: t });
  }
  return out;
}
// nomes sem o começo que todos têm iguais ("P2.9mm Absen NT Flexível / Reto" → "Flexível / Reto")
function nomesCurtos(nomes) {
  if (nomes.length < 2) return nomes.slice();
  const pal = nomes.map(n => String(n).split(' '));
  let k = 0;
  while (pal.every(p => p.length > k + 1 && p[k] === pal[0][k])) k++;
  return pal.map(p => p.slice(k).join(' '));
}
// o texto que cabe na largura (encolhe até 60%; depois corta com "…"); null se nem assim
function caberTexto(txt, maxW, pt, bold, { cortar = true } = {}) {
  const w = larguraTexto(txt, pt, bold);
  if (w <= maxW) return { txt, size: pt };
  const sz = Math.max(pt * 0.6, pt * maxW / w);
  if (larguraTexto(txt, sz, bold) <= maxW) return { txt, size: sz };
  if (!cortar) return null;
  const c = corta(txt, maxW - larguraTexto('…', sz, bold), sz, bold).replace(/\s+$/, '');
  return c.length > 1 ? { txt: c + '…', size: sz } : null;
}

/* cota: linha com os risquinhos nas pontas e o texto (horizontal: em cima da linha; vertical: à esquerda, de baixo
 * para cima). textos = [o completo ("4 m — 1.344 px"), o curto ("4 m")]: vai o que couber */
function cota(P, x1, y1, x2, y2, textos, k) {
  const cor = '#475569', sw = 0.2 * k, t = 1.2 * k, size = 6.2 * k, hor = Math.abs(y2 - y1) < 1e-9;
  P.push({ t: 'line', x1, y1, x2, y2, stroke: cor, sw });
  if (hor) [x1, x2].forEach(x => P.push({ t: 'line', x1: x, y1: y1 - t, x2: x, y2: y1 + t, stroke: cor, sw }));
  else [y1, y2].forEach(y => P.push({ t: 'line', x1: x1 - t, y1: y, x2: x1 + t, y2: y, stroke: cor, sw }));
  const maxW = hor ? Math.max(Math.abs(x2 - x1), 30 * k) : Math.abs(y2 - y1);
  let c = null;
  for (const tx of textos) if (tx && !c) c = caberTexto(tx, maxW, size, false, { cortar: false });
  if (!c) return;
  if (hor) P.push({ t: 'text', x: (x1 + x2) / 2, y: y1 - 1.1 * k, txt: c.txt, size: c.size, color: '#334155', align: 'center' });
  // girado 90° (lê de baixo para cima): o texto começa embaixo, centrado na cota
  else P.push({ t: 'text', x: x1 - 1.1 * k, y: (y1 + y2) / 2 + larguraTexto(c.txt, c.size, false) / 2, txt: c.txt, size: c.size, color: '#334155', ang: 90 });
}

/* desenha os painéis com as placas na cor do lote, as cotas e a tabela dos lotes; devolve nada (a escala é a E.s) */
function desenhaLotes(P, ps, area, E, lotes, k, alvos) {
  const { its, pos, x0m, totW, maxH, s } = E;
  const corDe = new Map(lotes.map(l => [l.chave, l.cor]));
  const curtos = new Map(nomesCurtos(lotes.map(l => l.nome)).map((n, i) => [lotes[i].chave, n]));
  const multi = its.length > 1;
  const trechos = new Map(its.map(o => [o.ti, trechosDaTela(o.it.pl)]));
  // de cima para baixo: o nome de cada painel (2+), a cota da largura, os painéis, a cota de onde muda o lote e a tabela
  const hNomeL = multi ? 5 * k : 0, hTopo = 7 * k, hFaixas = [...trechos.values()].some(t => t.length > 1) ? 8 * k : 0, gap = 6 * k;
  const nLin = lotes.length + 2;   // cabeçalho, os lotes e o total
  const fixo = hNomeL + hTopo + maxH * s + hFaixas + gap;
  let rh = 5.4 * k;
  if (fixo + nLin * rh > area.h) rh = Math.max(3.8 * k, (area.h - fixo) / nLin);
  const yTop = area.y + Math.max(0, (area.h - fixo - nLin * rh) / 2);
  const yBase = yTop + hNomeL + hTopo + maxH * s;
  const xIni = area.x + (area.w - totW * s) / 2;
  const lay = (ps.cfg.layout && ps.cfg.layout.lotes) || {};
  const geo = its.map(({ it, ti }) => {
    const w = it.pl.largura_m * s, h = it.pl.altura_m * s, g = { it, ti, pl: it.pl, x0: xIni + (pos.get(it) - x0m) * s, y0: yBase - h, w, h };
    const p = lay['tela:' + (it.tela && it.tela.id)];
    if (p && Number.isFinite(+p.fx) && Number.isFinite(+p.fy)) {   // arrastado na folha (só nesta)
      const xc = Math.min(area.x + area.w - w / 2, Math.max(area.x + w / 2, area.x + +p.fx * area.w));
      g.x0 = xc - w / 2;
      g.y0 = Math.min(area.y + area.h - h, Math.max(area.y + hNomeL + hTopo, area.y + +p.fy * area.h));
    }
    return g;
  });
  for (const g of geo) {
    const { pl, it } = g, idT = it.tela && it.tela.id, cw = g.w / pl.colunas, ch = g.h / pl.linhas, m = Math.min(cw, ch);
    alvos.push({ tipo: 'tela', chave: 'tela:' + idT, nome: it.nome || 'Painel', x: g.x0, y: g.y0, w: g.w, h: g.h });
    // as placas, cada uma na cor do lote dela (a grande inteira)
    const sw = Math.max(0.05, m * 0.018);
    for (let c = 0; c < pl.colunas; c++) {
      const placas = (pl.mistura && pl.mistura.colunas[c]) || Array.from({ length: pl.linhas }, (_, r) => ({ r0: r, k: 1, m: 'a' }));
      for (const b of placas) P.push({ t: 'rect', x: g.x0 + c * cw, y: g.y0 + b.r0 * ch, w: cw, h: b.k * ch, fill: corDe.get(chaveDoLote(it, b.m || 'a')) || '#d1d5db', stroke: '#ffffff', sw });
    }
    P.push({ t: 'rect', x: g.x0, y: g.y0, w: g.w, h: g.h, stroke: '#64748b', sw: 0.2 });
    // o nome do lote no meio de cada trecho de um modelo só (se couber)
    const tr = trechos.get(g.ti);
    for (const q of tr) {
      if (!/^(.)\1*$/.test(q.txt)) continue;
      const nm = curtos.get(chaveDoLote(it, q.txt[0])), wq = (q.c1 - q.c0 + 1) * cw;
      const c = nm && g.h >= 4.5 * k && caberTexto(nm, wq - 1.2 * k, Math.min(8 * k, g.h * 0.35 / MM_PT), true, { cortar: false });
      if (c) P.push({ t: 'text', x: g.x0 + (q.c0 + q.c1 + 1) / 2 * cw, y: g.y0 + g.h / 2 + c.size * MM_PT * 0.35, txt: c.txt, size: c.size, bold: true, align: 'center', color: '#1f2937' });
    }
    // cotas: a largura em cima, a altura do lado (só se não bater no painel vizinho) e, embaixo, onde muda o lote
    const pxL = pl.colunas * pl.px_l, pxA = pl.linhas * pl.px_a;
    cota(P, g.x0, g.y0 - 3 * k, g.x0 + g.w, g.y0 - 3 * k, [pxL ? `${n2t(pl.largura_m)} m — ${fmtNum(pxL)} px` : '', `${n2t(pl.largura_m)} m`], k);
    const vizEsq = Math.max(-Infinity, ...geo.filter(o => o !== g && o.x0 + o.w <= g.x0 + 1e-6 && o.y0 < g.y0 + g.h && o.y0 + o.h > g.y0).map(o => o.x0 + o.w));
    if (g.x0 - vizEsq >= 6.5 * k) cota(P, g.x0 - 2.6 * k, g.y0 + g.h, g.x0 - 2.6 * k, g.y0, [pxA ? `${n2t(pl.altura_m)} m — ${fmtNum(pxA)} px` : '', `${n2t(pl.altura_m)} m`], k);
    if (tr.length > 1) {
      const yF = g.y0 + g.h + 3 * k, cor = '#475569';
      P.push({ t: 'line', x1: g.x0, y1: yF, x2: g.x0 + g.w, y2: yF, stroke: cor, sw: 0.2 * k });
      for (const x of [g.x0, ...tr.map(q => g.x0 + (q.c1 + 1) * cw)]) P.push({ t: 'line', x1: x, y1: yF - 1.2 * k, x2: x, y2: yF + 1.2 * k, stroke: cor, sw: 0.2 * k });
      for (const q of tr) {
        const wq = (q.c1 - q.c0 + 1) * cw, c = caberTexto(n2t((q.c1 - q.c0 + 1) * pl.largura_m / pl.colunas) + ' m', wq - 0.8 * k, 6 * k, false, { cortar: false });
        if (c) P.push({ t: 'text', x: g.x0 + (q.c0 + q.c1 + 1) / 2 * cw, y: yF + 1.4 * k + c.size * MM_PT * 0.8, txt: c.txt, size: c.size, color: '#334155', align: 'center' });
      }
    }
    if (multi) {
      const pad = it.nome || 'Painel', t0 = textoDe(ps, 'tela:' + idT, pad), c = caberTexto(t0, Math.max(g.w * 1.2, 24 * k), 6.5 * k, true);
      if (c) {
        const yN = g.y0 - hTopo - 1.2 * k;
        P.push({ t: 'text', id: 'txt:tela:' + idT, x: g.x0 + g.w / 2, y: yN, txt: c.txt, size: c.size, bold: true, align: 'center', color: '#111827' });
        alvoTexto(alvos, ps, 'tela:' + idT, 'Nome do painel na folha', pad, g.x0 + g.w / 2, yN, c.size, true, 'center');
      }
    }
  }
  // a tabela: cor | lote | placas | cases | m² | onde (dá para arrastar); as colunas do lote e do onde do tamanho
  // dos textos, e a tabela inteira cabendo na área
  const fs = Math.min(6.6 * k, rh / MM_PT * 0.62), th = nLin * rh;
  const ondes = lotes.map(l => ondeDoLote(l, ps)), titOnde = multi ? 'Onde (da esquerda de cada painel)' : 'Onde (da esquerda do painel)';
  const larg = (t, b) => larguraTexto(t, fs, b) + 2.8 * k;
  const cols = [8 * k, Math.min(90 * k, Math.max(40 * k, larg('Lote (modelo)', true), ...lotes.map(l => larg(l.nome, false)))), 17 * k, 15 * k, 15 * k];
  const fixas = cols.reduce((a, b) => a + b, 0);
  cols.push(Math.max(30 * k, Math.min(area.w - fixas, Math.max(larg(titOnde, true), ...ondes.map(t => larg(t, false))))));
  const tw = cols.reduce((a, b) => a + b, 0);
  const pt = lay.tabela;
  let xT = area.x + (area.w - tw) / 2, yT = Math.max(...geo.map(g => g.y0 + g.h)) + hFaixas + gap;
  if (pt && Number.isFinite(+pt.fx) && Number.isFinite(+pt.fy)) {
    xT = Math.min(area.x + area.w - tw, Math.max(area.x, area.x + +pt.fx * area.w - tw / 2));
    yT = Math.min(area.y + area.h - th, Math.max(area.y, area.y + +pt.fy * area.h));
  }
  const xs = cols.reduce((a, w) => a.concat(a[a.length - 1] + w), [xT]);
  const linha = (i, vals, { fill, bold, cor } = {}) => {
    const y = yT + i * rh, yb = y + rh / 2 + fs * MM_PT * 0.35;
    if (fill) P.push({ t: 'rect', x: xT, y, w: tw, h: rh, fill });
    vals.forEach((v, j) => {
      if (v == null || v === '') return;
      const dir = j >= 2 && j <= 4, wC = cols[j] - 2.4 * k, c = caberTexto(String(v), wC, fs * (i ? 1 : 0.9), bold || !i);
      if (c) P.push({ t: 'text', x: dir ? xs[j + 1] - 1.2 * k : xs[j] + 1.2 * k, y: yb, txt: c.txt, size: c.size, bold: bold || !i, align: dir ? 'right' : undefined, color: cor || '#111827' });
    });
    if (i) P.push({ t: 'line', x1: xT, y1: y, x2: xT + tw, y2: y, stroke: '#d1d5db', sw: 0.15 * k });
  };
  linha(0, ['', 'Lote (modelo)', 'Placas', 'Cases', 'm²', titOnde], { fill: '#e5e7eb' });
  lotes.forEach((l, i) => {
    const y = yT + (i + 1) * rh, q = Math.min(cols[0] - 2.4 * k, rh * 0.62);
    P.push({ t: 'rect', x: xT + (cols[0] - q) / 2, y: y + (rh - q) / 2, w: q, h: q, fill: l.cor, stroke: '#64748b', sw: 0.15 * k });
    linha(i + 1, ['', l.nome, fmtNum(l.placas), l.cases ? fmtNum(l.cases) : '—', n2t(l.m2), ondes[i]]);
  });
  const soma = f => lotes.reduce((a, l) => a + f(l), 0);
  linha(nLin - 1, ['', 'Total', fmtNum(soma(l => l.placas)), fmtNum(soma(l => l.cases)), n2t(+soma(l => l.m2).toFixed(3)), ''], { fill: '#f1f5f9', bold: true });
  xs.slice(1, -1).forEach(x => P.push({ t: 'line', x1: x, y1: yT, x2: x, y2: yT + th, stroke: '#d1d5db', sw: 0.15 * k }));
  P.push({ t: 'rect', x: xT, y: yT, w: tw, h: th, stroke: '#6b7280', sw: 0.25 * k });
  alvos.push({ tipo: 'tabela', chave: 'tabela', nome: 'Tabela dos lotes', x: xT, y: yT, w: tw, h: th });
}

/* A folha de lotes da sala: a moldura, o título e o carimbo das outras; o desenho na escala da folha de referência
 * (ref: a de AC; sem ela, a "AC e Sinal" ou a de Sinal — o zoom de lá vale aqui) */
export function folhaLotes(ps, meta, { numero, total, razaoLogo, formato, ref } = {}) {
  const F = FORMATOS[formato] || FORMATOS.a3, Q = quadro(F), { U, MG, PW } = Q, P = [], alvos = [];
  P.push({ t: 'rect', x: MG, y: MG, w: PW - 2 * MG, h: F.h - 2 * MG, stroke: '#1e1e1e', sw: 0.4 * U });
  const { sala, salaPad } = salaDaFolha(ps, meta);
  const titPad = 'Lotes' + (sala ? ' · ' + sala : '');
  P.push({ t: 'text', id: 'txt:titulo:lotes', x: MG + 4 * U, y: MG + 5.6 * U, txt: textoDe(ps, 'titulo:lotes', titPad), size: 9 * U, bold: true, color: '#464646' });
  alvoTexto(alvos, ps, 'titulo:lotes', 'Título da folha', titPad, MG + 4 * U, MG + 5.6 * U, 9 * U, true);
  const subPad = descricaoDasTelas(ps, sala), sub = textoDe(ps, 'subtitulo', subPad);
  if (sub) {
    P.push({ t: 'text', id: 'txt:subtitulo', x: MG + 4 * U, y: MG + 9.8 * U, txt: corta(sub, PW - 2 * MG - 8 * U, 7 * U), size: 7 * U, color: '#787878' });
    alvoTexto(alvos, ps, 'subtitulo', 'Descrição dos painéis', subPad, MG + 4 * U, MG + 9.8 * U, 7 * U, false);
  }
  const area = { x: MG + 6 * U, y: MG + 13 * U, w: PW - 2 * MG - 12 * U, h: Q.drawBottom - (MG + 13 * U) };
  const E = escalaDaSala(ps, area, TIPOS_TECNICO[ref] ? ref : 'ac', U);
  if (E) desenhaLotes(P, ps, area, E, lotesDaSala(ps), U, alvos);
  const sem = ps.telas.filter(it => !it.pl).map(it => it.nome || 'tela');
  if (sem.length) P.push({ t: 'text', x: area.x, y: Q.drawBottom - 1 * U, txt: `Sem desenho (informadas em m² ou nº de gabinetes): ${sem.join(', ')}`, size: 6.5 * U, color: '#92400e' });
  const esc = E ? E.s : 0;
  carimboDaSala(P, Q, ps, meta, 'lotes', esc, alvos, { numero, total, razaoLogo, sala, salaPad });
  notasDaFolha(P, alvos, ps, 'lotes', F, U);
  moverTextos(P, alvos, (ps.cfg.layout || {}).lotes);
  return { tipo: 'lotes', nome: 'Lotes', ref: E ? (TIPOS_TECNICO[ref] ? ref : 'ac') : null, prims: P, formato: F, escala: esc, area, alvos };
}

/* ---------------- folhas que a pessoa acrescenta ----------------
 * projeto.extras = [{ id, tipo: 'branco' | 'imagem' | 'copia', base: 'ac'|'sinal'|'ambos' (cópia), depois: '<folha>',
 * img: { data, w, h } (imagem) }] — a chave da folha é 'x:<id>' (o lugar dos aparelhos, o zoom, os textos livres e o
 * título dela são só dela). A cópia é a mesma sala desenhada de novo (outra vista: outro zoom, outros lugares). */
export const NOME_TECNICO = { ac: 'AC', sinal: 'Sinal', ambos: 'AC e Sinal' };
export const NOME_EXTRA = { branco: 'Em branco', imagem: 'Imagem' };
export function folhaExtra(ps, ex, meta, op = {}) {
  const key = 'x:' + ex.id;
  if (ex.tipo === 'copia') {
    const base = ex.base, T = ps.cfg.textos || {}, lay = {};
    for (const [k, v] of Object.entries((ps.cfg.layout || {})[key] || {})) lay[k === 'txt:titulo:' + key ? 'txt:titulo:' + base : k] = v;
    const textos = Object.assign({}, T);
    if (T['titulo:' + key] != null) textos['titulo:' + base] = T['titulo:' + key];
    const cfg = Object.assign({}, ps.cfg, { layout: Object.assign({}, ps.cfg.layout, { [base]: lay }), textos,
      notas: (ps.cfg.notas || []).filter(n => n && n.folha === key).map(n => Object.assign({}, n, { folha: base })) });
    const f = folhaTecnica(Object.assign({}, ps, { cfg }), base, meta, op);
    for (const q of f.prims) if (q.id === 'txt:titulo:' + base) q.id = 'txt:titulo:' + key;
    for (const a of f.alvos) if (a.tipo === 'texto' && a.chave === 'titulo:' + base) a.chave = 'titulo:' + key;
    return Object.assign(f, { tipo: key, base, extra: ex.id, nome: NOME_TECNICO[base] + ' (cópia)' });
  }
  // em branco / com imagem: a moldura, o título e o carimbo da sala; a imagem ocupa a área do desenho
  const F = FORMATOS[op.formato] || FORMATOS.a3, Q = quadro(F), { U, MG, PW } = Q, P = [], alvos = [];
  P.push({ t: 'rect', x: MG, y: MG, w: PW - 2 * MG, h: F.h - 2 * MG, stroke: '#1e1e1e', sw: 0.4 * U });
  const { sala, salaPad } = salaDaFolha(ps, meta);
  const titPad = (ex.tipo === 'imagem' ? 'Imagem' : 'Observações') + (sala ? ' · ' + sala : '');
  P.push({ t: 'text', id: 'txt:titulo:' + key, x: MG + 4 * U, y: MG + 5.6 * U, txt: textoDe(ps, 'titulo:' + key, titPad), size: 9 * U, bold: true, color: '#464646' });
  alvoTexto(alvos, ps, 'titulo:' + key, 'Título da folha', titPad, MG + 4 * U, MG + 5.6 * U, 9 * U, true);
  const area = { x: MG + 6 * U, y: MG + 13 * U, w: PW - 2 * MG - 12 * U, h: Q.drawBottom - (MG + 13 * U) };
  const im = ex.img;
  if (ex.tipo === 'imagem' && im && im.data && im.w > 0 && im.h > 0) {
    const k = Math.min(area.w / im.w, area.h / im.h), w = im.w * k, h = im.h * k;
    P.push({ t: 'img', src: key, data: im.data, x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h });
  } else if (ex.tipo === 'imagem') P.push({ t: 'text', x: area.x + area.w / 2, y: area.y + area.h / 2, txt: 'Sem imagem', size: 9 * U, align: 'center', color: '#9ca3af' });
  carimboDaSala(P, Q, ps, meta, 'ambos', 0, alvos, Object.assign({}, op, { sala, salaPad }));
  notasDaFolha(P, alvos, ps, key, F, U);
  moverTextos(P, alvos, (ps.cfg.layout || {})[key]);
  return { tipo: key, extra: ex.id, extraTipo: ex.tipo, livre: true, nome: NOME_EXTRA[ex.tipo], prims: P, formato: F, escala: 0, area, alvos };
}


/* A lista de material da sala como folha do projeto (para imprimir e mandar pro evento): a mesma moldura e o mesmo
 * carimbo das outras folhas, letra de impressão (~10 pt no A3), duas colunas de tabela por folha, categorias como no
 * romaneio, quadradinhos para marcar Separado / Retorno e, na última folha, as assinaturas. Lista grande quebra em
 * quantas folhas precisar (a categoria continua com "(cont.)").
 * dados = { telasTxt, info: [texto…], grupos: [{ nome, itens: [{ qtd, nome, obs }] }], carimbo: [[rot, val]…], ass: [nome…] } */
export function folhasListaMaterial(ps, meta, dados, { inicio = 0, total, formato, razaoLogo } = {}) {
  const F = FORMATOS[formato] || FORMATOS.a3, Q = quadro(F), { U, MG, PW } = Q;
  const area = { x: MG + 6 * U, y: MG + 13 * U, w: PW - 2 * MG - 12 * U, h: Q.drawBottom - (MG + 13 * U) };
  // a letra nunca fica menor que 9,5 pt (impresso em A4 também)
  const fsz = Math.max(7 * U, 9.5), mmF = fsz * MM_PT, rh = mmF * 1.8, nBl = 2, gap = 8 * U, bw = (area.w - gap * (nBl - 1)) / nBl;
  const yTab = area.y + 7 * U, hAss = 13 * U;
  const porBloco = Math.max(6, Math.floor((area.y + area.h - hAss - yTab) / rh) - 1);   // linhas abaixo do cabeçalho
  // as linhas: categoria e itens, repartidas em blocos (colunas) e folhas
  const linhas = [];
  for (const g of dados.grupos || []) { if (!(g.itens || []).length) continue; linhas.push({ cat: g.nome }); for (const it of g.itens) linhas.push(Object.assign({ catDe: g.nome }, it)); }
  const paginas = [];
  let pg = Array.from({ length: nBl }, () => []), b = 0;
  const proximo = () => { b++; if (b >= nBl) { paginas.push(pg); pg = Array.from({ length: nBl }, () => []); b = 0; } };
  linhas.forEach(l => {
    if (pg[b].length >= porBloco || (l.cat && pg[b].length >= porBloco - 1)) proximo();
    if (!l.cat && !pg[b].length) pg[b].push({ cat: l.catDe + ' (cont.)' });
    pg[b].push(l);
  });
  paginas.push(pg);
  const sala = textoDe(ps, 'sala', meta.sala || '') || 'Sala';
  const campo = (rot, chave, padrao) => [rot, textoDe(ps, chave, padrao || ''), chave, padrao || ''];
  const tag = ((ps.telas.map(it => it.painel && it.painel.modelo).find(Boolean) || '').match(/P\d+(?:[.,]\d+)?/i) || [''])[0].toUpperCase().replace(',', '.');
  const col = { q: 0.09, eq: 0.55, sep: 0.12, ret: 0.12 };
  // com observação em algum item, a coluna Obs. ganha o que sobra: Equipamento do tamanho do nome mais comprido
  // (entre 38% e 55%) e Separado/Retorno do tamanho do título delas
  const itensL = linhas.filter(l => !l.cat);
  if (itensL.some(l => String(l.obs || '').trim())) {
    const wNome = Math.max(0, ...itensL.map(l => larguraTexto(l.nome || '', fsz))) + 2.8 * U;
    col.eq = Math.min(0.55, Math.max(0.38, wNome / bw));
    col.sep = col.ret = Math.min(0.12, Math.max(0.08, (larguraTexto('Separado', fsz * 0.86, true) + 2.4 * U) / bw));
  }
  // a observação: uma linha se couber; senão duas linhas de letra menor (a 2ª fecha com "…" se ainda sobrar texto —
  // a lista impressa mostra tudo)
  const wObs = bw * (1 - col.q - col.eq - col.sep - col.ret) - 2.4 * U, s1 = fsz * 0.78, s2 = fsz * 0.66;
  const obsEmLinhas = txt => {
    const t = String(txt).replace(/\s+/g, ' ').trim();
    if (larguraTexto(t, s1) <= wObs) return { size: s1, ls: [t] };
    const ps = t.split(' ');
    let l1 = '';
    while (ps.length && larguraTexto(l1 ? l1 + ' ' + ps[0] : ps[0], s2) <= wObs) l1 = l1 ? l1 + ' ' + ps.shift() : ps.shift();
    if (!l1) l1 = corta(ps.shift(), wObs, s2);                     // uma palavra maior que a coluna
    let l2 = ps.join(' ');
    if (larguraTexto(l2, s2) > wObs) l2 = corta(l2, wObs - larguraTexto('…', s2), s2).replace(/\s+$/, '') + '…';
    return { size: s2, ls: l2 ? [l1, l2] : [l1] };
  };
  return paginas.map((blocos, ip) => {
    const P = [];
    P.push({ t: 'rect', x: MG, y: MG, w: PW - 2 * MG, h: F.h - 2 * MG, stroke: '#1e1e1e', sw: 0.4 * U });
    P.push({ t: 'text', x: MG + 4 * U, y: MG + 5.6 * U, txt: 'Lista de material · ' + sala + (paginas.length > 1 ? ` (${ip + 1}/${paginas.length})` : ''), size: 9 * U, bold: true, color: '#464646' });
    if (dados.telasTxt) P.push({ t: 'text', x: MG + 4 * U, y: MG + 9.8 * U, txt: corta(dados.telasTxt, PW - 2 * MG - 8 * U, 7 * U), size: 7 * U, color: '#787878' });
    if ((dados.info || []).length) P.push({ t: 'text', x: area.x, y: area.y + 3.4 * U, txt: corta(dados.info.join('   ·   '), area.w, 6.6 * U, true), size: 6.6 * U, bold: true, color: '#1f2937' });
    blocos.forEach((bl, j) => {
      if (!bl.length && j) return;
      const x0 = area.x + j * (bw + gap), xs = { q: x0, eq: x0 + bw * col.q, sep: x0 + bw * (col.q + col.eq), ret: x0 + bw * (col.q + col.eq + col.sep), obs: x0 + bw * (col.q + col.eq + col.sep + col.ret) };
      // cabeçalho
      P.push({ t: 'rect', x: x0, y: yTab, w: bw, h: rh, fill: '#e5e7eb' });
      const hb = yTab + rh * 0.68;
      [['Qtd', xs.q + bw * col.q - 1.2 * U, 'right'], ['Equipamento', xs.eq + 1.4 * U], ['Separado', xs.sep + bw * col.sep / 2, 'center'], ['Retorno', xs.ret + bw * col.ret / 2, 'center'], ['Obs.', xs.obs + 1.4 * U]]
        .forEach(([t, x, al]) => P.push({ t: 'text', x, y: hb, txt: t, size: fsz * 0.86, bold: true, align: al, color: '#111827' }));
      bl.forEach((l, i) => {
        const y = yTab + rh * (i + 1), yb = y + rh * 0.68;
        if (l.cat) {
          P.push({ t: 'rect', x: x0, y, w: bw, h: rh, fill: '#f1f5f9' });
          P.push({ t: 'text', x: xs.q + 1.4 * U, y: yb, txt: String(l.cat).toUpperCase(), size: fsz * 0.82, bold: true, color: '#334155', cs: 0.12 * U });
        } else {
          P.push({ t: 'text', x: xs.q + bw * col.q - 1.2 * U, y: yb, txt: fmtNum(+l.qtd || 0, (+l.qtd || 0) % 1 ? 1 : 0), size: fsz, bold: true, align: 'right', color: '#111827' });
          P.push({ t: 'text', x: xs.eq + 1.4 * U, y: yb, txt: corta(l.nome || '', bw * col.eq - 2.6 * U, fsz), size: fsz, color: '#111827' });
          const qd = mmF * 0.95;
          for (const cx of [xs.sep + bw * col.sep / 2, xs.ret + bw * col.ret / 2]) P.push({ t: 'rect', x: cx - qd / 2, y: y + (rh - qd) / 2, w: qd, h: qd, stroke: '#6b7280', sw: 0.18 * U });
          if (String(l.obs || '').trim()) {
            const o = obsEmLinhas(l.obs), dy = o.size * MM_PT * 1.12;
            o.ls.forEach((t, k) => P.push({ t: 'text', x: xs.obs + 1.4 * U, y: o.ls.length > 1 ? y + rh * 0.45 + k * dy : yb, txt: t, size: o.size, color: '#4b5563' }));
          }
        }
        P.push({ t: 'line', x1: x0, y1: y + rh, x2: x0 + bw, y2: y + rh, stroke: '#d1d5db', sw: 0.15 * U });
      });
      const hT = rh * (bl.length + 1);
      [xs.eq, xs.sep, xs.ret, xs.obs].forEach(x => P.push({ t: 'line', x1: x, y1: yTab, x2: x, y2: yTab + hT, stroke: '#d1d5db', sw: 0.15 * U }));
      P.push({ t: 'rect', x: x0, y: yTab, w: bw, h: hT, stroke: '#6b7280', sw: 0.25 * U });
    });
    if (!linhas.length) P.push({ t: 'text', x: area.x, y: yTab + 6 * U, txt: 'Lista sem itens.', size: fsz, color: '#6b7280' });
    // assinaturas, na última folha
    if (ip === paginas.length - 1) {
      const rot = ['Separado por', 'Conferido por', 'Retorno conferido por'], wA = (area.w - 2 * gap) / 3, yA = area.y + area.h - 3 * U;
      rot.forEach((r, i) => {
        const x = area.x + i * (wA + gap);
        P.push({ t: 'line', x1: x, y1: yA - 4.2 * U, x2: x + wA, y2: yA - 4.2 * U, stroke: '#6b7280', sw: 0.2 * U });
        P.push({ t: 'text', x, y: yA, txt: r + ((dados.ass || [])[i] ? ': ' + dados.ass[i] : ''), size: 6 * U, color: '#4b5563' });
      });
    }
    carimbo(P, Q, {
      grupos: dados.carimbo || [[['Itens', '—']], [['Página', '1']], [['Sala', sala]]], ps,
      esq: [campo('Projeto', 'projeto', meta.projeto || 'Painel de LED ' + tag), campo('Local', 'local', meta.local), ['Ambiente/Sala', sala, 'sala', meta.sala || ''], campo('Responsável Técnico(a)', 'responsavel', meta.responsavel)],
      dir: [campo('Data de montagem', 'montagem', dataCurta(meta.montagem)), campo('Data de emissão', 'emissao', dataCurta(meta.emissao)), campo('Cliente', 'cliente', meta.cliente), campo('Agência', 'agencia', meta.agencia)],
      com: campo('Nº O.S', 'os', meta.os), numero: inicio + ip + 1, total: total || inicio + paginas.length, razaoLogo
    });
    return { tipo: 'lista', parte: ip + 1, partes: paginas.length, prims: P, formato: F, escala: 0, area, alvos: [] };
  });
}

/* AC e Sinal (ou uma só, "AC e Sinal", na sala pequena) */
function modosDaSala(ps, folhas) {
  const f = folhas || ps.cfg.folhas, n = ps.telas.filter(it => it.pl).length;
  return f === 'juntas' ? ['ambos'] : f === 'separadas' ? ['ac', 'sinal'] : (n === 1 && ps.reguas <= 1 ? ['ambos'] : ['ac', 'sinal']);
}
const extrasValidas = ps => (Array.isArray(ps.cfg.extras) ? ps.cfg.extras : [])
  .filter(ex => ex && ex.id && ['branco', 'imagem', 'copia'].includes(ex.tipo) && (ex.tipo !== 'copia' || TIPOS_TECNICO[ex.base]));

/* A ordem escolhida (projeto.ordem) por cima da ordem padrão: o que está nela vai na posição dela; o que não está
 * (folha nova, ou uma que voltou) fica logo depois da folha que vem antes dela no padrão. */
export function ordenarChaves(padrao, ordem) {
  if (!Array.isArray(ordem) || !ordem.length) return padrao.slice();
  const pos = new Map();
  ordem.forEach((k, i) => { if (!pos.has(k)) pos.set(k, i); });
  let r = -1, d = 0;
  return padrao.map((k, i) => {
    if (pos.has(k)) { r = pos.get(k); d = 0; return { k, r, i }; }
    d += 1e-3;
    return { k, r: r + d, i };
  }).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.k);
}

/* As folhas da sala, na ordem (chaves): 'titulo', 'lotes', 'ac' | 'sinal' | 'ambos', 'x:<id>' (as acrescentadas)
 * e 'lista' (a lista de material, que pode ter várias páginas). Padrão: título, lotes (logo depois do título — Caio,
 * 08/12/2026), AC e Sinal, cada acrescentada logo depois da folha de onde foi criada e a lista no fim; a ordem que a
 * pessoa escolheu (projeto.ordem) manda. Sem painel para desenhar: só a lista. */
export function ordemDasFolhas(ps, { folhas, capa, lista } = {}) {
  if (!ps.telas.some(it => it.pl)) return lista ? ['lista'] : [];
  const ocultas = new Set(Array.isArray(ps.cfg.ocultas) ? ps.cfg.ocultas : []);
  const seq = [];
  if (capa) seq.push('titulo');
  if (temFolhaDeLotes(ps)) seq.push('lotes');
  seq.push(...modosDaSala(ps, folhas).filter(m => !ocultas.has(m)));
  if (lista) seq.push('lista');
  for (const ex of extrasValidas(ps)) {
    let i = seq.indexOf(ex.depois);
    // a folha de referência saiu: depois do título vai para o começo; as outras, para o fim (antes da lista)
    if (i < 0) i = ex.depois === 'titulo' ? -1 : (seq.includes('lista') ? seq.indexOf('lista') : seq.length) - 1;
    seq.splice(i + 1, 0, 'x:' + ex.id);
  }
  return ordenarChaves(seq, ps.cfg.ordem);
}

/* As folhas do projeto de uma sala, na ordem: título (capa; fora da numeração), lotes, AC e Sinal, as acrescentadas
 * e a lista de material (lista = os dados dela, folhasListaMaterial; sem, a lista não entra) */
export function folhasTecnicas(ps, meta, { inicio, total, razaoLogo, folhas, formato, capa, lista } = {}) {
  const chaves = ordemDasFolhas(ps, { folhas, capa, lista: !!lista });
  const n0 = inicio || 0, fmt = formato || ps.cfg.folha;
  const pgLista = lista ? folhasListaMaterial(ps, meta, lista, { formato: fmt, razaoLogo }).length : 0;
  const tot = total || n0 + chaves.reduce((a, k) => a + (k === 'titulo' ? 0 : k === 'lista' ? pgLista : 1), 0);
  const exDe = new Map(extrasValidas(ps).map(ex => ['x:' + ex.id, ex]));
  // a escala da folha de lotes é a da de AC (sem ela, a "AC e Sinal" ou a de Sinal; tudo excluído, a padrão)
  const ref = ['ac', 'ambos', 'sinal'].find(m => chaves.includes(m)) || modosDaSala(ps, folhas)[0];
  const out = [];
  let n = n0;
  for (const k of chaves) {
    if (k === 'titulo') { out.push(folhaTitulo(ps, meta, { formato: fmt, razaoLogo })); continue; }
    if (k === 'lista') { out.push(...folhasListaMaterial(ps, meta, lista, { inicio: n, total: tot, formato: fmt, razaoLogo })); n += pgLista; continue; }
    const op = { numero: ++n, total: tot, razaoLogo, formato: fmt };
    out.push(k === 'lotes' ? folhaLotes(ps, meta, Object.assign({ ref }, op)) : exDe.has(k) ? folhaExtra(ps, exDe.get(k), meta, op) : folhaTecnica(ps, k, meta, op));
  }
  return out;
}

/* ---------------- saída: SVG (prévia) e PDF (jsPDF) ---------------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function svg(folha, imagens = {}, { classe = '', alvos = false, sel = null } = {}) {
  const f = v => +(+v).toFixed(2);
  const F = folha.formato, out = [];
  for (const p of folha.prims) {
    const op = p.op != null ? ` opacity="${p.op}"` : '';
    const st = `${p.fill ? `fill="${p.fill}"` : 'fill="none"'}${p.stroke ? ` stroke="${p.stroke}" stroke-width="${f(p.sw || 0.2)}"` : ''}${op}`;
    if (p.t === 'rect') out.push(`<rect x="${f(p.x)}" y="${f(p.y)}" width="${f(p.w)}" height="${f(p.h)}"${p.r ? ` rx="${f(p.r)}"` : ''} ${st}/>`);
    else if (p.t === 'line') out.push(`<line x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}" stroke="${p.stroke}" stroke-width="${f(p.sw)}"${op}/>`);
    else if (p.t === 'poly') out.push(`<polyline points="${p.pts.map(([x, y]) => f(x) + ',' + f(y)).join(' ')}" fill="none" stroke="${p.stroke}" stroke-width="${f(p.sw)}" stroke-linejoin="round"/>`);
    else if (p.t === 'tri') out.push(`<polygon points="${p.pts.map(([x, y]) => f(x) + ',' + f(y)).join(' ')}" fill="${p.fill}"/>`);
    else if (p.t === 'circle') out.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(p.r)}" ${st}/>`);
    else if (p.t === 'text') {
      const anc = p.align === 'center' ? 'middle' : p.align === 'right' ? 'end' : 'start';
      const rot = p.ang ? ` transform="rotate(${-p.ang} ${f(p.x)} ${f(p.y)})"` : '';
      out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${f(p.size * MM_PT)}" font-family="Helvetica,Arial,sans-serif"${p.bold ? ' font-weight="700"' : ''}${p.cs ? ` letter-spacing="${f(p.cs)}"` : ''} fill="${p.color || '#000'}" text-anchor="${anc}"${rot}>${esc(p.txt)}</text>`);
    } else if (p.t === 'img' && (p.data || imagens[p.src])) out.push(`<image href="${esc(p.data || imagens[p.src])}" x="${f(p.x)}" y="${f(p.y)}" width="${f(p.w)}" height="${f(p.h)}" preserveAspectRatio="xMidYMid meet"/>`);
    else if (p.t === 'simbolo') out.push(simboloSvg(p, f));
  }
  // alças invisíveis por cima dos aparelhos que dá para arrastar (só na prévia do app)
  const ehSel = a => sel && a.tipo === sel.tipo && (a.tipo === 'ctrl' ? a.id === sel.id : a.chave === sel.chave);
  if (alvos) for (const a of folha.alvos || []) {
    const dica = a.tipo === 'porta' ? 'Arraste até uma controladora/CVT para ligar; toque para mudar ou desligar' : a.tipo === 'ctrl' ? 'Arraste para mudar o lugar; toque para trocar o tipo ou tirar'
      : a.tipo === 'texto' ? (a.fixo ? 'Toque para escrever por cima' : 'Toque para escrever por cima; arraste para mudar de lugar') : a.tipo === 'nota' ? 'Toque para editar; arraste para mudar de lugar'
      : a.tipo === 'seta' ? 'Arraste a ponta da seta' : 'Arraste para mudar o lugar';
    out.push(`<rect class="pj-alvo${ehSel(a) ? ' sel' : ''}" data-alvo="${esc(a.chave)}" data-tipo="${esc(a.tipo || '')}" data-id="${esc(a.id || '')}"${a.fixo ? ' data-fixo="1"' : ''} x="${f(a.x)}" y="${f(a.y)}" width="${f(a.w)}" height="${f(a.h)}" rx="${a.redondo ? f(a.w / 2) : 1}" fill="transparent"><title>${esc(a.nome || '')} — ${dica}</title></rect>`);
  }
  return `<svg class="${classe}" viewBox="0 0 ${F.w} ${F.h}" xmlns="http://www.w3.org/2000/svg" role="img" style="background:#fff">${out.join('')}</svg>`;
}

/* imagens: { logo: {data, w, h} } (dataURL PNG) */
export function pdf(doc, folha, imagens = {}) {
  let gsOp = null;
  const opacidade = v => {
    if (typeof doc.GState !== 'function' || typeof doc.setGState !== 'function') return;
    if (v == null) { if (gsOp !== null) { doc.setGState(new doc.GState({ opacity: 1, 'stroke-opacity': 1 })); gsOp = null; } return; }
    if (gsOp !== v) { doc.setGState(new doc.GState({ opacity: v, 'stroke-opacity': v })); gsOp = v; }
  };
  for (const p of folha.prims) {
    opacidade(p.op);
    if (p.t === 'rect') {
      if (p.fill) doc.setFillColor(p.fill);
      if (p.stroke) { doc.setDrawColor(p.stroke); doc.setLineWidth(p.sw || 0.2); }
      const modo = p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S';
      if (p.r) doc.roundedRect(p.x, p.y, p.w, p.h, p.r, p.r, modo); else doc.rect(p.x, p.y, p.w, p.h, modo);
    } else if (p.t === 'line') {
      doc.setDrawColor(p.stroke); doc.setLineWidth(p.sw); doc.line(p.x1, p.y1, p.x2, p.y2);
    } else if (p.t === 'poly') {
      doc.setDrawColor(p.stroke); doc.setLineWidth(p.sw);
      for (let i = 1; i < p.pts.length; i++) doc.line(p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1]);
    } else if (p.t === 'tri') {
      doc.setFillColor(p.fill);
      if (p.pts.length === 3) doc.triangle(p.pts[0][0], p.pts[0][1], p.pts[1][0], p.pts[1][1], p.pts[2][0], p.pts[2][1], 'F');
      else doc.lines(p.pts.slice(1).map((q, i) => [q[0] - p.pts[i][0], q[1] - p.pts[i][1]]), p.pts[0][0], p.pts[0][1], [1, 1], 'F', true);   // polígono
    } else if (p.t === 'circle') {
      if (p.fill) doc.setFillColor(p.fill);
      if (p.stroke) { doc.setDrawColor(p.stroke); doc.setLineWidth(p.sw || 0.15); }
      doc.circle(p.x, p.y, p.r, p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S');
    } else if (p.t === 'text') {
      doc.setFont('helvetica', p.bold ? 'bold' : 'normal'); doc.setFontSize(p.size); doc.setTextColor(p.color || '#000000');
      if (p.cs && doc.setCharSpace) doc.setCharSpace(p.cs);
      const o = {};
      if (p.align) o.align = p.align;
      if (p.ang) o.angle = p.ang;
      doc.text(String(p.txt), p.x, p.y, o);
      if (p.cs && doc.setCharSpace) doc.setCharSpace(0);
    } else if (p.t === 'img' && p.data) {
      doc.addImage(p.data, /^data:image\/png/.test(p.data) ? 'PNG' : 'JPEG', p.x, p.y, p.w, p.h, 'pj-' + p.src, 'FAST');
    } else if (p.t === 'img' && imagens[p.src]) {
      const im = imagens[p.src], k = Math.min(p.w / im.w, p.h / im.h), w = im.w * k, h = im.h * k;
      doc.addImage(im.data, 'PNG', p.x + (p.w - w) / 2, p.y + (p.h - h) / 2, w, h, 'pj-' + p.src, 'FAST');
    } else if (p.t === 'simbolo') {
      // o degradê vai como imagem (o jsPDF não pinta degradê); sem navegador, as cores do meio
      const png = simboloPng(p);
      if (png) doc.addImage(png, 'PNG', p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0, 'pj-simb-' + [p.x0, p.y0, p.x1, p.y1].map(v => Math.round(v * 10)).join('-'), 'FAST');
      else {
        doc.setDrawColor(p.cores.anel[0]); doc.setLineWidth(p.ro - p.ri); doc.circle(p.cx, p.cy, (p.ro + p.ri) / 2, 'S');
        doc.setFillColor(p.cores.disco[1]); doc.circle(p.cx, p.cy, p.rd, 'F');
      }
    }
  }
  opacidade(null);
}

/* O símbolo da Projetech no canto da folha de título: anel + bola, cada um com o degradê na diagonal (ciano em
 * cima à esquerda, azul embaixo à direita), cortado no retângulo x0,y0 → x1,y1 (a moldura). */
let nSimbolo = 0;
function simboloSvg(p, f) {
  const id = 'pjs' + (++nSimbolo), k = Math.SQRT1_2;
  const grad = (g, r, [c0, c1]) => `<linearGradient id="${id}${g}" gradientUnits="userSpaceOnUse" x1="${f(p.cx - r * k)}" y1="${f(p.cy - r * k)}" x2="${f(p.cx + r * k)}" y2="${f(p.cy + r * k)}"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
  return `<defs>${grad('a', p.ro, p.cores.anel)}${grad('d', p.rd, p.cores.disco)}<clipPath id="${id}c"><rect x="${f(p.x0)}" y="${f(p.y0)}" width="${f(p.x1 - p.x0)}" height="${f(p.y1 - p.y0)}"/></clipPath></defs>`
    + `<g clip-path="url(#${id}c)"><circle cx="${f(p.cx)}" cy="${f(p.cy)}" r="${f((p.ro + p.ri) / 2)}" fill="none" stroke="url(#${id}a)" stroke-width="${f(p.ro - p.ri)}"/>`
    + `<circle cx="${f(p.cx)}" cy="${f(p.cy)}" r="${f(p.rd)}" fill="url(#${id}d)"/></g>`;
}
const simbolosPng = new Map();
function simboloPng(p) {
  if (typeof document === 'undefined') return null;
  const chave = JSON.stringify([p.cx, p.cy, p.ro, p.ri, p.rd, p.x0, p.y0, p.x1, p.y1, p.cores]);
  if (simbolosPng.has(chave)) return simbolosPng.get(chave);
  const px = 10, cv = document.createElement('canvas');   // 10 px/mm ≈ 254 dpi
  cv.width = Math.max(1, Math.round((p.x1 - p.x0) * px)); cv.height = Math.max(1, Math.round((p.y1 - p.y0) * px));
  const g = cv.getContext('2d'), k = Math.SQRT1_2;
  g.scale(px, px); g.translate(-p.x0, -p.y0);
  const grad = (r, [c0, c1]) => { const q = g.createLinearGradient(p.cx - r * k, p.cy - r * k, p.cx + r * k, p.cy + r * k); q.addColorStop(0, c0); q.addColorStop(1, c1); return q; };
  g.beginPath(); g.arc(p.cx, p.cy, (p.ro + p.ri) / 2, 0, Math.PI * 2);
  g.lineWidth = p.ro - p.ri; g.strokeStyle = grad(p.ro, p.cores.anel); g.stroke();
  g.beginPath(); g.arc(p.cx, p.cy, p.rd, 0, Math.PI * 2);
  g.fillStyle = grad(p.rd, p.cores.disco); g.fill();
  const png = cv.toDataURL('image/png');
  simbolosPng.set(chave, png);
  return png;
}
