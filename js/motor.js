/* Projetech · Painel de LED — o motor.
 *
 * Toda conta do sistema mora aqui e só aqui: sugestão de acessórios, mesclagem com o que o
 * técnico já editou, separação, retorno, estoque, manutenção e alertas da supervisão.
 *
 * Regras da casa:
 *  - Puro: não toca DOM, storage, rede nem relógio. Recebe dados, devolve dados.
 *    (por isso roda no Node: `node --test` na pasta led/)
 *  - Não escreve frase para gente. Devolve números e motivos estruturados; a tela redige.
 *  - Datas sempre 'YYYY-MM-DD' (string). Nada de new Date('2026-09-12') — em UTC-3 vira dia 11.
 */

import { PROJETO_PADRAO, RACKS, CONTROLADORAS, FAMILIA_CTRL, nomeCtrl, SALA_PADRAO, configTela, escolherSentido, planoTela, controladorasDaTela, planoSala as planoSalaCab, misturaDeModelos, colunasDaMistura, LETRAS, reguasPorRack } from './cabeamento.js';

const EPS = 1e-9;

/* ============================================================
 * Datas puras
 * ============================================================ */

export const D = {
  deObj(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },
  // soma dias tratando a data como meio-dia local — imune a horário de verão
  mais(iso, n) {
    if (!iso) return iso;
    const p = iso.split('-');
    const d = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
    d.setDate(d.getDate() + (n || 0));
    return D.deObj(d);
  },
  dif(a, b) {
    const pa = a.split('-'), pb = b.split('-');
    return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
  },
  cruza(i1, f1, i2, f2) { return i1 <= f2 && i2 <= f1; },
  dias(ini, fim) {
    const out = [];
    if (!ini || !fim || fim < ini) return out;
    for (let d = ini; d <= fim && out.length < 400; d = D.mais(d, 1)) out.push(d);
    return out;
  },
  valida(iso) { return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso); },
  // 0 = domingo … 6 = sábado (calculado da própria data, sem relógio)
  diaSemana(iso) { const p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12).getDay(); },
  // segunda-feira da semana (semana de segunda a domingo)
  inicioSemana(iso) { return D.mais(iso, -((D.diaSemana(iso) + 6) % 7)); }
};

/* ============================================================
 * Números
 * ============================================================ */

function num(v) {
  if (v == null || v === '') return 0;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function arredonda(v, modo) {
  if (modo === 'baixo') return Math.floor(v + EPS);
  if (modo === 'proximo') return Math.round(v);
  return Math.ceil(v - EPS); // 'cima' é o padrão: não existe "79,2 cabos"
}

/* Quantidade que uma regra gera a partir do valor da base.
 * qtd = arredonda(base × fator × (1 + reserva) + adicional) → múltiplo → mínimo/máximo
 * Mínimo só vale quando a regra dispara (base > 0): tela sem mão francesa não ganha peso.
 */
export function quantidadeDaRegra(regra, valorBase) {
  const base = num(valorBase);
  if (!(base > 0)) return { qtd: 0, bruto: 0 };
  const fator = regra.fator == null || regra.fator === '' ? 1 : num(regra.fator);
  const bruto = base * fator * (1 + num(regra.reserva)) + num(regra.adicional);
  let q = arredonda(bruto, regra.arred);
  const mult = num(regra.multiplo);
  if (mult > 1) q = Math.ceil(q / mult - EPS) * mult;
  if (num(regra.minimo) > 0 && q < num(regra.minimo)) q = num(regra.minimo);
  if (num(regra.maximo) > 0 && q > num(regra.maximo)) q = num(regra.maximo);
  if (q < 0) q = 0;
  return { qtd: q, bruto };
}

/* ============================================================
 * Geometria da tela (âncora) → bases
 * ============================================================ */

/* Mão francesa vem em peças de 1,92 / 1,44 / 0,96 m — 4, 3 e 2 "meios" (0,48 m).
 * Cada apoio empilha peças até cobrir a altura do painel: 3 m = 1,92 + 0,96; 3,5 m = 1,92 + 1,44;
 * 4,5 m = 1,92 + 1,44 + 0,96. É exatamente o que aparece nas listas conferidas.
 */
/* ============================================================
 * Estrutura de apoio: mão francesa e pesos — a regra da equipe, a MESMA do Projetech Calculator
 * (regraEstrutura / estruturaDaCena, v343), mais a segunda linha que a equipe põe em painel alto:
 *  - a mão francesa é um quadro de tubo com 0,60 m de fundo, de pé atrás do painel. Peças de 1,92 m
 *    (dois quadros de 0,96), 1,44 m e 0,96 m, empilhadas a partir de onde ela apoia, a maior embaixo,
 *    até chegar o mais perto possível do topo do painel sem passar dele; dando empate, menos peças;
 *  - fileiras: sempre na emenda das placas, nas duas pontas; da primeira emenda, de 1,5 em 1,5 m;
 *  - pesos: em cada fileira, 1 a cada 1 m da altura que ela alcança (de onde apoia até o topo do
 *    painel), arredondando normal (2,5 m → 3; 4,1 m → 4);
 *  - palco: painel sobre o palco com a mão francesa no CHÃO (atrás do palco) → a altura do palco entra
 *    na conta; com ela NO PALCO, o palco não conta, mas ele precisa de 0,80 m de fundo (senão vai no chão);
 *  - segunda linha: a partir de 4,5 m de altura alcançada, a 1,92 da base é dobrada para trás (mais um
 *    quadro de 1,92 por fileira, base com 1,20 m de fundo) — como no desenho do painel central 4 m sobre
 *    palco 0,60 e dos laterais de 4,5 m.
 * ============================================================ */
export const MF = { modulos: [1.92, 1.44, 0.96], vao: 1.5, prof: 0.6, folgaPalco: 0.1, pesoACada: 1, segundaLinha: 4.5 };
export const MF_PALCO_MIN = MF.prof + MF.folgaPalco + 0.1;   // 0,80 m de fundo para ela caber no palco

// a pilha (até 8 peças) que chega mais perto do topo sem passar; null se não cabe nem a menor (painel < 0,96 m)
export function pilhaMaoFrancesa(alto) {
  let melhor = null;
  const busca = (pilha, soma) => {
    if (pilha.length && (!melhor || soma > melhor.soma + 1e-9 || (Math.abs(soma - melhor.soma) < 1e-9 && pilha.length < melhor.pilha.length)))
      melhor = { pilha: pilha.slice(), soma };
    if (pilha.length >= 8) return;
    for (const h of MF.modulos) if ((!pilha.length || h <= pilha[pilha.length - 1]) && soma + h <= alto + 0.01) busca([...pilha, h], soma + h);
  };
  busca([], 0);
  return melhor ? { pilha: melhor.pilha, topo: +melhor.soma.toFixed(3) } : null;
}

// onde vai cada fileira, em metros a partir da ponta esquerda do painel (sempre numa emenda de placas)
export function fileirasMaoFrancesa(larguraM, placa) {
  const p = placa > 0 ? placa : 0.5, ult = larguraM - p, xs = [];
  if (!(larguraM > 0)) return xs;
  if (larguraM < 2 * p - 1e-6) return [larguraM / 2];         // uma placa só de largura: no meio dela
  for (let x0 = p; x0 <= ult + 1e-6; x0 += MF.vao) {
    const x = Math.min(Math.round(x0 / p) * p, ult);
    if (!xs.length || x > xs[xs.length - 1] + 1e-6) xs.push(+x.toFixed(3));
  }
  if (xs[xs.length - 1] < ult - 1e-6) xs.push(+ult.toFixed(3)); // a última emenda sempre leva uma
  return xs;
}

/* A estrutura de uma tela no chão (ou sobre o palco). tela.palco = { sobre, altura_m, fundo_m, mf: 'chao'|'palco' }.
 * Devolve null se a tela não leva mão francesa (aéreo, totem… ou painel mais baixo que 0,96 m). */
export function estruturaTela(tela, painel, dims) {
  if ((tela.montagem || 'chao') !== 'chao') return null;
  const p = painel || {};
  const gl = num(p.larg_m) || 0.5, ga = num(p.alt_m) || 0.5;
  const g = dims || geometria(Object.assign({}, tela, { montagem: 'outro' }), p);
  const wM = g.colunas * gl, hM = g.linhas * ga;
  if (!(wM > 0 && hM > 0)) return null;
  const pl = tela.palco || {};
  const sobre = !!pl.sobre && num(pl.altura_m) > 0;
  const altPalco = sobre ? num(pl.altura_m) : 0, fundo = sobre ? num(pl.fundo_m) : 0;
  const querPalco = sobre && pl.mf === 'palco';
  const raso = querPalco && fundo > 0 && fundo < MF_PALCO_MIN - 1e-9;   // não cabe no palco: vai no chão
  const noPalco = querPalco && !raso;
  const base = noPalco ? altPalco : 0;
  const alto = +(altPalco + hM - base).toFixed(3);
  const pilha = pilhaMaoFrancesa(alto);
  if (!pilha) return null;
  const xs = fileirasMaoFrancesa(wM, gl);
  const segunda = alto >= MF.segundaLinha - 1e-9 && pilha.pilha[0] === 1.92;
  const pesos = Math.max(1, Math.floor(alto / MF.pesoACada + 0.5 + 1e-6));
  return {
    fileiras: xs.length, posicoes: xs, pilha: pilha.pilha, topo: pilha.topo, alto, base, pesos,
    segunda_linha: segunda, sobre, noPalco, raso, altura_palco: altPalco, fundo_palco: fundo,
    largura_m: +wM.toFixed(3), altura_m: +hM.toFixed(3)
  };
}

export const MODOS_TELA = ['medida', 'grade', 'm2', 'gabinetes'];
export const MONTAGENS = ['chao', 'aereo', 'totem', 'balcao', 'outro'];

/* ============================================================
 * Placas misturadas (tela.mistura = { paineis: ['<2º modelo>', '<3º>', …], colunas: ['aaaabbb', …] }): a mesma
 * tela com até 4 modelos do mesmo pixel — NT 0,5 × 0,5 com NT 0,5 × 1, os 3 lotes de NT (Flexível, Reto e
 * Quina)… As contas de placa (grade fina, colunas, qual placa vai onde) moram em cabeamento.js; aqui elas viram as
 * bases da lista: cada modelo conta os gabinetes, cases e acessórios dele.
 * ============================================================ */

/* os ids dos outros modelos da tela, na ordem das letras b, c, d (a v71 gravava um só, em tela.mistura.painel) */
export function idsDaMistura(tela) {
  const mx = tela && tela.mistura;
  if (!mx) return [];
  const ids = Array.isArray(mx.paineis) ? mx.paineis : mx.painel ? [mx.painel] : [];
  return ids.slice(0, LETRAS.length - 1);
}

/* os dados (painel) dos outros modelos da tela, na ordem; null no lugar de um que não está no catálogo */
export function outrosModelos(tela, cat) {
  return idsDaMistura(tela).map(id => {
    const c = id ? (cat instanceof Map ? cat.get(id) : (cat || []).find(x => x && x.id === id)) : null;
    return c && c.painel ? c.painel : null;
  });
}

/* A mistura da tela, se ela vale: só com a tela em medida ou em colunas × linhas e todos os modelos compatíveis
 * (um que sumiu do catálogo ou não mistura desliga a mistura: a tela fica com o modelo dela).
 * C × L = a grade fina (L em fileiras da placa mais baixa). fino = o "painel" da grade fina, para o cabeamento. */
export function misturaDaTela(tela, A, outros) {
  const xs = Array.isArray(outros) ? outros : outros ? [outros] : [];
  if (!tela || !tela.mistura || !A || !xs.length || xs.some(x => !x)) return null;
  const modo = tela.modo || 'medida';
  if (modo !== 'medida' && modo !== 'grade') return null;
  const cp = misturaDeModelos([A, ...xs]);
  if (!cp) return null;
  const idDe = [tela.painel, ...idsDaMistura(tela)];
  const K = {}, modelos = {}, ids = {};
  [A, ...xs].forEach((m, i) => { const l = LETRAS[i]; K[l] = cp.k[i]; modelos[l] = m; ids[l] = idDe[i] || null; });
  const gl = num(A.larg_m) || 0.5;
  const C = modo === 'grade' ? Math.max(0, Math.round(num(tela.colunas))) : Math.max(0, Math.round(num(tela.largura_m) / gl + EPS));
  const L = modo === 'grade' ? Math.max(0, Math.round(num(tela.linhas))) * K.a : Math.max(0, Math.round(num(tela.altura_m) / cp.u + EPS));
  if (!(C > 0 && L > 0)) return null;
  const colunas = colunasDaMistura(tela.mistura.colunas, C, L, K);
  const n = {};   // placas de cada modelo
  for (const l of Object.keys(K)) n[l] = 0;
  for (const col of colunas) for (const b of col) n[b.m]++;
  return {
    ids, C, L, u: cp.u, K, colunas, n,
    fino: Object.assign({}, A, { alt_m: cp.u, px_a: cp.px_a }), modelos
  };
}

function geometriaMista(tela, mx) {
  const A = mx.modelos.a, gl = num(A.larg_m) || 0.5, ls = Object.keys(mx.modelos);
  const area = m => (num(m.larg_m) || 0.5) * (num(m.alt_m) || 0.5);
  const porCase = m => num(m.por_case) || 6;
  const porCirc = m => num(m.por_circuito) || (num(m.w_max) ? Math.max(1, Math.floor(PROJETO_PADRAO.kw_circuito * 1000 / num(m.w_max))) : 12);
  const casesDe = (n, m) => (n ? arredonda(n / porCase(m), 'cima') : 0);
  const circDe = (n, m) => (n ? arredonda(n / porCirc(m), 'cima') : 0);
  const soma = f => ls.reduce((s, l) => s + f(mx.n[l], mx.modelos[l]), 0);
  const somaK = k => soma((n, m) => n * num(m[k]));
  const gabinetes = soma(n => n);
  const pixels = mx.C * mx.L * num(A.px_l) * num(mx.fino.px_a);
  const pxPorta = num(A.px_porta) || 650000;
  const chao = (tela.montagem || 'chao') === 'chao';
  const est = chao ? estruturaTela(tela, mx.fino, { colunas: mx.C, linhas: mx.L }) : null;
  const apoios = est ? est.fileiras : 0;
  const nPilha = h => (est ? est.pilha.filter(x => x === h).length : 0);
  const partes = {};   // o que é de cada modelo (as bases das regras dele na lista)
  for (const l of ls) { const n = mx.n[l], m = mx.modelos[l]; partes[l] = { gabinetes: n, cases: casesDe(n, m), m2: +(n * area(m)).toFixed(3) }; }
  return {
    tela: 1,
    gabinetes, colunas: mx.C, linhas: mx.L, linhas_modelo: +(mx.L / mx.K.a).toFixed(3),
    largura_m: +(mx.C * gl).toFixed(3), altura_m: +(mx.L * mx.u).toFixed(3),
    m2: +soma((n, m) => n * area(m)).toFixed(3),
    cases: soma(casesDe),
    circuitos: soma(circDe),
    pixels,
    portas: pixels ? arredonda(pixels / pxPorta, 'cima') : 0,
    gab_por_porta: num(A.px_l) * num(mx.fino.px_a) ? Math.floor(pxPorta / (num(A.px_l) * num(mx.fino.px_a))) : 0,
    apoios,
    mf_192: apoios * (nPilha(1.92) + (est && est.segunda_linha ? 1 : 0)),
    mf_144: apoios * nPilha(1.44),
    mf_096: apoios * nPilha(0.96),
    pesos: est ? apoios * est.pesos : 0,
    mf_alto: est ? est.alto : 0,
    mf_segunda_linha: est && est.segunda_linha ? apoios : 0,
    peso_painel_kg: +somaK('kg').toFixed(1),
    potencia_max_w: somaK('w_max'),
    potencia_med_w: somaK('w_med'),
    chao: chao ? 1 : 0,
    mistura: Object.assign({}, mx, { partes })
  };
}

/* a geometria da tela pelo catálogo (Map ou lista), com os outros modelos se ela mistura placas; null sem painel */
export function geometriaDaTela(tela, cat) {
  if (!tela) return null;
  const c = cat instanceof Map ? cat.get(tela.painel) : (cat || []).find(x => x && x.id === tela.painel);
  return c && c.painel ? geometria(tela, c.painel, outrosModelos(tela, cat)) : null;
}

/* a estrutura (mão francesa e pesos) da tela pelo catálogo, com placas misturadas ou não */
export function estruturaDaTela(tela, cat) {
  const c = tela && (cat instanceof Map ? cat.get(tela.painel) : (cat || []).find(x => x && x.id === tela.painel));
  if (!c || !c.painel) return null;
  const mx = misturaDaTela(tela, c.painel, outrosModelos(tela, cat));
  return mx ? estruturaTela(tela, mx.fino, { colunas: mx.C, linhas: mx.L }) : estruturaTela(tela, c.painel);
}

/* outros = os dados dos outros modelos (outrosModelos), se a tela mistura placas */
export function geometria(tela, painel, outros) {
  const mx = outros ? misturaDaTela(tela, painel, outros) : null;
  if (mx) return geometriaMista(tela, mx);
  const p = painel || {};
  const gl = num(p.larg_m) || 0.5, ga = num(p.alt_m) || 0.5;
  const area = gl * ga;
  let colunas = 0, linhas = 0, gabinetes = 0;
  const modo = tela.modo || 'medida';
  if (modo === 'grade') {
    colunas = Math.max(0, Math.round(num(tela.colunas)));
    linhas = Math.max(0, Math.round(num(tela.linhas)));
    gabinetes = colunas * linhas;
  } else if (modo === 'm2') {
    gabinetes = Math.max(0, arredonda(num(tela.m2) / area, 'cima'));
  } else if (modo === 'gabinetes') {
    gabinetes = Math.max(0, Math.round(num(tela.gabinetes)));
  } else {
    colunas = Math.max(0, Math.round(num(tela.largura_m) / gl + EPS));
    linhas = Math.max(0, Math.round(num(tela.altura_m) / ga + EPS));
    gabinetes = colunas * linhas;
  }
  const largura_m = colunas * gl, altura_m = linhas * ga;
  const pxPorGab = num(p.px_l) * num(p.px_a);
  const pixels = gabinetes * pxPorGab;
  const porCase = num(p.por_case) || 6;
  // sem desenho (m² / nº de gabinetes): circuitos pelo máximo de gabinetes do painel ou pelo consumo (limite por cabo padrão, 3 kW)
  const porCirc = num(p.por_circuito) || (num(p.w_max) ? Math.max(1, Math.floor(PROJETO_PADRAO.kw_circuito * 1000 / num(p.w_max))) : 12);
  const pxPorta = num(p.px_porta) || 650000;
  const chao = (tela.montagem || 'chao') === 'chao' && colunas > 0 && linhas > 0;
  // mão francesa e pesos: a regra da equipe (a mesma do Calculator), com palco e segunda linha
  const est = chao ? estruturaTela(tela, p, { colunas, linhas }) : null;
  const apoios = est ? est.fileiras : 0;
  const nPilha = h => (est ? est.pilha.filter(x => x === h).length : 0);
  return {
    tela: 1,
    gabinetes, colunas, linhas,
    largura_m: +largura_m.toFixed(3), altura_m: +altura_m.toFixed(3),
    m2: +(gabinetes * area).toFixed(3),
    cases: gabinetes ? arredonda(gabinetes / porCase, 'cima') : 0,
    circuitos: gabinetes ? arredonda(gabinetes / porCirc, 'cima') : 0,
    pixels,
    portas: pixels ? arredonda(pixels / pxPorta, 'cima') : 0,
    gab_por_porta: pxPorGab ? Math.floor(pxPorta / pxPorGab) : 0,
    apoios,
    mf_192: apoios * (nPilha(1.92) + (est && est.segunda_linha ? 1 : 0)),
    mf_144: apoios * nPilha(1.44),
    mf_096: apoios * nPilha(0.96),
    pesos: est ? apoios * est.pesos : 0,
    mf_alto: est ? est.alto : 0,
    mf_segunda_linha: est && est.segunda_linha ? apoios : 0,
    peso_painel_kg: +(gabinetes * num(p.kg)).toFixed(1),
    potencia_max_w: gabinetes * num(p.w_max),
    potencia_med_w: gabinetes * num(p.w_med),
    chao: chao ? 1 : 0
  };
}

/* ============================================================
 * Projeto técnico: as contas do cabeamento moram em cabeamento.js — o MESMO arquivo do Projetech
 * Calculator (assim o projeto sai igual nos dois apps). Aqui só se traduz a tela da lista para ele.
 * ============================================================ */

export { PROJETO_PADRAO, RACKS, CONTROLADORAS, FAMILIA_CTRL, nomeCtrl, SALA_PADRAO, escolherSentido, controladorasDaTela };

export function configProjeto(tela) { return configTela(tela && tela.projeto); }

/* O plano de uma tela com colunas × linhas conhecidas (null se ela foi informada em m² ou gabinetes) */
export function planoProjeto(tela, painel, outros) {
  const g = geometria(tela, painel, outros);
  if (!g.colunas || !g.linhas) return null;
  const mx = g.mistura;
  return planoTela({ colunas: g.colunas, linhas: g.linhas, painel: mx ? mx.fino : painel, cfg: tela.projeto,
    mistura: mx ? { colunas: mx.colunas, modelos: mx.modelos } : null });
}

/* Sala sem processadora escolhida ("— sem modelo —") com 4 portas ou mais: vai uma Novastar H2 (pedido do Caio,
 * 10/12/2026) — em vez de 2, 3 MCTRL660, a H2 manda pela fibra e as controladoras viram CVT (que outro setor
 * separa). "Nenhuma (sem processadora)", um modelo escolhido ou um nome escrito à mão não mudam. */
export const PORTAS_H2_AUTO = 4;
export const PROC_AUTO = 'H2';

/* O projeto da SALA (uma lista): as telas na ordem da lista (esquerda → direita); racks da sala inteira */
export function planoSala(telas, cat, sala, { procAuto = true } = {}) {
  const ps = planoSalaSo(telas, cat, sala);
  if (!procAuto || String((sala && sala.processadora) || '').trim() || ps.portas < PORTAS_H2_AUTO) return ps;
  // controladora escolhida à mão (MCTRL660 / Taurus numa tela, ou montada no editor de sinal): vale a escolha
  const aMao = t => { const c = t && t.projeto && t.projeto.controladora; return c === 'nenhuma' || (!!CONTROLADORAS[c] && !CONTROLADORAS[c].fibra); };
  const noEditor = ((sala && sala.processamento && sala.processamento.ctrls) || []).some(c => c && !(CONTROLADORAS[c.tipo] || {}).fibra);
  if ((telas || []).some(aMao) || noEditor) return ps;
  const comH = planoSalaSo(telas, cat, Object.assign({}, sala, { processadora: PROC_AUTO }));
  comH.proc_auto = PROC_AUTO;   // a tela mostra "automática" (a sala continua sem processadora gravada)
  return comH;
}
function planoSalaSo(telas, cat, sala) {
  const idx = cat instanceof Map ? cat : indexar(cat || []);
  const entra = [];
  for (const t of telas || []) {
    const c = idx.get(t.painel);
    if (!c || !c.painel) continue;
    const g = geometria(t, c.painel, outrosModelos(t, idx));
    if (!g.gabinetes) continue;
    const mx = g.mistura;
    // o id e o nome (do catálogo) de cada modelo da tela, pela letra (a = o da tela; b, c, d = os misturados) — a folha de lotes
    const cat = {};
    for (const [l, id] of Object.entries(mx ? mx.ids : { a: t.painel })) {
      const ci = id && idx.get(id);
      cat[l] = { id: id || null, nome: ci ? String(ci.nome || id).replace(/^Case de Led\s+/i, '') : String(id || '') };
    }
    entra.push({
      tela: t, nome: t.nome || '', colunas: g.colunas, linhas: g.linhas, painel: mx ? mx.fino : c.painel, cfg: t.projeto, cat,
      mistura: mx ? { colunas: mx.colunas, modelos: mx.modelos } : null,
      estimativa: g.colunas && g.linhas ? null : { gabinetes: g.gabinetes, pixels: g.pixels, portas: g.portas, circuitos: g.circuitos }
    });
  }
  return planoSalaCab(entra, sala);
}

/* Folha de distribuição: quanto de cada item vai para cada tela. Vem das origens das linhas;
 * linha que o técnico mudou à mão é repartida na mesma proporção (maiores restos, sem fração). */
export function distribuicaoPorTela(telas, linhas) {
  const out = new Map((telas || []).map(t => [t.id, new Map()]));
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    const porTela = new Map();
    for (const o of l.origens || []) if (o.tela && out.has(o.tela)) porTela.set(o.tela, (porTela.get(o.tela) || 0) + num(o.qtd));
    const soma = [...porTela.values()].reduce((a, b) => a + b, 0);
    const q = num(l.qtd);
    if (!soma) {
      if ((telas || []).length === 1) out.get(telas[0].id).set(l.item, q);
      continue;
    }
    const partes = [...porTela.entries()].map(([t, v]) => { const exato = q * v / soma; return { t, base: Math.floor(exato), resto: exato - Math.floor(exato) }; });
    let falta = Math.round(q - partes.reduce((s, p) => s + p.base, 0));
    partes.sort((a, b) => b.resto - a.resto).forEach(p => { if (falta > 0) { p.base++; falta--; } });
    for (const p of partes) if (p.base) out.get(p.t).set(l.item, (out.get(p.t).get(l.item) || 0) + p.base);
  }
  return out;
}

/* Números do projeto que viram base das regras (é assim que o projeto mexe na lista).
 * it = a tela dentro do planoSala. Os racks da tela são os dela sozinha (o simulador de regras usa);
 * na lista, os racks vêm da sala inteira (totais). */
function basesDoProjeto(it) {
  const cfg = it.cfg;
  const tipo = RACKS[cfg.rack] ? cfg.rack : 'rack-9';
  const racks = it.pl ? it.pl.energia.racks.length : (it.reguas ? Math.ceil(it.reguas / reguasPorRack(cfg.reguas_rack, tipo)) : 0);
  const ctrl = id => (it.ctrls ? it.ctrls[id] || 0 : it.ctrl.item === id ? it.ctrl.qtd : 0);   // as controladoras contadas nesta tela
  return {
    portas: it.portas, cabos_dados: it.cabos_dados, circuitos_projeto: it.circuitos, reguas: it.reguas, racks,
    racks_5: tipo === 'rack-5' ? racks : 0, racks_9: tipo === 'rack-9' ? racks : 0, racks_12: tipo === 'rack-12' ? racks : 0,
    controladoras: (CONTROLADORAS[it.ctrl.item] || {}).fibra ? 0 : it.ctrl.qtd, ctrl_660: ctrl('send-660'), ctrl_tb1: ctrl('taurus-tb1'), ctrl_tb60: ctrl('taurus-tb60'),
    ctrl_cvt10: ctrl('cvt10'), ctrl_cvt4k: ctrl('cvt4k-s'), ctrl_taurus: ctrl('taurus-tb1') + ctrl('taurus-tb60')
  };
}

// Bases que a tela de regras oferece (a tela é quem dá nome humano a elas).
export const BASES_TELA = ['gabinetes', 'cases', 'colunas', 'linhas', 'largura_m', 'altura_m', 'm2', 'circuitos', 'circuitos_projeto', 'portas',
  'cabos_dados', 'reguas', 'racks', 'racks_5', 'racks_9', 'racks_12', 'controladoras', 'ctrl_660', 'ctrl_tb1', 'ctrl_tb60', 'ctrl_taurus', 'ctrl_cvt10', 'ctrl_cvt4k',
  'apoios', 'mf_192', 'mf_144', 'mf_096', 'pesos', 'mf_segunda_linha', 'tela'];
export const BASES_LISTA = ['lista', 'gabinetes', 'gabinetes_chao', 'cases', 'circuitos', 'telas', 'telas_chao', 'm2',
  'circuitos_projeto', 'portas', 'reguas', 'racks', 'racks_5', 'racks_9', 'racks_12', 'controladoras', 'ctrl_660', 'ctrl_tb1', 'ctrl_tb60', 'ctrl_taurus', 'ctrl_cvt10', 'ctrl_cvt4k'];

/* ============================================================
 * Motor de regras
 * ============================================================ */

function depsDaBase(base) {
  if (!base) return [];
  if (base.startsWith('item:')) return [base.slice(5)];
  if (base.startsWith('itens:')) return base.slice(6).split(',').map(s => s.trim()).filter(Boolean);
  return [];
}

function condicaoOk(cond, valores) {
  if (!cond || !cond.base) return true;
  const v = num(valores[cond.base]), alvo = num(cond.valor);
  switch (cond.op) {
    case '>': return v > alvo + EPS;
    case '<': return v < alvo - EPS;
    case '<=': return v <= alvo + EPS;
    case '=': return Math.abs(v - alvo) < EPS;
    case '!=': return Math.abs(v - alvo) >= EPS;
    default: return v >= alvo - EPS; // '>='
  }
}

function regraValeParaTela(r, tela) {
  if (r.escopo === 'lista') return false;
  if (Array.isArray(r.paineis) && r.paineis.length && !r.paineis.includes(tela.painel)) return false;
  if (Array.isArray(r.montagens) && r.montagens.length && !r.montagens.includes(tela.montagem || 'chao')) return false;
  return true;
}

/* Avalia um conjunto de regras em cascata (regra cuja base é a quantidade de outro item espera
 * aquele item ficar pronto). O que não consegue ficar pronto está num ciclo — vira erro, não trava.
 * valores: bases numéricas; somaInicial: quantidades de itens já conhecidas (ex.: soma das telas).
 * fixos: itens cuja quantidade o técnico decidiu na lista (posto à mão ou fixado) — quem depende
 * deles conta essa quantidade, não a sugerida (3 racks fixados → camlocks de 3 racks).
 */
function avaliar(regras, valores, somaInicial, resolveItem, fixos) {
  const fx = fixos || new Map();
  const qtd = new Map(Object.entries(somaInicial || {}));
  const origens = [];
  const produtores = new Map();
  for (const r of regras) {
    const it = resolveItem(r.item);
    if (!it) continue;
    if (!produtores.has(it)) produtores.set(it, []);
    produtores.get(it).push(r);
  }
  const feitas = new Set();
  const pendentes = regras.filter(r => resolveItem(r.item));
  const prontaItem = it => fx.has(it) || (produtores.get(it) || []).every(r => feitas.has(r.id));
  let andou = true;
  while (andou) {
    andou = false;
    for (const r of pendentes) {
      if (feitas.has(r.id)) continue;
      const deps = depsDaBase(r.base);
      if (!deps.every(prontaItem)) continue;
      feitas.add(r.id); andou = true;
      const vals = r._bases || valores;   // _bases: a regra de um modelo numa tela de placas misturadas
      let valorBase;
      if (deps.length) valorBase = deps.reduce((s, it) => s + (fx.has(it) ? fx.get(it) : (qtd.get(it) || 0)), 0);
      else valorBase = num(vals[r.base]);
      if (!condicaoOk(r.cond, vals)) continue;
      let { qtd: q, bruto } = quantidadeDaRegra(r, valorBase);
      if (!q) continue;
      // Teto: "no máximo N por <base>" (ex.: 2 pesos por peça de mão francesa, mas no máximo 5 por apoio)
      let teto = null;
      if (r.teto && r.teto.base && vals[r.teto.base] != null) {
        const limite = arredonda(num(vals[r.teto.base]) * (r.teto.fator == null || r.teto.fator === '' ? 1 : num(r.teto.fator)), 'cima');
        if (q > limite) { q = limite; teto = { base: r.teto.base, valor: num(vals[r.teto.base]), fator: num(r.teto.fator), limite }; }
        if (!q) continue;
      }
      const it = resolveItem(r.item);
      qtd.set(it, (qtd.get(it) || 0) + q);
      origens.push({
        item: it, regra: r._regra || r.id, base: r.base, valor_base: valorBase, ...(r._rotulo ? { rotulo: r._rotulo } : {}),
        fator: r.fator == null || r.fator === '' ? 1 : num(r.fator), reserva: num(r.reserva), adicional: num(r.adicional),
        multiplo: num(r.multiplo), minimo: num(r.minimo), maximo: num(r.maximo), arred: r.arred || 'cima',
        bruto: +bruto.toFixed(4), qtd: q, teto
      });
    }
  }
  const ciclo = pendentes.filter(r => !feitas.has(r.id)).map(r => r.id);
  return { qtd, origens, ciclo };
}

/* Telas + catálogo + regras → sugestões somadas por item.
 * Devolve { itens: Map(item → {qtd, origens[]}), telas: [{id, bases, erro}], erros: [] }
 * origens de cada item dizem tela, regra, base, fator e resultado — a tela escreve
 * "80 gabinetes × 1 = 80" a partir disso.
 * linhas (opcional): as linhas atuais da lista. O que foi posto à mão também puxa os acessórios pelas
 * mesmas regras (rack à mão → camlocks; régua à mão → prolongas), mesmo numa lista sem painel.
 */
export function calcularSugestoes(telas, catalogo, regras, { sala, linhas } = {}) {
  const cat = indexar(catalogo);
  // o projeto da sala inteira: racks repartidos entre as telas, controladoras de cada tela
  const ps = planoSala(telas, cat, sala);
  const daSala = new Map(ps.telas.map(it => [it.tela, it]));
  const ativas = (regras || []).filter(r => r && r.ativa !== false && r.item);
  const itens = new Map();
  const erros = [];
  const infoTelas = [];
  const somaTelas = {};
  const totais = { lista: 1, gabinetes: 0, gabinetes_chao: 0, cases: 0, circuitos: 0, telas: 0, telas_chao: 0, m2: 0,
    circuitos_projeto: ps.circuitos, portas: ps.portas, reguas: ps.reguas, racks: ps.racks.length,
    racks_5: ps.racks.filter(r => r.tipo === 'rack-5').length, racks_9: ps.racks.filter(r => r.tipo === 'rack-9').length,
    racks_12: ps.racks.filter(r => r.tipo === 'rack-12').length,
    // as do setor de LED: o CVT (fibra da série H) é separado por outro setor
    controladoras: Object.entries(ps.controladoras).filter(([c]) => !(CONTROLADORAS[c] || {}).fibra).reduce((a, [, q]) => a + q, 0),
    ctrl_660: ps.controladoras['send-660'] || 0, ctrl_tb1: ps.controladoras['taurus-tb1'] || 0, ctrl_tb60: ps.controladoras['taurus-tb60'] || 0,
    ctrl_cvt10: ps.controladoras['cvt10'] || 0, ctrl_cvt4k: ps.controladoras['cvt4k-s'] || 0,
    ctrl_taurus: (ps.controladoras['taurus-tb1'] || 0) + (ps.controladoras['taurus-tb60'] || 0) };

  const juntar = (o, extra) => {
    if (!itens.has(o.item)) itens.set(o.item, { qtd: 0, origens: [] });
    const reg = itens.get(o.item);
    reg.qtd += o.qtd;
    reg.origens.push(Object.assign({}, o, extra));
  };

  for (const tela of telas || []) {
    const painelItem = cat.get(tela.painel);
    if (!painelItem || !painelItem.painel) {
      infoTelas.push({ id: tela.id, bases: null, erro: 'sem_painel' });
      erros.push({ tipo: 'tela_sem_painel', tela: tela.id });
      continue;
    }
    const bases = geometria(tela, painelItem.painel, outrosModelos(tela, cat));
    if (bases.gabinetes && daSala.has(tela)) Object.assign(bases, basesDoProjeto(daSala.get(tela)));
    infoTelas.push({ id: tela.id, bases, erro: bases.gabinetes ? null : 'sem_medida' });
    if (!bases.gabinetes) continue;
    totais.telas++; totais.gabinetes += bases.gabinetes; totais.cases += bases.cases;
    totais.circuitos += bases.circuitos; totais.m2 += bases.m2;
    if (bases.chao) { totais.telas_chao++; totais.gabinetes_chao += bases.gabinetes; }

    let daTela = ativas.filter(r => regraValeParaTela(r, tela));
    const mx = bases.mistura;
    if (mx) {
      // placas misturadas: as regras de um modelo (o case do painel, jumpers, chapinhas…) valem com os gabinetes e
      // cases dos modelos a que servem (NT 0,5 × 0,5 → jumper de 1 m; NT 0,5 × 1 → de 1,5 m); as outras, para a
      // tela inteira. Modelos que dão no mesmo item somam antes de arredondar (3 lotes de NT → um jumper de 1 m só,
      // sem a sobra do arredondamento em cada lote). A cópia sem o modelo da tela leva o id da regra em _regra.
      const doModelo = r => r.item === '@painel' || (Array.isArray(r.paineis) && r.paineis.length > 0);
      const ls = Object.keys(mx.modelos);
      const nomeDe = l => { const c = cat.get(mx.ids[l]); return (c && c.nome ? String(c.nome).replace(/^Case de Led\s+/i, '') : '') || mx.modelos[l].modelo || ''; };
      const copias = [];
      for (const r of ativas) {
        if (!doModelo(r)) continue;
        const grupos = new Map();   // item → as letras dos modelos que dão nele
        for (const l of ls) {
          if (!regraValeParaTela(r, Object.assign({}, tela, { painel: mx.ids[l] }))) continue;
          const item = r.item === '@painel' ? mx.ids[l] : r.item;
          if (!grupos.has(item)) grupos.set(item, []);
          grupos.get(item).push(l);
        }
        for (const [item, lt] of grupos) {
          const b = Object.assign({}, bases);
          for (const k of ['gabinetes', 'cases', 'm2']) b[k] = +lt.reduce((s, l) => s + mx.partes[l][k], 0).toFixed(3);
          copias.push(Object.assign({}, r, {
            id: lt[0] === 'a' ? r.id : r.id + '#' + lt.join(''), _regra: r.id, _bases: b, item,
            _rotulo: lt.length === ls.length ? '' : lt.map(nomeDe).join(' + ')
          }));
        }
      }
      daTela = daTela.filter(r => !doModelo(r)).concat(copias);
    }
    const resolve = id => (id === '@painel' ? tela.painel : (cat.has(id) ? id : null));
    const res = avaliar(daTela, bases, null, resolve);
    for (const id of res.ciclo) erros.push({ tipo: 'ciclo', regra: id.replace(/#[a-d]+$/, ''), tela: tela.id });
    for (const o of res.origens) {
      const rotulo = o.rotulo;
      delete o.rotulo;
      juntar(o, { tela: tela.id, tela_nome: rotulo ? [tela.nome, rotulo].filter(Boolean).join(' · ') : tela.nome || '' });
      somaTelas[o.item] = (somaTelas[o.item] || 0) + o.qtd;
    }
  }

  // O que está na lista por decisão do técnico: posto à mão (origem manual) ou com a quantidade fixada.
  const aMao = {}, fixos = new Map();
  for (const l of linhas || []) {
    if (!l || l.recusado || !l.item) continue;
    if (l.origem === 'manual') aMao[l.item] = (aMao[l.item] || 0) + num(l.qtd);
    if (l.origem === 'manual' || l.travado) fixos.set(l.item, (fixos.get(l.item) || 0) + num(l.qtd));
  }
  const resolveLista = id => (id !== '@painel' && cat.has(id) ? id : null);
  const somaLista = Object.assign({}, somaTelas);
  // Regras de tela que partem de outro item (régua → prolongas) valem também para o que foi posto à mão
  // — só o que passa do que as telas já trouxeram, para não contar duas vezes.
  const extraMao = {};
  for (const [it, q] of Object.entries(aMao)) { const e = q - (somaTelas[it] || 0); if (e > EPS) extraMao[it] = e; }
  if (Object.keys(extraMao).length) {
    const avulsas = ativas.filter(r => r.escopo !== 'lista' && !(Array.isArray(r.paineis) && r.paineis.length) &&
      depsDaBase(r.base).length && !depsDaBase(r.base).includes('@painel'));
    const res = avaliar(avulsas, {}, extraMao, resolveLista);
    for (const id of res.ciclo) erros.push({ tipo: 'ciclo', regra: id, tela: null });
    for (const o of res.origens) {
      juntar(o, { tela: null, tela_nome: 'Itens postos à mão' });
      somaLista[o.item] = (somaLista[o.item] || 0) + o.qtd;
    }
  }

  if (totais.telas || fixos.size) {
    let daLista = ativas.filter(r => r.escopo === 'lista');
    // sem painel (lista de complemento): só as regras que partem de itens — nada de "1 por lista"
    if (!totais.telas) daLista = daLista.filter(r => depsDaBase(r.base).length);
    const res = avaliar(daLista, totais, somaLista, resolveLista, fixos);
    for (const id of res.ciclo) erros.push({ tipo: 'ciclo', regra: id, tela: null });
    for (const o of res.origens) juntar(o, { tela: null, tela_nome: '' });
  }

  for (const [id, it] of itens) if (!it.qtd) itens.delete(id);
  return { itens, telas: infoTelas, totais, erros, sala: ps };
}

/* ============================================================
 * Linhas da lista: mesclar sugestões sem perder edição nem check
 * ============================================================ */

export function temSeparacao(l) { return num(l.sep_qtd) > 0 || !!l.sep_marca; }

/* Aplica as sugestões sobre as linhas atuais.
 *  - linha travada (o técnico mudou a quantidade): mantém a quantidade dele, só atualiza o "sugerido"
 *  - linha recusada (o técnico removeu): continua fora, não volta sozinha
 *  - linha manual: nunca é mexida pela regra
 *  - linha que a regra parou de sugerir: some, a não ser que esteja travada ou já separada
 * Nada aqui apaga check de separação: os campos sep_* são copiados como estão.
 * Devolve { linhas, diff } — o diff é o que a tela mostra antes de aplicar numa lista em separação.
 */
export function aplicarSugestoes(linhasAtuais, sugestoes, { novoId, listaId } = {}) {
  const sug = sugestoes instanceof Map ? sugestoes : new Map(Object.entries(sugestoes || {}));
  const linhas = [];
  const diff = [];
  const vistos = new Set();
  const repetidas = repetidasQueSaem(linhasAtuais);
  for (const l of linhasAtuais || []) {
    if (repetidas.has(l.id)) { diff.push({ item: l.item, de: num(l.qtd), para: 0, tipo: 'repetida' }); continue; }
    const s = sug.get(l.item);
    vistos.add(l.item);
    if (s) {
      const nl = Object.assign({}, l, { sug: s.qtd, origens: s.origens });
      if (l.origem === 'regra' && !l.travado && !l.recusado && num(l.qtd) !== s.qtd) {
        diff.push({ item: l.item, de: num(l.qtd), para: s.qtd, tipo: 'mudou' });
        nl.qtd = s.qtd;
      }
      linhas.push(nl);
    } else if (l.origem === 'regra') {
      if (l.travado || temSeparacao(l) || l.recusado) {
        linhas.push(Object.assign({}, l, { sug: 0, origens: [] }));
      } else {
        diff.push({ item: l.item, de: num(l.qtd), para: 0, tipo: 'saiu' });
      }
    } else {
      linhas.push(Object.assign({}, l));
    }
  }
  for (const [item, s] of sug) {
    if (vistos.has(item)) continue;
    linhas.push({
      id: novoId ? novoId() : undefined, lista: listaId, item, qtd: s.qtd, sug: s.qtd, origem: 'regra',
      travado: false, recusado: false, origens: s.origens, obs: '',
      sep_qtd: null, sep_marca: null, sep_por: null, sep_em: null,
      ret_ok: null, ret_avaria: null, ret_por: null, ret_em: null
    });
    diff.push({ item, de: 0, para: s.qtd, tipo: 'entrou' });
  }
  // a quantidade não muda mas a SUGESTÃO muda (linha fixada à mão, limite por cabo novo — Piscina do John Deere,
  // 08/12/2026): vale gravar, para o aviso "você fixou 10 — a regra sugere 5" mostrar a conta de hoje
  const antes = new Map((linhasAtuais || []).map(l => [l.id, l]));
  const sg = x => (x == null || x === '' ? null : num(x));
  const sugMudou = linhas.some(l => antes.has(l.id) && sg(antes.get(l.id).sug) !== sg(l.sug));
  return { linhas, diff, sugMudou };
}

/* O mesmo item duas vezes na lista. Aconteceu na Plenária do John Deere (08/12/2026): um aparelho atrasado
 * recalculou sem ver as linhas que já existiam e criou outras (NT Reto 9 + 9). Rede de segurança:
 *  - nenhuma cópia com decisão de alguém → fica a de menor id (a mesma em todos os aparelhos), as outras saem;
 *  - quantidade mexida ou separação numa cópia → saem só as cópias "puras" (fica o que o técnico fez);
 *  - uma cópia removida à mão → nada muda (pode ser justamente a cópia que o técnico tirou).
 * Devolve os ids das linhas que saem. */
const linhaPura = l => l.origem === 'regra' && !l.travado && !l.recusado && !temSeparacao(l) && !l.cat
  && l.ret_ok == null && !num(l.ret_avaria) && !String(l.obs || '').trim();
export function repetidasQueSaem(linhas) {
  const porItem = new Map();
  for (const l of linhas || []) {
    if (l.origem !== 'regra') continue;
    if (!porItem.has(l.item)) porItem.set(l.item, []);
    porItem.get(l.item).push(l);
  }
  const sai = new Set();
  for (const ls of porItem.values()) {
    if (ls.length < 2 || ls.some(l => l.recusado)) continue;
    const puras = ls.filter(linhaPura);
    if (puras.length === ls.length) {
      const fica = ls.reduce((a, b) => (String(b.id) < String(a.id) ? b : a));
      for (const l of ls) if (l !== fica) sai.add(l.id);
    } else for (const l of puras) sai.add(l.id);
  }
  return sai;
}

/* Itens que continuam mais de uma vez na lista (ativos): a tela avisa para o técnico decidir. */
export function itensRepetidos(linhas) {
  const n = new Map();
  for (const l of linhas || []) if (linhaAtiva(l)) n.set(l.item, (n.get(l.item) || 0) + 1);
  return [...n].filter(([, q]) => q > 1).map(([item, vezes]) => ({ item, vezes }));
}

/* O técnico mudou a quantidade na mão → trava. Voltar ao valor sugerido destrava. */
export function editarQuantidade(linha, qtd) {
  const q = Math.max(0, num(qtd));
  const nl = Object.assign({}, linha, { qtd: q });
  if (linha.origem === 'regra') nl.travado = linha.sug == null ? true : q !== num(linha.sug);
  return nl;
}

export function linhaAtiva(l) { return !l.recusado && num(l.qtd) > 0; }

/* Item avulso (fora do catálogo) — pedido do Caio, 08/12/2026: "incluir um item aleatório na lista, algo que não
 * seja padrão do catálogo". A linha guarda item = 'avulso:<nome>' (o nome é a chave: o mesmo avulso em duas salas
 * soma no total do evento) e a categoria em linha.cat. Não entra no estoque nem em regra. */
export const AVULSO = 'avulso:';
export const ehAvulso = id => typeof id === 'string' && id.startsWith(AVULSO);
export const nomeAvulso = id => String(id).slice(AVULSO.length);
export const idAvulso = nome => AVULSO + String(nome || '').replace(/\s+/g, ' ').trim();
/* o item da linha: o do catálogo ou, no avulso, um "de mentira" com o nome e a categoria da linha (vai no fim da
 * categoria); item que saiu do catálogo: null */
export function itemDaLinha(l, cat) {
  const c = l && cat.get(l.item);
  if (c) return c;
  if (l && ehAvulso(l.item)) return { id: l.item, nome: nomeAvulso(l.item), cat: l.cat || 'outros', un: 'un', ordem: 1e9, avulso: true };
  return null;
}

/* Linhas travadas cuja regra hoje sugere outra coisa — a tela avisa "a regra sugere 80, você fixou 60". */
export function divergencias(linhas) {
  return (linhas || []).filter(l => l.origem === 'regra' && l.travado && !l.recusado && l.sug != null && num(l.sug) !== num(l.qtd))
    .map(l => ({ id: l.id, item: l.item, qtd: num(l.qtd), sug: num(l.sug) }));
}

/* ============================================================
 * Totais da lista (caminhão e gerador)
 * ============================================================ */

export function totaisLista(lista, linhas, catalogo) {
  const cat = indexar(catalogo);
  let volumesLed = 0, pecas = 0, pesoItens = 0, itensSemPeso = 0, nLinhas = 0;
  let gabinetes = 0, pesoPainel = 0, potMax = 0, potMed = 0, m2 = 0;
  for (const t of (lista && lista.telas) || []) {
    const c = cat.get(t.painel);
    if (!c || !c.painel) continue;
    const g = geometria(t, c.painel, outrosModelos(t, cat));
    gabinetes += g.gabinetes; pesoPainel += g.peso_painel_kg; potMax += g.potencia_max_w; potMed += g.potencia_med_w; m2 += g.m2;
  }
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    nLinhas++;
    const c = cat.get(l.item);
    const q = num(l.qtd);
    pecas += q;
    if (c && c.cat === 'led') { volumesLed += q; continue; }
    if (c && num(c.peso_kg) > 0) pesoItens += q * num(c.peso_kg);
    else itensSemPeso++;
  }
  return {
    linhas: nLinhas, pecas, cases_led: volumesLed, gabinetes, m2: +m2.toFixed(2),
    peso_painel_kg: +pesoPainel.toFixed(1), peso_itens_kg: +pesoItens.toFixed(1),
    peso_total_kg: +(pesoPainel + pesoItens).toFixed(1), itens_sem_peso: itensSemPeso,
    potencia_max_w: potMax, potencia_med_w: potMed
  };
}

/* ============================================================
 * Separação (checklist do galpão)
 * ============================================================ */

export function statusSeparacao(l) {
  if (l.sep_marca === 'na') return 'na';
  if (l.sep_marca === 'faltou') return 'faltou';
  const s = num(l.sep_qtd), q = num(l.qtd);
  if (!s) return 'pendente';
  if (s >= q) return 'ok';
  return 'parcial';
}

export function marcarSeparado(linha, { qtd, por, em }) {
  const q = qtd == null ? num(linha.qtd) : Math.max(0, num(qtd));
  return Object.assign({}, linha, { sep_qtd: q, sep_marca: null, sep_por: por || null, sep_em: em || null });
}
export function marcarFalta(linha, { por, em, obs }) {
  return Object.assign({}, linha, { sep_marca: 'faltou', sep_por: por || null, sep_em: em || null, obs: obs != null ? obs : linha.obs });
}
export function marcarNaoAplica(linha, { por, em }) {
  return Object.assign({}, linha, { sep_marca: 'na', sep_por: por || null, sep_em: em || null });
}
export function desmarcar(linha) {
  return Object.assign({}, linha, { sep_qtd: null, sep_marca: null, sep_por: null, sep_em: null });
}

export function progressoSeparacao(linhas) {
  const r = { total: 0, ok: 0, parcial: 0, pendente: 0, faltou: 0, na: 0, resolvidos: 0, pct: 0 };
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    const s = statusSeparacao(l);
    r[s]++;
    if (s === 'na') continue;
    r.total++;
    if (s === 'ok') r.resolvidos++;
  }
  r.pct = r.total ? Math.round((r.resolvidos / r.total) * 100) : 0;
  return r;
}

/* Fechar a separação: o que não está ok precisa de justificativa (a tela cobra o texto). */
export function pendenciasSeparacao(linhas) {
  return (linhas || []).filter(l => linhaAtiva(l)).map(l => ({ l, s: statusSeparacao(l) }))
    .filter(x => x.s === 'pendente' || x.s === 'parcial' || x.s === 'faltou')
    .map(x => ({ id: x.l.id, item: x.l.item, status: x.s, qtd: num(x.l.qtd), separado: num(x.l.sep_qtd) }));
}

/* A ordem escolhida por cima da ordem padrão: o que está na escolhida vai na posição dela; o que não está (item novo,
 * folha nova) fica logo depois de quem vem antes dele na padrão. */
export function ordenarPelaEscolha(padrao, escolha) {
  if (!Array.isArray(escolha) || !escolha.length) return padrao.slice();
  const pos = new Map();
  escolha.forEach((k, i) => { if (!pos.has(k)) pos.set(k, i); });
  let r = -1, d = 0;
  return padrao.map((k, i) => {
    if (pos.has(k)) { r = pos.get(k); d = 0; return { k, r, i }; }
    d += 1e-3;
    return { k, r: r + d, i };
  }).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.k);
}

/* As categorias da lista (pedido do Caio, 08/12/2026: "criar uma categoria provisória só para essa lista, tipo
 * Backup"): as do catálogo (na ordem escolhida), as da lista (lista.categorias: [{ id, nome, depois }], depois = a
 * categoria de antes; sem, no fim) e Outros. de(linha) = a categoria da linha nesta lista: linha.cat (a pessoa
 * mudou, ou o avulso) quando existe aqui; senão a do catálogo. */
export function categoriasDaLista(lista, ordemCat, nomes, cat) {
  const extras = ((lista && lista.categorias) || []).filter(c => c && c.id && c.nome);
  const ordem = (ordemCat || []).filter(k => k !== 'outros');
  for (const c of extras) { const i = c.depois ? ordem.indexOf(c.depois) : -1; if (i >= 0) ordem.splice(i + 1, 0, c.id); else ordem.push(c.id); }
  ordem.push('outros');
  const nm = Object.assign({}, nomes || {}, Object.fromEntries(extras.map(c => [c.id, c.nome])));
  const tem = new Set(ordem);
  return {
    ordem, extras, extra: new Set(extras.map(c => c.id)),
    nome: k => nm[k] || 'Outros',
    de: l => {
      if (l && l.cat && tem.has(l.cat)) return l.cat;
      const c = cat && itemDaLinha(l, cat);
      return c && c.cat && tem.has(c.cat) ? c.cat : 'outros';
    }
  };
}

/* Ordem de separação: as categorias na ordem do Catálogo (ordemCat) e, dentro de cada uma, a ordem do galpão
 * (ordem do item) — nunca a ordem em que a lista foi montada. Com a lista: as categorias dela (as criadas só nela,
 * linha.cat) e a ordem que a pessoa arrastou (lista.ordem_itens: os itens, na ordem). Sem ordemCat, só a ordem do item. */
export function ordenarParaSeparar(linhas, catalogo, ordemCat, { lista } = {}) {
  const cat = indexar(catalogo);
  const ls = linhas || [];
  const nome = l => { const c = itemDaLinha(l, cat); return String(c ? c.nome : l.item); };
  const ordItem = l => num((itemDaLinha(l, cat) || {}).ordem);
  if (!lista) {
    const pos = new Map((ordemCat || []).map((c, i) => [c, i]));
    const pc = c => (pos.size ? (c && pos.has(c.cat) ? pos.get(c.cat) : pos.size) : 0);
    return ls.slice().sort((a, b) => {
      const ca = itemDaLinha(a, cat), cb = itemDaLinha(b, cat);
      return (pc(ca) - pc(cb)) || (num(ca && ca.ordem) - num(cb && cb.ordem)) || nome(a).localeCompare(nome(b));
    });
  }
  const C = categoriasDaLista(lista, ordemCat, null, cat);
  const pos = new Map(C.ordem.map((c, i) => [c, i]));
  const padrao = ls.slice().sort((a, b) => (pos.get(C.de(a)) - pos.get(C.de(b))) || (ordItem(a) - ordItem(b)) || nome(a).localeCompare(nome(b)));
  const escolha = Array.isArray(lista.ordem_itens) ? lista.ordem_itens : null;
  if (!escolha || !escolha.length) return padrao;
  // dentro de cada categoria, a ordem arrastada (pelo item; o mesmo item duas vezes fica junto)
  const out = [];
  for (const k of C.ordem) {
    const daCat = padrao.filter(l => C.de(l) === k);
    if (!daCat.length) continue;
    const ids = ordenarPelaEscolha([...new Set(daCat.map(l => l.item))], escolha);
    for (const id of ids) out.push(...daCat.filter(l => l.item === id));
  }
  return out;
}

/* Categorias do catálogo na ordem escolhida (Catálogo → Categorias); sem nada salvo, as de fábrica.
 * Categoria que algum item usa e não está na lista (backup antigo, outro aparelho) entra no fim — item nunca some. */
export function categoriasEmOrdem(salvas, padrao, catalogo) {
  const base = Array.isArray(salvas) && salvas.length ? salvas : (padrao || []);
  const out = [], vistos = new Set();
  for (const c of base) {
    if (!c || !c.id || vistos.has(c.id)) continue;
    vistos.add(c.id);
    out.push({ id: c.id, nome: String(c.nome || c.id) });
  }
  for (const it of catalogo || []) if (it && it.cat && !vistos.has(it.cat)) { vistos.add(it.cat); out.push({ id: it.cat, nome: it.cat }); }
  return out;
}

/* ---------- Patrimônio: o número de cada peça (rack, processadora…) ---------- */

/* "0012, 0015 (nova linha) PJ-20 ; 0012" → ['0012', '0015', 'PJ-20'] (vírgula, ponto e vírgula ou uma por linha; sem repetir) */
export function lerPatrimonios(texto) {
  const out = [];
  for (const p of (Array.isArray(texto) ? texto : String(texto || '').split(/[\n,;]+/))) {
    const v = String(p == null ? '' : p).trim().replace(/\s+/g, ' ');
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/* O que se digita para acrescentar patrimônio: um número, vários (vírgula, ponto e vírgula ou um por linha) ou uma
 * FAIXA — "0012 a 0030", "R9-001 até R9-040", "LED 01 … 20", "100 - 120" (traço só com espaço dos dois lados:
 * "R9-12" é um número só). Os zeros à esquerda são mantidos (001 a 040 → 001, 002 … 040). Faixa de mais de
 * 2.000 números fica como texto (provável erro de digitação). */
const FAIXA_PAT = /^(.*?)(\d+)(?:\s+(?:a|at[eé]|à)\s+|\s*(?:\.{2,3}|…|–|—)\s*|\s+-\s+)(.*?)(\d+)$/i;
export function expandirPatrimonios(texto) {
  const out = [];
  for (const parte of lerPatrimonios(texto)) {
    const m = parte.match(FAIXA_PAT);
    const pre = m ? m[1] : '', a = m ? +m[2] : 0, b = m ? +m[4] : 0;
    if (!m || (m[3] && m[3] !== pre) || b < a || b - a >= 2000) { if (!out.includes(parte)) out.push(parte); continue; }
    const larg = m[2].length > 1 && (m[2][0] === '0' || m[2].length === m[4].length) ? m[2].length : 0;
    for (let n = a; n <= b; n++) { const p = pre + String(n).padStart(larg, '0'); if (!out.includes(p)) out.push(p); }
  }
  return out;
}
/* Ordem natural: R9-2 antes de R9-10 */
export const ordenarPatrimonios = ps => lerPatrimonios(ps).sort((x, y) => x.localeCompare(y, 'pt-BR', { numeric: true, sensitivity: 'base' }));

/* Os patrimônios deste item que já estão em OUTRA lista no mesmo período (não cancelada nem retornada).
 * Lista sem as datas conta como "no mesmo período" — melhor avisar à toa do que mandar a mesma peça para dois lugares.
 * Devolve Map(número → [listas]). */
export function patrimoniosEmUso(lista, item, listas, linhas) {
  const por = new Map((listas || []).map(l => [l.id, l]));
  const datas = l => D.valida(l.ida) && D.valida(l.volta || l.ida);
  const cruza = (a, b) => !(datas(a) && datas(b)) || (a.ida <= (b.volta || b.ida) && b.ida <= (a.volta || a.ida));
  const out = new Map();
  for (const ln of linhas || []) {
    if (ln.item !== item || ln.lista === (lista && lista.id) || ln.recusado || !Array.isArray(ln.patrimonios) || !ln.patrimonios.length) continue;
    const l = por.get(ln.lista);
    if (!l || l.status === 'cancelada' || l.status === 'retornada' || !cruza(lista || {}, l)) continue;
    for (const p of ln.patrimonios) { if (!out.has(p)) out.set(p, []); if (!out.get(p).includes(l)) out.get(p).push(l); }
  }
  return out;
}

/* ---------- Histórico do catálogo: o que mudou num item ---------- */
const CAMPOS_ITEM = [['nome', 'Nome'], ['cat', 'Categoria'], ['un', 'Unidade'], ['qtd', 'Inventário'], ['peso_kg', 'Peso (kg)'],
  ['ordem', 'Ordem no galpão'], ['ativo', 'Ativo'], ['obs', 'Observação']];
const CAMPOS_PAINEL = [['modelo', 'Modelo do painel'], ['larg_m', 'Largura do gabinete (m)'], ['alt_m', 'Altura do gabinete (m)'], ['kg', 'Peso do gabinete (kg)'],
  ['px_l', 'Pixels de largura'], ['px_a', 'Pixels de altura'], ['w_max', 'Consumo máx. (W)'], ['w_med', 'Consumo médio (W)'],
  ['por_case', 'Gabinetes por case'], ['por_circuito', 'Gabinetes por circuito'], ['px_porta', 'Pixels por porta']];

/* antes (ou null, item novo) × depois → [{ campo, rotulo, de, para }] em texto pronto para mostrar.
 * Patrimônio sai como o que entrou e o que saiu: { campo: 'patrimonios', mais: [...], menos: [...] }. */
export function mudancasItem(antes, depois, nomeCat) {
  const nc = id => (nomeCat && nomeCat[id]) || id || '—';
  const txt = (campo, v) => {
    if (campo === 'cat') return nc(v);
    if (campo === 'ativo') return v === false ? 'Não' : 'Sim';
    if (campo === 'qtd') return v == null || v === '' ? 'não contado' : String(v).replace('.', ',');
    if (v == null || v === '') return '—';
    return typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  };
  const a = antes || {}, d = depois || {};
  const out = [];
  const igual = (x, y) => (x == null || x === '' ? null : x) === (y == null || y === '' ? null : y) || (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) < EPS);
  for (const [k, rot] of CAMPOS_ITEM) {
    const x = k === 'ativo' ? a[k] !== false : a[k], y = k === 'ativo' ? d[k] !== false : d[k];
    if (!antes && (y == null || y === '' || (k === 'ativo' && y))) continue;
    if (!igual(x, y)) out.push({ campo: k, rotulo: rot, de: antes ? txt(k, a[k]) : null, para: txt(k, d[k]) });
  }
  const pa = a.painel || {}, pd = d.painel || {};
  if (a.painel || d.painel) for (const [k, rot] of CAMPOS_PAINEL) {
    if (!igual(pa[k], pd[k]) && !(!antes && (pd[k] == null || pd[k] === ''))) out.push({ campo: 'painel.' + k, rotulo: rot, de: antes ? txt(k, pa[k]) : null, para: txt(k, pd[k]) });
  }
  const ap = lerPatrimonios(a.patrimonios), dp = lerPatrimonios(d.patrimonios);
  const mais = dp.filter(p => !ap.includes(p)), menos = ap.filter(p => !dp.includes(p));
  if (mais.length || menos.length) out.push({ campo: 'patrimonios', rotulo: 'Patrimônio', mais, menos });
  return out;
}

/* [{…}] → "Inventário: 10 → 12; Patrimônio: + 0012, 0015" */
export function textoMudancas(ms) {
  return (ms || []).map(m => {
    if (m.campo === 'patrimonios') return 'Patrimônio: ' + [m.mais.length ? '+ ' + m.mais.join(', ') : '', m.menos.length ? '− ' + m.menos.join(', ') : ''].filter(Boolean).join('; ');
    return m.de == null ? `${m.rotulo}: ${m.para}` : `${m.rotulo}: ${m.de} → ${m.para}`;
  }).join('; ');
}

/* id de uma categoria nova a partir do nome ("Iluminação" → "iluminacao"), sem repetir um que já existe */
export function idCategoria(nome, existentes) {
  const base = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'categoria';
  const usados = new Set(existentes || []);
  let id = base, n = 2;
  while (usados.has(id) || id === 'outros') id = base + '-' + n++;
  return id;
}

/* ============================================================
 * Retorno do evento
 * ============================================================ */

// O que efetivamente saiu: o que foi separado; sem separação registrada, o que está na lista.
export function quantidadeEnviada(l) {
  const s = statusSeparacao(l);
  if (s === 'na') return 0;
  if (s === 'pendente') return num(l.qtd);
  return num(l.sep_qtd);
}

export function linhaRetorno(l) {
  const enviado = quantidadeEnviada(l);
  const respondido = l.ret_ok != null;
  const ok = num(l.ret_ok), avaria = num(l.ret_avaria);
  const falta = respondido ? Math.max(0, enviado - ok - avaria) : null;
  const sobra = respondido ? Math.max(0, ok + avaria - enviado) : 0;
  return { id: l.id, item: l.item, enviado, respondido, ok, avaria, falta, sobra };
}

export function resumoRetorno(linhas) {
  const r = { linhas: 0, respondidas: 0, enviado: 0, ok: 0, avaria: 0, falta: 0, itens_falta: 0, itens_avaria: 0 };
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    const x = linhaRetorno(l);
    if (!x.enviado) continue;
    r.linhas++; r.enviado += x.enviado;
    if (!x.respondido) continue;
    r.respondidas++; r.ok += x.ok; r.avaria += x.avaria; r.falta += x.falta;
    if (x.falta) r.itens_falta++;
    if (x.avaria) r.itens_avaria++;
  }
  r.pct = r.linhas ? Math.round((r.respondidas / r.linhas) * 100) : 0;
  return r;
}

/* Fechar o retorno: o que faltou sai do inventário (movimento de perda, reversível) e o que voltou
 * com avaria abre manutenção. Linha sem resposta impede o fechamento.
 */
export function fecharRetorno(lista, linhas, { novoId, hoje, por }) {
  const semResposta = [];
  const movimentos = [];
  const manutencoes = [];
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    const x = linhaRetorno(l);
    if (!x.enviado) continue;
    if (!x.respondido) { semResposta.push(l.id); continue; }
    // origem: o nome do evento fica gravado na perda — o histórico continua dizendo de onde sumiu mesmo se a lista for excluída
    if (x.falta > 0) movimentos.push({
      id: novoId(), item: l.item, qtd: -x.falta, tipo: 'perda', lista: lista.id, linha: l.id, data: hoje, por: por || null, obs: '',
      origem: { os: lista.os || '', evento: lista.evento || '', sala: lista.sala || '', cliente: lista.cliente || '', ida: lista.ida || null, volta: lista.volta || null }
    });
    if (x.avaria > 0) manutencoes.push({
      id: novoId(), item: l.item, qtd: x.avaria, status: 'aberta', defeito: '', origem_lista: lista.id,
      aberta_em: hoje, aberta_por: por || null, previsao: null, concluida_em: null, consertadas: 0, descartadas: 0, solucao: ''
    });
  }
  return { ok: semResposta.length === 0, semResposta, movimentos, manutencoes };
}

/* Item que "sumiu" e apareceu depois: devolve ao inventário sem apagar o registro da perda. */
export function recuperarPerda(perda, { novoId, hoje, por, qtd }) {
  const q = Math.min(Math.abs(num(perda.qtd)), qtd == null ? Math.abs(num(perda.qtd)) : Math.max(0, num(qtd)));
  return { id: novoId(), item: perda.item, qtd: q, tipo: 'recuperado', ref: perda.id, lista: perda.lista || null, data: hoje, por: por || null, obs: '' };
}

/* Histórico do que sumiu: o que não voltou de evento (perda) e o ajuste de inventário para menos ("sumiu no galpão").
 * Nada disso se apaga: o que aparecer depois entra como outro movimento (recuperado, ref = o sumiço).
 * registros: do mais novo ao mais velho; porItem / porLista / porMes com qtd, apareceu e resta (ainda sumido). */
export const ehSumico = mv => !!mv && (mv.tipo === 'perda' || (mv.tipo === 'ajuste' && num(mv.qtd) < 0));
export function historicoSumicos(movimentos, { de, ate, item } = {}) {
  const recup = new Map();
  for (const mv of movimentos || []) if (mv.tipo === 'recuperado' && mv.ref) recup.set(mv.ref, (recup.get(mv.ref) || 0) + num(mv.qtd));
  const registros = (movimentos || []).filter(ehSumico)
    .filter(mv => (!de || String(mv.data || '') >= de) && (!ate || String(mv.data || '') <= ate) && (!item || mv.item === item))
    .map(mv => {
      const qtd = Math.abs(num(mv.qtd)), apareceu = Math.min(qtd, recup.get(mv.id) || 0);
      return { mov: mv, item: mv.item, data: mv.data || '', qtd, apareceu, resta: qtd - apareceu, deEvento: mv.tipo === 'perda', lista: mv.lista || null };
    })
    .sort((a, b) => b.data.localeCompare(a.data));
  const soma = (m, k, r, extra) => {
    if (!m.has(k)) m.set(k, Object.assign({ qtd: 0, apareceu: 0, resta: 0, vezes: 0, ultima: '' }, extra && extra()));
    const x = m.get(k);
    x.qtd += r.qtd; x.apareceu += r.apareceu; x.resta += r.resta; x.vezes++;
    if (r.data > x.ultima) x.ultima = r.data;
    return x;
  };
  const porItem = new Map(), porLista = new Map(), porMes = new Map();
  for (const r of registros) {
    const i = soma(porItem, r.item, r, () => ({ listas: new Set() }));
    if (r.deEvento) i.listas.add(r.lista || r.mov.id);
    if (r.deEvento) soma(porLista, r.lista || r.mov.id, r, () => ({ origem: r.mov.origem || null, itens: [] })).itens.push(r);
    if (r.data) soma(porMes, r.data.slice(0, 7), r);
  }
  const ordem = m => new Map([...m.entries()].sort((a, b) => b[1].resta - a[1].resta || b[1].qtd - a[1].qtd || b[1].ultima.localeCompare(a[1].ultima)));
  const tot = k => registros.reduce((s, r) => s + r[k], 0);
  return { registros, porItem: ordem(porItem), porLista: new Map([...porLista.entries()].sort((a, b) => b[1].ultima.localeCompare(a[1].ultima))), porMes,
    qtd: tot('qtd'), apareceu: tot('apareceu'), resta: tot('resta') };
}

/* ============================================================
 * Estoque e disponibilidade
 * ============================================================ */

export const STATUS_BLOQUEIA = ['pronta', 'separando', 'separada', 'em_evento'];
export const STATUS_MANUT_ABERTA = ['aberta', 'em_reparo', 'aguardando_peca'];

export function estoqueAtual(catalogo, movimentos) {
  const m = new Map();
  for (const c of catalogo || []) m.set(c.id, c.qtd == null || c.qtd === '' ? null : num(c.qtd));
  for (const mv of movimentos || []) {
    if (!m.has(mv.item) || m.get(mv.item) == null) continue;
    m.set(mv.item, m.get(mv.item) + num(mv.qtd));
  }
  return m;
}

export function emManutencao(manutencoes) {
  const m = new Map();
  for (const x of manutencoes || []) {
    if (!STATUS_MANUT_ABERTA.includes(x.status)) continue;
    const resta = Math.max(0, num(x.qtd) - num(x.consertadas) - num(x.descartadas));
    m.set(x.item, (m.get(x.item) || 0) + resta);
  }
  return m;
}

/* Janela em que uma lista prende o material: da ida até a volta. Se a volta passou e o retorno
 * não foi fechado, o material ainda não está em casa — a janela estica até hoje.
 */
export function janelaLista(lista, hoje) {
  if (!lista || !D.valida(lista.ida)) return null;
  let fim = D.valida(lista.volta) && lista.volta >= lista.ida ? lista.volta : lista.ida;
  if (hoje && fim < hoje && STATUS_BLOQUEIA.includes(lista.status)) fim = hoje;
  return { ini: lista.ida, fim };
}

export function bloqueiaEstoque(lista, { comRascunhos } = {}) {
  if (!lista) return false;
  if (STATUS_BLOQUEIA.includes(lista.status)) return true;
  return !!comRascunhos && lista.status === 'rascunho';
}

/* Quanto de cada item cada lista ocupa (o que foi separado, ou a quantidade da lista). */
function usoPorLista(linhas) {
  const m = new Map();
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    const q = quantidadeEnviada(l);
    if (!q) continue;
    if (!m.has(l.lista)) m.set(l.lista, new Map());
    const u = m.get(l.lista);
    u.set(l.item, (u.get(l.item) || 0) + q);
  }
  return m;
}

/* Disponível de cada item em cada dia de [ini, fim], descontando manutenção e as outras listas.
 * estado = { catalogo, listas, linhas, movimentos, manutencoes }
 * Devolve Map(item → { total, manut, dias: [{dia, uso, livre}] , minimo })
 */
export function disponibilidade(estado, { ini, fim, hoje, ignorarLista, comRascunhos, itens } = {}) {
  const est = estoqueAtual(estado.catalogo, estado.movimentos);
  const man = emManutencao(estado.manutencoes);
  const uso = usoPorLista(estado.linhas);
  const dias = D.dias(ini, fim);
  const listas = (estado.listas || []).filter(l => l.id !== ignorarLista && bloqueiaEstoque(l, { comRascunhos }))
    .map(l => ({ l, j: janelaLista(l, hoje) })).filter(x => x.j && D.cruza(x.j.ini, x.j.fim, ini, fim));
  const out = new Map();
  const alvo = itens ? new Set(itens) : null;
  for (const c of estado.catalogo || []) {
    if (alvo && !alvo.has(c.id)) continue;
    const total = est.get(c.id);
    const manut = man.get(c.id) || 0;
    const porDia = dias.map(dia => {
      let u = 0;
      const quem = [];
      for (const { l, j } of listas) {
        if (dia < j.ini || dia > j.fim) continue;
        const q = (uso.get(l.id) && uso.get(l.id).get(c.id)) || 0;
        if (q) { u += q; quem.push({ lista: l.id, qtd: q }); }
      }
      return { dia, uso: u, quem, livre: total == null ? null : +(total - manut - u).toFixed(3) };
    });
    const minimo = total == null ? null : porDia.reduce((m, d) => Math.min(m, d.livre), Infinity);
    out.set(c.id, { total, manut, dias: porDia, minimo: minimo === Infinity ? total - manut : minimo });
  }
  return out;
}

/* Para uma lista: em quais itens o estoque não cobre o período dela (contando as outras listas). */
export function faltasDeEstoque(lista, linhasDaLista, estado, { hoje } = {}) {
  const j = janelaLista(lista, hoje);
  if (!j) return [];
  const precisa = new Map();
  for (const l of linhasDaLista || []) {
    if (!linhaAtiva(l)) continue;
    precisa.set(l.item, (precisa.get(l.item) || 0) + num(l.qtd));
  }
  if (!precisa.size) return [];
  const disp = disponibilidade(estado, { ini: j.ini, fim: j.fim, hoje, ignorarLista: lista.id, itens: [...precisa.keys()] });
  const out = [];
  for (const [item, q] of precisa) {
    const d = disp.get(item);
    if (!d || d.minimo == null) continue;
    if (q > d.minimo + EPS) {
      const pior = d.dias.reduce((a, b) => (b.livre < a.livre ? b : a), d.dias[0] || { livre: d.minimo, dia: j.ini, quem: [] });
      out.push({ item, precisa: q, livre: Math.max(0, d.minimo), falta: +(q - Math.max(0, d.minimo)).toFixed(3), dia: pior.dia, outras: pior.quem, manut: d.manut, total: d.total });
    }
  }
  return out;
}

/* ============================================================
 * Manutenção (por item + quantidade)
 * ============================================================ */

export const STATUS_MANUT = ['aberta', 'em_reparo', 'aguardando_peca', 'concluida'];

/* Concluir: parte consertada volta a ficar disponível; parte descartada sai do inventário. */
export function concluirManutencao(m, { consertadas, descartadas, hoje, por, novoId, solucao }) {
  const total = num(m.qtd);
  let c = Math.max(0, num(consertadas)), d = Math.max(0, num(descartadas));
  if (c + d > total) c = Math.max(0, total - d);
  const nova = Object.assign({}, m, {
    consertadas: c, descartadas: d, status: 'concluida', concluida_em: hoje, concluida_por: por || null,
    solucao: solucao != null ? solucao : m.solucao
  });
  const movimentos = d > 0 ? [{ id: novoId(), item: m.item, qtd: -d, tipo: 'descarte', manutencao: m.id, data: hoje, por: por || null, obs: '' }] : [];
  // Sobra (nem consertado nem descartado) volta ao estoque como estava — a tela avisa se c + d < qtd.
  return { manutencao: nova, movimentos, sobra: Math.max(0, total - c - d) };
}

/* ============================================================
 * "Costuma ir": itens frequentes nas listas que não estão nesta
 * ============================================================ */

/* historico: [{ itens: { itemId: qtd } , chao: bool }] */
export function frequencias(historico, { soChao } = {}) {
  const conta = new Map();
  let n = 0;
  for (const h of historico || []) {
    if (soChao && !h.chao) continue;
    n++;
    for (const [id, q] of Object.entries(h.itens || {})) if (num(q) > 0) conta.set(id, (conta.get(id) || 0) + 1);
  }
  const f = new Map();
  for (const [id, c] of conta) f.set(id, n ? c / n : 0);
  return { freq: f, n };
}

export function esquecidos(linhas, freq, { limiar = 0.6, catalogo } = {}) {
  const tem = new Set((linhas || []).map(l => l.item)); // recusado também conta: o técnico já decidiu
  const ativos = catalogo ? new Set(catalogo.filter(c => c.ativo !== false).map(c => c.id)) : null;
  const out = [];
  for (const [id, f] of (freq instanceof Map ? freq : new Map(Object.entries(freq || {})))) {
    if (f < limiar || tem.has(id)) continue;
    if (ativos && !ativos.has(id)) continue;
    out.push({ item: id, freq: f });
  }
  return out.sort((a, b) => b.freq - a.freq);
}

/* Lista fechada no sistema vira histórico para o "costuma ir" aprender com o uso. */
export function historicoDasListas(listas, linhas, catalogo) {
  const cat = indexar(catalogo);
  const porLista = new Map();
  for (const l of linhas || []) {
    if (!linhaAtiva(l)) continue;
    if (!porLista.has(l.lista)) porLista.set(l.lista, {});
    porLista.get(l.lista)[l.item] = num(l.qtd);
  }
  return (listas || []).filter(l => ['separada', 'em_evento', 'retornada'].includes(l.status) && porLista.has(l.id))
    .map(l => ({
      itens: porLista.get(l.id),
      chao: (l.telas || []).some(t => (t.montagem || 'chao') === 'chao' && cat.get(t.painel))
    }));
}

/* ============================================================
 * Supervisão
 * ============================================================ */

/* Alertas estruturados para o painel do supervisor. A tela escreve as frases. */
export function alertas(estado, { hoje, diasAntes = 2, diasManut = 7 }) {
  const out = [];
  const linhasPorLista = agrupar(estado.linhas, 'lista');
  for (const l of estado.listas || []) {
    if (l.status === 'cancelada' || l.status === 'retornada') continue;
    const ls = linhasPorLista.get(l.id) || [];
    const prog = progressoSeparacao(ls);
    if (D.valida(l.ida) && ['rascunho', 'pronta', 'separando'].includes(l.status) && D.dif(hoje, l.ida) <= diasAntes) {
      out.push({ tipo: 'carga_proxima', nivel: D.dif(hoje, l.ida) <= 0 ? 'alto' : 'medio', lista: l.id, dias: D.dif(hoje, l.ida), pct: prog.pct, status: l.status });
    }
    if (l.status === 'separada' && !(l.conf && l.conf.por)) out.push({ tipo: 'sem_conferencia', nivel: 'medio', lista: l.id });
    if (['separada', 'em_evento'].includes(l.status) && D.valida(l.volta) && l.volta < hoje) {
      out.push({ tipo: 'retorno_atrasado', nivel: D.dif(l.volta, hoje) > 2 ? 'alto' : 'medio', lista: l.id, dias: D.dif(l.volta, hoje) });
    }
    if (l.sep && l.sep.justificativa && ['separada', 'em_evento'].includes(l.status)) {
      out.push({ tipo: 'saiu_incompleta', nivel: 'medio', lista: l.id, pendencias: pendenciasSeparacao(ls).length });
    }
  }
  for (const m of estado.manutencoes || []) {
    if (!STATUS_MANUT_ABERTA.includes(m.status) || !D.valida(m.aberta_em)) continue;
    const dias = D.dif(m.aberta_em, hoje);
    if (dias >= diasManut) out.push({ tipo: 'manutencao_parada', nivel: dias >= diasManut * 2 ? 'alto' : 'medio', manutencao: m.id, item: m.item, dias });
  }
  const desde = D.mais(hoje, -30);
  const perdas = (estado.movimentos || []).filter(mv => mv.tipo === 'perda' && D.valida(mv.data) && mv.data >= desde);
  const recuperado = new Map();
  for (const mv of estado.movimentos || []) if (mv.tipo === 'recuperado' && mv.ref) recuperado.set(mv.ref, (recuperado.get(mv.ref) || 0) + num(mv.qtd));
  for (const p of perdas) {
    const resta = Math.abs(num(p.qtd)) - (recuperado.get(p.id) || 0);
    if (resta > 0) out.push({ tipo: 'perda', nivel: 'alto', movimento: p.id, item: p.item, qtd: resta, lista: p.lista, data: p.data });
  }
  // Fiscalização da manutenção semanal: chegou quinta e ninguém registrou nada na semana
  if (estado.manutlog) {
    const ds = D.diaSemana(hoje);
    if (ds >= 4 || ds === 0) {
      const ini = D.inicioSemana(hoje);
      if (!estado.manutlog.some(e => e.data >= ini && e.data <= hoje)) out.push({ tipo: 'manutencao_semana_vazia', nivel: 'medio', desde: ini });
    }
  }
  // Por pessoa: quem é cobrado e está há 2 dias úteis ou mais sem registrar nada (manutenção ou bancada)
  if (estado.cobrados) {
    for (const s of semRegistroPorPessoa({ manutlog: estado.manutlog, producao: estado.producao }, estado.cobrados, hoje))
      out.push({ tipo: 'producao_sem_registro', nivel: 'baixo', nome: s.nome, ultimo: s.ultimo, dias: s.dias });
  }
  const peso = { alto: 0, medio: 1, baixo: 2 };
  return out.sort((a, b) => peso[a.nivel] - peso[b.nivel]);
}

/* Manutenção semanal de módulos: o que foi feito no período, por ação, painel, pessoa e defeito. */
export function resumoManutencao(registros, { de, ate } = {}) {
  const r = { registros: 0, minutos: 0, modulos: 0, cases: 0, gabinetes: 0, diasComRegistro: 0,
    porAcao: new Map(), porPainel: new Map(), porPessoa: new Map(), porDefeito: new Map() };
  const dias = new Set();
  const soma = (m, k, campos) => {
    if (!m.has(k)) m.set(k, { registros: 0, modulos: 0, cases: 0, gabinetes: 0, minutos: 0 });
    const x = m.get(k);
    for (const [c, v] of Object.entries(campos)) x[c] += v;
  };
  for (const e of registros || []) {
    if (de && e.data < de) continue;
    if (ate && e.data > ate) continue;
    const q = num(e.qtd), mi = num(e.minutos);
    const un = ['modulos', 'cases', 'gabinetes'].includes(e.unidade) ? e.unidade : 'modulos';
    const c = { registros: 1, minutos: mi, [un]: q };
    r.registros++; r.minutos += mi; r[un] += q; dias.add(e.data);
    soma(r.porAcao, e.acao || 'outro', c);
    soma(r.porPainel, e.painel || '—', c);
    soma(r.porPessoa, e.tecnico || '—', c);
    if (un === 'modulos' && e.defeito) soma(r.porDefeito, e.defeito, c);
  }
  r.diasComRegistro = dias.size;
  return r;
}

/* Relatório de manutenção de um período (semana, mês, o que for): o resumo dos registros, a evolução
 * (por dia, semana ou mês), a comparação com o período anterior, a fila de conserto (avarias que voltaram
 * dos eventos) e as semanas em que ninguém registrou nada — para fiscalizar.
 * `tecnico`: o relatório de uma pessoa (os registros dela, a parte dela no total da equipe e os consertos
 * que ela concluiu). */
export function relatorioManutencao({ manutlog, manutencoes }, { de, ate, hoje, tecnico }) {
  const doPeriodo = (a, b) => (manutlog || []).filter(e => e.data >= a && e.data <= b);
  const daPessoa = es => (tecnico ? es.filter(e => (e.tecnico || '—') === tecnico) : es);
  const equipe = doPeriodo(de, ate);
  const regs = daPessoa(equipe).sort((a, b) => (a.data + (a.criado_em || '')).localeCompare(b.data + (b.criado_em || '')));
  const res = resumoManutencao(regs);
  const trocados = (res.porAcao.get('troca_modulo') || { modulos: 0 }).modulos;
  const fim = hoje && hoje < ate ? hoje : ate;            // o período pode terminar no futuro
  const totais = es => {
    const r = resumoManutencao(es);
    const t = (r.porAcao.get('troca_modulo') || { modulos: 0 }).modulos;
    return { trocados: t, reparados: r.modulos - t, modulos: r.modulos, cases: r.cases, horas: r.minutos / 60, registros: r.registros };
  };
  // período anterior do mesmo tamanho (para comparar)
  const dur = D.dif(de, ate) + 1;
  const anterior = Object.assign({ de: D.mais(de, -dur), ate: D.mais(de, -1) }, totais(daPessoa(doPeriodo(D.mais(de, -dur), D.mais(de, -1)))));
  // evolução: por dia (até 2 semanas), por semana (até ~6 meses) ou por mês
  const escala = dur <= 14 ? 'dia' : dur <= 186 ? 'semana' : 'mes';
  const evolucao = [];
  const proximo = s => (escala === 'dia' ? D.mais(s, 1) : escala === 'semana' ? D.mais(s, 7)
    : (() => { const [y, m] = s.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); })());
  const inicio = escala === 'dia' ? de : escala === 'semana' ? D.inicioSemana(de) : de.slice(0, 8) + '01';
  for (let s = inicio; s <= ate && evolucao.length < 400; s = proximo(s)) {
    const a = s < de ? de : s, b0 = D.mais(proximo(s), -1), b = b0 > ate ? ate : b0;
    evolucao.push(Object.assign({ de: a, ate: b, futuro: hoje ? a > hoje : false }, totais(regs.filter(e => e.data >= a && e.data <= b))));
  }
  // semanas (seg–dom) do período sem nenhum registro. Pedaço de semana com menos de 4 dias no período
  // (um domingo solto no começo do mês, a semana corrente antes de quinta) não conta.
  const semanasSemRegistro = [];
  let semanasContadas = 0;
  for (let s = D.inicioSemana(de); s <= fim; s = D.mais(s, 7)) {
    const a = s < de ? de : s, b = D.mais(s, 6) > fim ? fim : D.mais(s, 6);
    if (D.dif(a, b) + 1 < 4) continue;
    semanasContadas++;
    if (!regs.some(e => e.data >= a && e.data <= b)) semanasSemRegistro.push({ de: a, ate: b });
  }
  const dia = x => String(x || '').slice(0, 10);
  const fila = manutencoes || [];
  const entraram = tecnico ? [] : fila.filter(m => dia(m.aberta_em) >= de && dia(m.aberta_em) <= ate);
  const concluidas = fila.filter(m => m.status === 'concluida' && dia(m.concluida_em) >= de && dia(m.concluida_em) <= ate && (!tecnico || m.concluida_por === tecnico));
  // paradas no fim do período: abertas até lá e não concluídas até lá (é da equipe, não de uma pessoa)
  const paradas = tecnico ? [] : fila.filter(m => dia(m.aberta_em) && dia(m.aberta_em) <= fim && !(m.status === 'concluida' && dia(m.concluida_em) <= fim))
    .map(m => Object.assign({}, m, { dias_parado: D.dif(dia(m.aberta_em), fim) }))
    .sort((a, b) => b.dias_parado - a.dias_parado);
  const tot = totais(regs), totEquipe = totais(equipe);
  const parte = (x, y) => (y ? x / y : 0);
  return {
    de, ate, tecnico: tecnico || null, registros: regs, resumo: res, trocados, reparados: res.modulos - trocados,
    horas: res.minutos / 60, tecnicos: res.porPessoa.size, semanasSemRegistro, semanasContadas, escala, evolucao, anterior,
    participacao: tecnico ? { modulos: parte(tot.modulos, totEquipe.modulos), cases: parte(tot.cases, totEquipe.cases), registros: parte(tot.registros, totEquipe.registros), equipe: totEquipe } : null,
    fila: {
      entraram, concluidas, paradas,
      pecasEntraram: entraram.reduce((s, m) => s + num(m.qtd), 0),
      consertadas: concluidas.reduce((s, m) => s + num(m.consertadas), 0),
      descartadas: concluidas.reduce((s, m) => s + num(m.descartadas), 0),
      // concluída depois do fim do período: naquele dia ainda estava toda parada
      pecasParadas: paradas.reduce((s, m) => s + num(m.qtd) - (m.status === 'concluida' ? 0 : num(m.consertadas) + num(m.descartadas)), 0)
    }
  };
}

/* O período que a tela de Manutenção mostra: o dia, a semana (seg–dom) ou o mês de uma data de referência */
export function periodoVista(escala, ref) {
  if (escala === 'dia') return { de: ref, ate: ref };
  if (escala === 'mes') {
    const [a, m] = ref.split('-').map(Number), de = ref.slice(0, 8) + '01';
    return { de, ate: D.mais(new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10), -1) };
  }
  const de = D.inicioSemana(ref);
  return { de, ate: D.mais(de, 6) };
}
/* andar k dias, semanas ou meses a partir da referência */
export function deslocarVista(escala, ref, k) {
  if (escala === 'dia') return D.mais(ref, k);
  if (escala === 'semana') return D.mais(ref, 7 * k);
  const [a, m] = ref.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 + k, 1)).toISOString().slice(0, 10);
}
/* Produção da equipe dia a dia: em cada dia do período, quanto cada técnico fez. Peças da manutenção = módulos +
 * cases + gabinetes; da bancada (se vier) = a quantidade de cada registro. pessoas vem de quem mais produziu. */
export function producaoEquipe(manutlog, { de, ate }, bancada) {
  const regs = (manutlog || []).filter(e => e.data >= de && e.data <= ate);
  const banc = (bancada || []).filter(e => e.data >= de && e.data <= ate);
  const tot = new Map(), dias = [];
  const pecas = r => r.modulos + r.cases + r.gabinetes;
  let totManut = 0, totBanc = 0;
  for (let d = de; d <= ate && dias.length < 400; d = D.mais(d, 1)) {
    const r = resumoManutencao(regs.filter(e => e.data === d)), b = resumoProducao(banc.filter(e => e.data === d)), porPessoa = new Map();
    const soma = (p, v) => { porPessoa.set(p, (porPessoa.get(p) || 0) + v); tot.set(p, (tot.get(p) || 0) + v); };
    for (const [p, v] of r.porPessoa) soma(p, pecas(v));
    for (const [p, v] of b.porPessoa) soma(p, v.pecas);
    totManut += pecas(r); totBanc += b.pecas;
    dias.push({ data: d, porPessoa, registros: r.registros + b.registros, total: pecas(r) + b.pecas });
  }
  const pessoas = [...tot.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  return { pessoas, dias, total: totManut + totBanc, manutencao: totManut, bancada: totBanc };
}
/* Só a bancada, dia a dia (peças = a quantidade de cada registro; tarefas = registros) */
export function producaoBancada(producao, { de, ate }) {
  const banc = (producao || []).filter(e => e.data >= de && e.data <= ate);
  const tot = new Map(), dias = [];
  for (let d = de; d <= ate && dias.length < 400; d = D.mais(d, 1)) {
    const b = resumoProducao(banc.filter(e => e.data === d)), porPessoa = new Map();
    for (const [p, v] of b.porPessoa) { porPessoa.set(p, v.pecas); tot.set(p, (tot.get(p) || 0) + v.pecas + v.registros * 1e-6); }
    dias.push({ data: d, porPessoa, registros: b.registros, total: b.pecas });
  }
  const pessoas = [...tot.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  return { pessoas, dias, total: dias.reduce((a, x) => a + x.total, 0) };
}

/* ---------- Produção por pessoa: o quadro pessoas × dias e a ficha do técnico ----------
 * Nunca soma coisas diferentes: módulos (trocados / reparados), cases, bancada (peças e tarefas) e horas ficam cada
 * um na sua coluna — trocar 1 módulo, revisar 1 case e crimpar 1 cabo não pesam igual.
 * Cobrado = quem devia registrar (tem "editar" em Manutenção ou Bancada). Dia útil que já passou sem nenhum registro
 * dele (manutenção ou bancada) é falta — só a partir do `desde` dele, para não cobrar antes de a pessoa existir. */
const ehUtil = d => { const s = D.diaSemana(d); return s >= 1 && s <= 5; };
const vazioProducao = () => ({ trocados: 0, reparados: 0, modulos: 0, cases: 0, gabinetes: 0, bancada: 0, tarefas: 0, minutos: 0, registros: 0, dias: 0, faltas: 0, uteis: 0 });
function somarManut(t, e) {
  const q = num(e.qtd);
  t.registros++; t.minutos += num(e.minutos);
  if (e.unidade === 'cases') t.cases += q;
  else if (e.unidade === 'gabinetes') t.gabinetes += q;
  else { t.modulos += q; if (e.acao === 'troca_modulo') t.trocados += q; else t.reparados += q; }
}
function somarBancada(t, e) { t.registros++; t.tarefas++; t.bancada += num(e.qtd); t.minutos += num(e.minutos); }
const CAMPOS_SOMA = ['trocados', 'reparados', 'modulos', 'cases', 'gabinetes', 'bancada', 'tarefas', 'minutos', 'registros', 'faltas', 'uteis'];

/* Quem é cobrado e desde quando: Map nome → data (ou null).
 * doc = a lista da equipe que o administrador mantém ({ pessoas: [{ nome, desde }] }); o `desde` vale o primeiro
 * registro da pessoa, se for antes. Sem a lista (modo local, ou o administrador ainda não abriu o app): quem
 * registrou manutenção ou bancada nos 30 dias até o fim do período (ou até hoje), cobrado desde o primeiro registro. */
export function cobradosProducao(doc, { manutlog, producao }, { ate, hoje } = {}) {
  const primeiro = new Map();
  const todos = (manutlog || []).concat(producao || []).filter(e => e.tecnico && D.valida(e.data));
  for (const e of todos) if (!primeiro.has(e.tecnico) || e.data < primeiro.get(e.tecnico)) primeiro.set(e.tecnico, e.data);
  const out = new Map();
  if (doc && Array.isArray(doc.pessoas)) {
    for (const p of doc.pessoas) {
      if (!p || !p.nome) continue;
      const ds = [p.desde, primeiro.get(p.nome)].filter(d => D.valida(d)).sort();
      out.set(p.nome, ds[0] || null);
    }
    return out;
  }
  const fim = ate && hoje ? (ate < hoje ? ate : hoje) : (ate || hoje);
  if (!fim) return out;
  const ini = D.mais(fim, -30);
  for (const e of todos) if (e.data >= ini && e.data <= fim) out.set(e.tecnico, primeiro.get(e.tecnico));
  return out;
}

/* O quadro: uma linha por pessoa (quem registrou no período + os cobrados), uma coluna por dia (ou por semana, no
 * mês). Cada célula e o total da pessoa: trocados, reparados, cases, gabinetes, bancada (peças), tarefas, minutos,
 * registros, dias com registro, faltas e dias úteis cobráveis. */
export function producaoPorPessoa({ manutlog, producao }, { de, ate, hoje, cobrados, porSemana = false } = {}) {
  const cob = cobrados || new Map();
  const regs = (manutlog || []).filter(e => e.data >= de && e.data <= ate);
  const banc = (producao || []).filter(e => e.data >= de && e.data <= ate);
  const colunas = [];
  if (porSemana) for (let s = D.inicioSemana(de); s <= ate && colunas.length < 60; s = D.mais(s, 7)) colunas.push({ de: s < de ? de : s, ate: D.mais(s, 6) > ate ? ate : D.mais(s, 6) });
  else for (let d = de; d <= ate && colunas.length < 400; d = D.mais(d, 1)) colunas.push({ de: d, ate: d });
  const nomes = new Set(regs.concat(banc).map(e => e.tecnico || '—'));
  for (const p of cob.keys()) nomes.add(p);
  const pessoas = [...nomes].map(nome => {
    const meus = regs.filter(e => (e.tecnico || '—') === nome), minhaB = banc.filter(e => (e.tecnico || '—') === nome);
    const cobrado = cob.has(nome), desde = cob.get(nome) || null;
    const comRegistro = new Set(meus.concat(minhaB).map(e => e.data));
    const cobravel = d => cobrado && ehUtil(d) && !!hoje && d < hoje && (!desde || d >= desde);
    const resumo = (a, b) => {
      const t = vazioProducao();
      for (const e of meus) if (e.data >= a && e.data <= b) somarManut(t, e);
      for (const e of minhaB) if (e.data >= a && e.data <= b) somarBancada(t, e);
      for (let d = a; d <= b; d = D.mais(d, 1)) {
        if (comRegistro.has(d)) t.dias++;
        if (cobravel(d)) { t.uteis++; if (!comRegistro.has(d)) t.faltas++; }
      }
      return t;
    };
    return { nome, cobrado, desde, total: resumo(de, ate), colunas: colunas.map(c => resumo(c.de, c.ate)) };
  }).sort((a, b) => (a.nome === '—') - (b.nome === '—') || a.nome.localeCompare(b.nome, 'pt-BR'));
  const somar = ts => { const t = vazioProducao(); for (const x of ts) for (const c of CAMPOS_SOMA) t[c] += x[c]; return t; };
  const diasCom = (a, b) => new Set(regs.concat(banc).filter(e => e.data >= a && e.data <= b).map(e => e.data)).size;
  const total = Object.assign(somar(pessoas.map(p => p.total)), { dias: diasCom(de, ate) });
  const totalColunas = colunas.map((c, i) => Object.assign(somar(pessoas.map(p => p.colunas[i])), { dias: diasCom(c.de, c.ate) }));
  return { de, ate, porSemana: !!porSemana, colunas, pessoas, total, totalColunas };
}

/* Os cobrados que estão há 2 dias úteis ou mais sem registrar nada (manutenção ou bancada), até ontem.
 * [{ nome, ultimo (data do último registro ou null), dias }] — para o aviso no Início. */
export function semRegistroPorPessoa({ manutlog, producao }, cobrados, hoje, { minimo = 2 } = {}) {
  const ultimo = new Map();
  for (const e of (manutlog || []).concat(producao || [])) {
    if (!e.tecnico || !D.valida(e.data) || e.data > hoje) continue;
    if (!ultimo.has(e.tecnico) || e.data > ultimo.get(e.tecnico)) ultimo.set(e.tecnico, e.data);
  }
  const out = [];
  for (const [nome, desde] of cobrados || []) {
    const u = ultimo.get(nome) || null;
    if (u === hoje) continue;
    let d = u ? D.mais(u, 1) : desde;
    if (!d) continue;
    if (desde && d < desde) d = desde;
    let dias = 0;
    for (; d < hoje && dias < 400; d = D.mais(d, 1)) if (ehUtil(d)) dias++;
    if (dias >= minimo) out.push({ nome, ultimo: u, dias });
  }
  return out.sort((a, b) => b.dias - a.dias || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/* Quem já registrou manutenção (para o administrador escolher o relatório de cada um), do mais ativo ao menos */
export function tecnicosDaManutencao(manutlog) {
  const n = new Map();
  for (const e of manutlog || []) if (e.tecnico) n.set(e.tecnico, (n.get(e.tecnico) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

/* Períodos prontos para o relatório (a semana vai de segunda a domingo) */
export function periodoRelatorio(tipo, hoje) {
  const ini = D.inicioSemana(hoje);
  const mes = (iso, k) => { const [a, m] = iso.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + k, 1)); return d.toISOString().slice(0, 10); };
  const m0 = hoje.slice(0, 8) + '01';
  if (tipo === 'hoje') return { de: hoje, ate: hoje };
  if (tipo === 'ontem') return { de: D.mais(hoje, -1), ate: D.mais(hoje, -1) };
  if (tipo === 'semana') return { de: ini, ate: D.mais(ini, 6) };
  if (tipo === 'semana_passada') return { de: D.mais(ini, -7), ate: D.mais(ini, -1) };
  if (tipo === 'mes') return { de: m0, ate: D.mais(mes(m0, 1), -1) };
  if (tipo === 'mes_passado') return { de: mes(m0, -1), ate: D.mais(m0, -1) };
  if (tipo === 'tres_meses') return { de: mes(m0, -2), ate: D.mais(mes(m0, 1), -1) };
  return null;
}

/* Produção da bancada num período: por pessoa e por tipo. */
export function resumoProducao(entradas, { de, ate } = {}) {
  const porPessoa = new Map(), porTipo = new Map();
  let registros = 0, pecas = 0, minutos = 0;
  for (const e of entradas || []) {
    if (de && e.data < de) continue;
    if (ate && e.data > ate) continue;
    registros++;
    const q = num(e.qtd), mi = num(e.minutos);
    pecas += q; minutos += mi;
    const p = e.tecnico || '—';
    if (!porPessoa.has(p)) porPessoa.set(p, { registros: 0, pecas: 0, minutos: 0 });
    const pp = porPessoa.get(p); pp.registros++; pp.pecas += q; pp.minutos += mi;
    const t = e.tipo || 'outro';
    if (!porTipo.has(t)) porTipo.set(t, { registros: 0, pecas: 0 });
    const tt = porTipo.get(t); tt.registros++; tt.pecas += q;
  }
  return { registros, pecas, minutos, porPessoa, porTipo };
}

/* ============================================================
 * Utilidades
 * ============================================================ */

export function indexar(lista) {
  if (lista instanceof Map) return lista;
  const m = new Map();
  for (const x of lista || []) m.set(x.id, x);
  return m;
}

export function agrupar(lista, campo) {
  const m = new Map();
  for (const x of lista || []) {
    const k = x[campo];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

/* Duplicar uma lista: copia telas e linhas, zera separação/retorno e mantém travas e recusas
 * (o técnico já tinha decidido aquilo para um evento igual).
 */
export function duplicarLista(lista, linhas, { novoId, hoje, por }) {
  const id = novoId();
  const mapaTela = new Map();
  const telas = (lista.telas || []).map(t => { const nt = Object.assign({}, t, { id: novoId() }); mapaTela.set(t.id, nt.id); return nt; });
  const nova = Object.assign({}, lista, {
    id, status: 'rascunho', telas, criada_em: hoje, criada_por: por || null,
    ida: null, volta: null, os: '', evento: (lista.evento || '') + ' (cópia)',
    sep: null, conf: null, ret: null, origem: lista.id,
    grupo: null // a cópia é uma lista solta, não mais uma sala do evento de origem
  });
  const novas = (linhas || []).map(l => Object.assign({}, l, {
    id: novoId(), lista: id,
    origens: (l.origens || []).map(o => Object.assign({}, o, { tela: o.tela ? mapaTela.get(o.tela) || null : null })),
    sep_qtd: null, sep_marca: null, sep_por: null, sep_em: null,
    ret_ok: null, ret_avaria: null, ret_por: null, ret_em: null,
    patrimonios: [] // as peças do evento novo ainda não foram escolhidas
  }));
  return { lista: nova, linhas: novas };
}

/* ---------------- evento com várias salas (sublistas) ----------------
 * Cada sala/hotel do evento é uma lista própria (separa, confere, carrega e volta à parte) e todas
 * têm o mesmo `grupo`. O evento é só o conjunto: não tem itens próprios.
 */
export function salasDoEvento(listas, grupo) {
  if (!grupo) return [];
  return (listas || []).filter(l => l.grupo === grupo)
    .sort((a, b) => (a.ordem_sala ?? 999) - (b.ordem_sala ?? 999) || String(a.criada_em || '').localeCompare(String(b.criada_em || '')) || String(a.sala || '').localeCompare(String(b.sala || '')));
}

/* Levar uma lista pronta (os totens, o foyer…) para dentro de um evento: ela vira a última sala dele.
 * dadosDoEvento: a OS, o nome, o cliente, o local e as datas passam a ser os do evento (a sala reserva o
 * material nas datas do evento). Devolve só os campos que mudam na lista. */
export const CAMPOS_DO_EVENTO = ['os', 'evento', 'cliente', 'agencia', 'local', 'ida', 'volta', 'responsavel_projeto'];
export function listaNoEvento(lista, salas, { sala, dadosDoEvento = true } = {}) {
  const outras = (salas || []).filter(l => l.id !== lista.id);
  if (!outras.length) throw new Error('Evento sem salas.');
  const l0 = outras[0];
  const m = { grupo: l0.grupo, sala: String(sala || lista.sala || 'Sala sem nome').trim(), ordem_sala: Math.max(-1, ...outras.map(l => l.ordem_sala ?? -1)) + 1 };
  if (dadosDoEvento) for (const k of CAMPOS_DO_EVENTO) m[k] = k === 'ida' || k === 'volta' ? l0[k] || null : l0[k] || (k === 'responsavel_projeto' ? lista[k] || '' : '');
  return m;
}

/* Excluir o evento inteiro (todas as salas de uma vez, as canceladas também): o que some e se quem pede pode.
 * Pode quem pode excluir cada sala — admin, ou quem criou a sala e mexe em listas; uma sala criada por outra
 * pessoa trava o evento inteiro (aí só um admin apaga). andamento: as salas que já têm separação, estão no evento
 * ou voltaram — vão no aviso da confirmação, porque esse histórico some junto. */
export function exclusaoDoEvento(listas, linhas, grupo, { admin, quem, podeListas } = {}) {
  const salas = salasDoEvento(listas, grupo);
  const ids = new Set(salas.map(l => l.id));
  const lin = (linhas || []).filter(x => ids.has(x.lista));
  const podeSala = l => !!admin || (!!podeListas && !!quem && l.criada_por === quem);
  const travadas = salas.filter(l => !podeSala(l));
  const andamento = salas.filter(l => ['separando', 'separada', 'em_evento', 'retornada'].includes(l.status) || lin.some(x => x.lista === l.id && temSeparacao(x)));
  return { salas, linhas: lin.map(x => x.id), itens: lin.filter(linhaAtiva).length, pode: salas.length > 0 && !travadas.length, travadas, andamento };
}

/* Nome dos arquivos exportados, no padrão da equipe: "<tipo> Painel de LED - <OS> - <evento> - <local>"
 * (tipo = Projeto | Lista | Retorno); o que faltar sai do nome. É o nome do evento, nunca o da sala (o PDF do
 * evento já traz todas as salas dentro). Sem os caracteres que o Windows não aceita em nome de arquivo. */
export function nomeArquivo(tipo, lista) {
  const l = lista || {};
  return [tipo + ' Painel de LED', l.os, l.evento, l.local]
    .map(s => String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean).join(' - ').slice(0, 180).trim();
}

/* Quanto o evento inteiro leva de cada item, e quanto vai para cada sala (canceladas não contam) */
export function totaisEvento(salas, linhas) {
  const ids = new Set(salas.filter(l => l.status !== 'cancelada').map(l => l.id));
  const porItem = new Map();
  for (const l of linhas || []) {
    if (!ids.has(l.lista) || !linhaAtiva(l)) continue;
    if (!porItem.has(l.item)) porItem.set(l.item, { item: l.item, cat: l.cat, total: 0, porSala: new Map() });
    const t = porItem.get(l.item);
    t.total += +l.qtd || 0;
    t.porSala.set(l.lista, (t.porSala.get(l.lista) || 0) + (+l.qtd || 0));
  }
  return porItem;
}

/* Status do evento a partir das salas: o mais atrasado manda ("ainda separando" se uma sala não terminou) */
const ORDEM_STATUS = ['rascunho', 'pronta', 'separando', 'separada', 'em_evento', 'retornada'];
export function statusEvento(salas) {
  const vivas = salas.filter(l => l.status !== 'cancelada');
  if (!vivas.length) return 'cancelada';
  return vivas.map(l => l.status).sort((a, b) => ORDEM_STATUS.indexOf(a) - ORDEM_STATUS.indexOf(b))[0];
}

/* Passa telas de uma sala para outra (as linhas de cada uma são recalculadas depois pelas regras) */
export function moverTelas(origem, destino, idsTelas) {
  const ids = new Set(idsTelas);
  const vao = (origem.telas || []).filter(t => ids.has(t.id));
  return {
    origem: Object.assign({}, origem, { telas: (origem.telas || []).filter(t => !ids.has(t.id)) }),
    destino: Object.assign({}, destino, { telas: (destino.telas || []).concat(vao) })
  };
}
