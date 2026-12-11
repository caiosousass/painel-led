// Testes do cabeamento.js — contas do cabeamento (as mesmas do pixel map do Calculator) e o projeto técnico
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Cab from '../js/cabeamento.js';
import * as M from '../js/motor.js';
import { catalogoInicial, regrasIniciais } from '../js/seed.js';

const V10 = catalogoInicial().find(c => c.id === 'led-v10').painel;
const tela = (colunas, linhas, cfg, painel = V10) => ({ colunas, linhas, painel, cfg });

test('padrões do Calculator: canto, sentido, sem serpentina, limite de gabinetes por porta', () => {
  // começa em cima à direita, vertical: a 1ª porta desce a última coluna e sobe a penúltima
  const a = Cab.planoTela(tela(6, 4, { inicio: 'sup-dir', sentido: 'vertical' }));
  assert.deepEqual(a.dados.portas[0].caminho.slice(0, 5), [[5, 0], [5, 1], [5, 2], [5, 3], [4, 3]]);
  // sem serpentina: toda coluna anda no mesmo sentido
  const b = Cab.planoTela(tela(6, 4, { inicio: 'inf-esq', sentido: 'vertical', serpentina: false }));
  assert.deepEqual(b.dados.portas[0].caminho.slice(3, 6), [[0, 0], [1, 3], [1, 2]]);
  // limite de gabinetes por porta (o "Máx. gabinetes / porta" do Calculator): 10 → 2 colunas de 4
  const c = Cab.planoTela(tela(12, 4, { sentido: 'vertical', max_gab_porta: 10 }));
  assert.deepEqual(c.dados.portas.map(p => p.gabinetes), [8, 8, 8, 8, 8, 8]);
});

test('linha que não cabe na porta: a tela vira faixas iguais (fileira de 40 com limite 23 → 2 de 20)', () => {
  const pl = Cab.planoTela(tela(40, 3, { sentido: 'horizontal', max_gab_porta: 23 }));
  assert.equal(pl.dados.faixas, 2);
  assert.deepEqual(pl.dados.portas.map(p => p.gabinetes), [20, 20, 20, 20, 20, 20]);
  // começa embaixo à esquerda: a 1ª faixa é a da esquerda, a 1ª porta é a fileira de baixo
  assert.deepEqual(pl.dados.portas[0].caminho[0], [0, 2]);
  assert.deepEqual(pl.dados.portas[0].caminho[19], [19, 2]);
  // no automático, faixa só se não tiver outro jeito: aqui a vertical cabe (3 por coluna)
  assert.equal(Cab.planoTela(tela(40, 3, { max_gab_porta: 23 })).dados.sentido, 'vertical');
});

test('"Livre" do Calculator (enche a porta) = uma corrente só, cortada a cada N gabinetes', () => {
  const pl = Cab.planoTela(tela(9, 5, { portas: 'cheia', sentido: 'vertical' }));
  assert.deepEqual(pl.dados.portas.map(p => p.gabinetes), [23, 22]);   // 650.000 ÷ 28.224 = 23
  assert.deepEqual(pl.dados.portas[1].caminho[0], [4, 1]);              // continua no meio da 5ª coluna (que sobe)
});

test('projeto técnico: desenho da Syngenta (AC com rack, Sinal com processadora) na prancha do Calculator', () => {
  const telas = [
    { id: 'le', nome: 'Lateral esq.', painel: 'led-v10', modo: 'medida', largura_m: 4.5, altura_m: 2.5 },
    { id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 18, altura_m: 3.5 },
    { id: 'ld', nome: 'Lateral dir.', painel: 'led-v10', modo: 'medida', largura_m: 4.5, altura_m: 2.5 }];
  const ps = M.planoSala(telas, catalogoInicial(), { processadora: 'VX1000' });
  const meta = { projeto: 'Syngenta - Red Coop', local: 'Royal Palm Plaza', sala: 'Plenária', responsavel: 'Caio de Sousa Santos', emissao: '2026-05-11', cliente: 'Syngenta', os: '32465' };
  const fs = Cab.folhasTecnicas(ps, meta, {});
  assert.deepEqual(fs.map(f => f.tipo), ['ac', 'sinal']);
  const textos = f => f.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(textos(fs[0]).includes('Cabeamento de AC · Plenária'));
  assert.ok(textos(fs[0]).includes('2 Painéis de Led (Lateral esq. e dir.) – 4,5 x 2,5 m + Painel de Led (Central) – 18 x 3,5 m'));
  // 8 réguas → 1 rack de 9 cheio (até as saídas — pedido do Caio, 07/12/2026; o PDF original tinha 2 racks de 4)
  assert.deepEqual(textos(fs[0]).filter(t => /^Rack [0-9]+ · /.test(t)), ['Rack 1 · 9 saídas · 8 réguas']);
  assert.ok(textos(fs[0]).includes('Plenária'));                                  // Ambiente/Sala no carimbo
  assert.ok(textos(fs[1]).includes('VX1000'));                                           // a processadora
  assert.ok(textos(fs[1]).includes('Cabeamento de Sinal · Plenária'));
  assert.ok(textos(fs[1]).includes('11/05/26'));                                         // data de emissão, como no Calculator
  assert.ok(textos(fs[1]).includes('2/2'));                                              // folha
  assert.ok(Math.round(1000 / fs[0].escala) > 0);                                        // em escala (1:N no carimbo)
  assert.match(Cab.svg(fs[1]), /^<svg [^>]*viewBox="0 0 420 297"/);                     // A3, o padrão do Calculator
  assert.equal(Cab.folhasTecnicas(ps, meta, { formato: '169' })[0].formato.w, 528);      // ou 16:9
  // sala pequena (Foyer 4 × 3 m, 1 régua): uma folha só, "AC e Sinal"; dá para pedir separadas
  const foyer = M.planoSala([{ id: 'f', nome: 'Foyer', painel: 'led-v10', modo: 'medida', largura_m: 4, altura_m: 3 }], catalogoInicial(), {});
  assert.deepEqual(Cab.folhasTecnicas(foyer, { sala: 'Foyer' }).map(f => f.tipo), ['ambos']);
  assert.deepEqual(Cab.folhasTecnicas(foyer, { sala: 'Foyer' }, { folhas: 'separadas', inicio: 3 }).map(f => f.tipo), ['ac', 'sinal']);
});

test('larguraTexto mede como a Helvetica do jsPDF', () => {
  assert.ok(Math.abs(Cab.larguraTexto('Projeto: ', 10, false) - 13.14) < 0.05);
  assert.ok(Cab.larguraTexto('ABC', 10, true) > Cab.larguraTexto('ABC', 10, false));
});

test('portas desenhadas à mão (editor): viram as portas e os circuitos; tela que mudou de tamanho volta ao automático', () => {
  const cam = (c0, n) => Array.from({ length: n }, (_, k) => [c0 + Math.floor(k / 5), k % 5]);
  const pl = Cab.planoTela(tela(9, 5, { portas_manual: [cam(0, 15), cam(3, 30)], kw_circuito: 3.5 }));
  assert.equal(pl.dados.modo, 'manual');
  assert.deepEqual(pl.dados.portas.map(p => p.gabinetes), [15, 30]);
  assert.equal(pl.dados.sem_porta, 0);
  assert.equal(pl.dados.portas_excedem, 1);                       // 30 × 28.224 px passa de 650 mil
  assert.deepEqual(pl.energia.circuitos.map(c => c.gabinetes), [15, 15, 15]);   // 30 gab de V10 (4 kW) passam de 3,5 kW = 2 circuitos
  // limite por cabo padrão (3 kW, pedido do Caio em 08/12/2026 — antes 4,4): a porta grande (4 kW) vai em 2 cabos
  assert.equal(Cab.PROJETO_PADRAO.kw_circuito, 3);
  assert.equal(Cab.PROJETO_PADRAO.kw_regua, 7.04);
  const padrao = Cab.planoTela(tela(9, 5, { portas_manual: [cam(0, 15), cam(3, 30)] }));
  assert.deepEqual(padrao.energia.circuitos.map(c => c.gabinetes), [15, 15, 15]);
  // o que foi digitado na sala vale: com 4,4 kW, os 4 kW da porta grande cabem num cabo só
  const digitado = Cab.planoTela(tela(9, 5, { portas_manual: [cam(0, 15), cam(3, 30)], kw_circuito: 4.4 }));
  assert.deepEqual(digitado.energia.circuitos.map(c => c.gabinetes), [15, 30]);
  // "Limpar": desenho à mão sem porta nenhuma
  const vazio = Cab.planoTela(tela(9, 5, { portas_manual: [] }));
  assert.equal(vazio.dados.portas.length, 0);
  assert.equal(vazio.dados.sem_porta, 45);
  assert.equal(vazio.energia.reguas.length, 0);
  // a tela encolheu: o desenho não serve mais
  const fora = Cab.planoTela(tela(4, 5, { portas_manual: [cam(0, 15), cam(3, 30)] }));
  assert.equal(fora.dados.manual, false);
  assert.equal(fora.dados.manual_invalido, true);
  // gabinete repetido também não vale
  assert.equal(Cab.portasManuais([[[0, 0], [0, 1]], [[0, 1]]], 9, 5), null);
});

test('posição das telas na sala: a que o editor gravou; sem ela, depois da anterior', () => {
  const telas = [
    { id: 'a', nome: 'A', painel: 'led-v10', modo: 'medida', largura_m: 4, altura_m: 2, pos: { x: 10 } },
    { id: 'b', nome: 'B', painel: 'led-v10', modo: 'medida', largura_m: 4, altura_m: 2 }];
  const ps = M.planoSala(telas, catalogoInicial(), {});
  const pos = Cab.posicoesDaSala(ps);
  assert.equal(pos.get(ps.telas[0]), 10);
  assert.ok(pos.get(ps.telas[1]) >= 14);   // depois da A, com vão
});

test('energia montada no editor: régua com circuitos de duas telas, racks escolhidos, o resto automático', () => {
  const telas = [
    { id: 'le', nome: 'Lateral esq.', painel: 'led-v10', modo: 'medida', largura_m: 4.5, altura_m: 2.5 },
    { id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 18, altura_m: 3.5 },
    { id: 'ld', nome: 'Lateral dir.', painel: 'led-v10', modo: 'medida', largura_m: 4.5, altura_m: 2.5 }];
  const cat = catalogoInicial();
  // a régua A junta os 3 circuitos da lateral esq. com o 1º da central; ela vai num rack de 12 só dela
  const energia = { reguas: [{ id: 'A', circuitos: ['le:1', 'le:2', 'le:3', 'c:1'], rack: 'K' }], racks: [{ id: 'K', tipo: 'rack-12' }] };
  const ps = M.planoSala(telas, cat, { energia });
  assert.equal(ps.energia_manual, true);
  const A = ps.reguasSala.find(r => r.id === 'A');
  assert.deepEqual(A.refs.map(q => q.ti + ':' + q.n), ['0:1', '0:2', '0:3', '1:1']);
  assert.equal(ps.racks[0].tipo, 'rack-12');
  assert.deepEqual(ps.racks[0].reguas.map(q => q.rg), [A.n]);
  // os 11 circuitos que sobraram da central viram réguas sozinhos (até 7,5 kW) e o resto vai para racks automáticos
  const sobra = ps.reguasSala.filter(r => r.id !== 'A');
  assert.equal(sobra.reduce((s, r) => s + r.circuitos.length, 0), 11 + 3);
  assert.ok(ps.racks.slice(1).every(k => k.auto));
  // a lista acompanha: um rack de 12 e os de 9 para o resto
  const r = M.calcularSugestoes(telas, cat, regrasIniciais(), { sala: { energia } });
  assert.equal(r.itens.get('rack-12').qtd, 1);
  assert.equal(r.itens.get('regua-pc').qtd, ps.reguas);
  // circuito que não existe mais (a tela mudou) é ignorado; voltar ao automático = sem energia
  const ps2 = M.planoSala(telas, cat, { energia: { reguas: [{ id: 'X', circuitos: ['c:99'] }], racks: [] } });
  assert.ok(!ps2.reguasSala.some(r => r.id === 'X'));
  const auto = M.planoSala(telas, cat, {});
  assert.equal(auto.reguas, 8);
});

test('processamento: portas nas controladoras (automático enche saídas e pixels; editor liga à mão)', () => {
  const telas = [
    { id: 'le', nome: 'Lateral esq.', painel: 'led-v10', modo: 'medida', largura_m: 4.5, altura_m: 2.5 },
    { id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 18, altura_m: 3.5 },
    { id: 'ld', nome: 'Lateral dir.', painel: 'led-v10', modo: 'medida', largura_m: 4.5, altura_m: 2.5 }];
  const cat = catalogoInicial();
  const auto = M.planoSala(telas, cat, {}, { procAuto: false });   // sem a H2 automática: o teste é das MCTRL660
  // central: 12 portas de 592.704 px → 3 por MCTRL660 (a 4ª passaria de 2,3 milhões) → 4 controladoras
  assert.deepEqual(auto.processamento.ctrls.map(c => c.usadas), [3, 3, 3, 3, 3, 3]);
  assert.equal(auto.controladoras['send-660'], 6);
  // à mão: uma TB60 só para as laterais (saídas 1–3 a esq., 4 a dir. P1); o resto continua automático
  const processamento = {
    ctrls: [{ id: 'T', tipo: 'taurus-tb60' }],
    ligacoes: { 'le:1': { ctrl: 'T', saida: 1 }, 'le:2': { ctrl: 'T', saida: 2 }, 'le:3': { ctrl: 'T', saida: 3 }, 'ld:1': { ctrl: 'T', saida: 4 }, 'ld:2': { ctrl: 'T', saida: 4 } } };
  const ps = M.planoSala(telas, cat, { processamento }, { procAuto: false });
  const T = ps.processamento.ctrls[0];
  assert.equal(T.tipo, 'taurus-tb60');
  assert.deepEqual(T.saidas.map(p => p.chave), ['le:1', 'le:2', 'le:3', 'ld:1']);   // saída 4 já ocupada: ld:2 vai para a automática
  assert.equal(ps.controladoras['taurus-tb60'], 1);
  assert.equal(ps.controladoras['send-660'], 4 + 1);   // central 4 + lateral dir. (P2 e P3)
  const r = M.calcularSugestoes(telas, cat, regrasIniciais(), { sala: { processamento } });
  assert.equal(r.itens.get('taurus-tb60').qtd, 1);
  assert.equal(r.itens.get('send-660').qtd, 5 + 1);   // + 1 de reserva
});

test('série H: CVT10 / CVT4K-S como extensor de fibra, processadora H desenhada pelo modelo', () => {
  const cat = catalogoInicial();
  const T = (id, l, a, ctrl) => ({ id, nome: id, painel: 'led-v10', modo: 'medida', largura_m: l, altura_m: a, projeto: { controladora: ctrl } });
  // Central 10 x 4 m = 8 portas: cabe num CVT4K-S (16) ou num CVT10 (10); com MCTRL660 seriam 2; com H na sala o automático é o CVT10 (até 8 cabos; sem sending card)
  for (const [ctrl, tipo] of [['cvt4k-s', 'cvt4k-s'], ['cvt10', 'cvt10'], ['auto', 'cvt10'], ['send-660', 'send-660']]) {
    const ps = M.planoSala([T('c', 10, 4, ctrl)], cat, { processadora: 'H9' });
    assert.deepEqual(Object.keys(ps.controladoras), [tipo]);
    assert.equal(ps.controladoras[tipo], tipo === 'send-660' ? 2 : 1);
  }
  assert.deepEqual(['H9', 'Novastar H15', 'h 5', 'H2', 'VX1000', 'H19'].map(Cab.modeloProcessadora), ['H9', 'H15', 'H5', 'H2', null, null]);
  const ps = M.planoSala([T('c', 10, 4, 'cvt4k-s')], cat, { processadora: 'H9' });
  const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  const textos = sinal.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(textos.includes('Processadora H9') && textos.includes('fibra') && textos.includes('CVT4K-S'));
  // o CVT4K-S e a processadora ficam fora da lista (outro setor separa) — e nem MCTRL660, nem o USB dela
  const r = M.calcularSugestoes([T('c', 10, 4, 'cvt4k-s')], cat, regrasIniciais(), { sala: { processadora: 'H9' } });
  const q = id => (r.itens.get(id) || { qtd: 0 }).qtd;
  assert.deepEqual(['cvt4k-s', 'cvt10', 'send-660', 'usb-ab'].map(q), [0, 0, 0, 0]);
  assert.ok(q('rj-20m') > 0);                                                        // o resto do sinal continua
  const r10 = M.calcularSugestoes([T('c', 10, 4, 'cvt10')], cat, regrasIniciais(), { sala: { processadora: 'H9' } });
  assert.equal((r10.itens.get('cvt10') || { qtd: 0 }).qtd, 0);
  // USB AB: só com Taurus (1 por lista); a MCTRL660 já tem no kit
  const usb = ctrl => (M.calcularSugestoes([T('c', 10, 4, ctrl)], cat, regrasIniciais(), {}).itens.get('usb-ab') || { qtd: 0 }).qtd;
  assert.deepEqual(['send-660', 'taurus-tb60', 'taurus-tb1', 'cvt10'].map(usb), [0, 1, 1, 0]);
  const duas = M.calcularSugestoes([T('a', 4, 2, 'taurus-tb60'), T('b', 4, 2, 'taurus-tb1')], cat, regrasIniciais(), {});
  assert.equal((duas.itens.get('usb-ab') || { qtd: 0 }).qtd, 1);
});

test('AC: etiqueta em cada gabinete — R (régua da sala), CI (circuito), G (ordem no circuito), W (consumo)', () => {
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 4, altura_m: 2 }], cat, { folhas: 'separadas' });
  const ac = Cab.folhasTecnicas(ps, { sala: 'S' }, {}).find(f => f.tipo === 'ac');
  const textos = ac.prims.filter(p => p.t === 'text').map(p => p.txt);
  const gab = ps.telas[0].pl.colunas * ps.telas[0].pl.linhas;
  assert.equal(textos.filter(t => /^G-\d+$/.test(t)).length, gab);               // um G por gabinete
  assert.ok(textos.includes('R-1') && textos.includes('CI-1') && textos.includes('G-1'));
  assert.ok(textos.some(t => /^W-\d+$/.test(t)));
  assert.ok(!textos.includes('R-?'));                                            // todo circuito tem régua
  assert.ok(!textos.includes('RV-1'));                                           // sem a etiqueta do sinal
  // o sinal continua com a etiqueta Novastar
  const si = Cab.folhasTecnicas(ps, { sala: 'S' }, {}).find(f => f.tipo === 'sinal').prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(si.includes('C-1') && si.includes('RV-1') && !si.includes('CI-1'));
});

test('sinal: Sending card 1, 2… e as saídas de cada uma sempre 1 a 4 (bolinha, legenda e etiqueta C-)', () => {
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 10, altura_m: 4 }], cat, { folhas: 'separadas' }, { procAuto: false });   // sem a H2 automática
  const ctrls = ps.processamento.ctrls;
  assert.ok(ctrls.length >= 2, 'precisa de mais de uma sending card');
  assert.deepEqual(ctrls.map(M.nomeCtrl), ctrls.map((_, i) => 'Sending card ' + (i + 1)));
  const si = Cab.folhasTecnicas(ps, { sala: 'S' }, {}).find(f => f.tipo === 'sinal').prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(si.some(t => /^Sending card 2 · \d portas?$/.test(t)));
  assert.ok(si.includes('P1–P' + ctrls[0].usadas + ': Central'));
  assert.ok(!si.some(t => /cabos/.test(t)));
  // a bolinha recomeça em cada sending card: nunca passa do nº de saídas da MCTRL660
  assert.ok(ps.telas[0].pl.dados.portas.length > 4);
  assert.equal(si.filter(t => t === '1').length, ctrls.length);
  assert.ok(!['5', '6', '7'].some(t => si.includes(t)));
  // família própria para CVT/Taurus: numeração separada
  assert.equal(M.nomeCtrl({ tipo: 'cvt10', nf: 1, n: 3 }), 'CVT 1');
  assert.equal(M.nomeCtrl({ tipo: 'taurus-tb60', nf: 2, n: 5 }), 'Taurus 2');
});

test('prancha: aparelhos arrastados ficam onde o usuário pôs (frações da área), e os cabos vão junto', () => {
  const cat = catalogoInicial();
  const telas = [{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }];
  const auto = Cab.folhasTecnicas(M.planoSala(telas, cat, { processadora: 'H9', folhas: 'separadas' }), { sala: 'S' }, {});
  const sinal = auto.find(f => f.tipo === 'sinal');
  const tipos = f => [...new Set(f.alvos.map(a => a.tipo))].sort().join(',');
  assert.deepEqual(sinal.alvos.filter(a => a.tipo === 'ctrl' || a.tipo === 'proc').map(a => a.chave), ['ctrl:c:1', 'proc']);
  assert.equal(tipos(sinal), 'ctrl,porta,proc,tela,texto');                 // telas, cabos (portas), aparelhos e textos
  assert.equal(tipos(auto.find(f => f.tipo === 'ac')), 'rack,tela,texto');
  assert.deepEqual(sinal.alvos.filter(a => a.tipo === 'porta').map(a => a.chave), ['c:1', 'c:2', 'c:3', 'c:4']);
  const layout = { sinal: { proc: { fx: 0.1, fy: 0.75 } } };
  const mov = Cab.folhasTecnicas(M.planoSala(telas, cat, { processadora: 'H9', folhas: 'separadas', layout }), { sala: 'S' }, {}).find(f => f.tipo === 'sinal');
  const p = mov.alvos.find(a => a.chave === 'proc'), A = mov.area;
  assert.ok(Math.abs(p.x + p.w / 2 - (A.x + 0.1 * A.w)) < 0.01);   // o centro onde foi posto
  assert.ok(Math.abs(p.y - (A.y + 0.75 * A.h)) < 0.01);
  // arrastada para fora: fica dentro da área de desenho
  const fora = Cab.folhasTecnicas(M.planoSala(telas, cat, { processadora: 'H9', folhas: 'separadas', layout: { sinal: { proc: { fx: 1.4, fy: 0.99 } } } }), { sala: 'S' }, {}).find(f => f.tipo === 'sinal').alvos.find(a => a.chave === 'proc');
  assert.ok(fora.x + fora.w <= A.x + A.w + 0.01 && fora.y + fora.h <= A.y + A.h + 0.01);
  // a controladora não mexida continua no automático
  assert.deepEqual(mov.alvos.find(a => a.chave === 'ctrl:c:1'), sinal.alvos.find(a => a.chave === 'ctrl:c:1'));
});

test('prancha editável: porta solta, textos por cima e tela arrastada', () => {
  const cat = catalogoInicial();
  const telas = [{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }];
  // porta 2 desligada de propósito: não vai para a automática e aparece "solta"
  const ps = M.planoSala(telas, cat, { processadora: 'H9', processamento: { ctrls: [{ id: 'k1', tipo: 'cvt10' }], ligacoes: { 'c:1': { ctrl: 'k1', saida: 1 }, 'c:2': { solta: true } } } });
  assert.deepEqual(ps.processamento.soltas.map(p => p.chave), ['c:2']);
  assert.deepEqual(ps.processamento.ctrls.map(c => c.tipo + ':' + c.saidas.filter(Boolean).map(p => p.n).join('')), ['cvt10:1', 'cvt10:34']);
  const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária', cliente: 'Syngenta' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  assert.ok(sinal.prims.some(p => p.t === 'text' && p.txt === 'solta'));
  // textos: o padrão vem da lista; o escrito por cima vale (vazio volta ao padrão)
  const txt = f => f.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(txt(sinal).includes('Syngenta') && txt(sinal).includes('Cabeamento de Sinal · Plenária'));
  const ps2 = M.planoSala(telas, cat, { processadora: 'H9', textos: { cliente: 'Syngenta Brasil', 'titulo:sinal': 'Sinal — Plenária A', projeto: '  ' } });
  const s2 = Cab.folhasTecnicas(ps2, { sala: 'Plenária', cliente: 'Syngenta', projeto: 'Red Coop' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  assert.ok(txt(s2).includes('Syngenta Brasil') && txt(s2).includes('Sinal — Plenária A') && txt(s2).includes('Red Coop'));
  assert.ok(s2.alvos.some(a => a.tipo === 'texto' && a.chave === 'cliente' && a.padrao === 'Syngenta' && a.valor === 'Syngenta Brasil'));
  // tela arrastada: fica onde foi posta
  const ps3 = M.planoSala(telas, cat, { processadora: 'H9', layout: { sinal: { 'tela:c': { fx: 0.5, fy: 0.05 } } } });
  const s3 = Cab.folhasTecnicas(ps3, { sala: 'S' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  const t3 = s3.alvos.find(a => a.tipo === 'tela'), A = s3.area;
  assert.ok(Math.abs(t3.x + t3.w / 2 - (A.x + 0.5 * A.w)) < 0.01 && Math.abs(t3.y - (A.y + 0.05 * A.h)) < 0.01);
});

test('folha de título da sala (fora da numeração), textos livres com seta, textos que andam e o tamanho do desenho', () => {
  const cat = catalogoInicial();
  const telas = [{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }];
  const meta = { sala: 'Auditório', os: '34630', cliente: 'IBET', local: 'Hotel Renaissance' };
  const fl = Cab.folhasTecnicas(M.planoSala(telas, cat, { folhas: 'separadas' }), meta, { capa: true, inicio: 4, total: 16 });
  assert.deepEqual(fl.map(f => f.tipo), ['titulo', 'ac', 'sinal']);
  const txt = f => f.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(['Auditório', 'JOB: 34630', 'Cliente: IBET', 'Local: Hotel Renaissance'].every(t => txt(fl[0]).includes(t)));
  assert.ok(txt(fl[1]).includes('5/16') && txt(fl[2]).includes('6/16'));   // a de título não conta
  // o modelo da Projetech: o símbolo no canto, as 2 linhas sob o título e as 4 barras
  assert.equal(fl[0].prims.filter(p => p.t === 'simbolo').length, 1);
  assert.equal(fl[0].prims.filter(p => p.t === 'line').length, 2);
  assert.equal(fl[0].prims.filter(p => p.t === 'rect' && p.fill).length, 4);
  assert.ok(/<linearGradient/.test(Cab.svg(fl[0])));
  // texto livre com seta, título arrastado 40 mm, desenho em 50%
  const ps = M.planoSala(telas, cat, { folhas: 'separadas', notas: [{ id: 'n', folha: 'sinal', txt: 'Backdrop\nQ15', fx: 0.1, fy: 0.2, cor: 'vermelho', tam: 8, seta: { fx: 0.4, fy: 0.4 } }],
    layout: { sinal: { zoom: 0.5, 'txt:titulo:sinal': { dx: 40, dy: 0 } } } });
  const s0 = Cab.folhasTecnicas(M.planoSala(telas, cat, { folhas: 'separadas' }), meta, {}).find(f => f.tipo === 'sinal');
  const s1 = Cab.folhasTecnicas(ps, meta, {}).find(f => f.tipo === 'sinal');
  assert.ok(txt(s1).includes('Backdrop') && txt(s1).includes('Q15'));
  assert.ok(s1.alvos.some(a => a.tipo === 'nota') && s1.alvos.some(a => a.tipo === 'seta'));
  const tit = f => f.prims.find(p => p.id === 'txt:titulo:sinal');
  assert.equal(+(tit(s1).x - tit(s0).x).toFixed(2), 40);
  assert.ok(Math.abs(s1.escala - s0.escala * 0.5) < 1e-9);                   // a escala do carimbo acompanha
  assert.ok(s1.alvos.filter(a => a.tipo === 'texto' && a.fixo).length >= 9);  // o carimbo fica no lugar
});

test('lista de material como folha do projeto: letra de impressão, quebra em folhas, assinaturas na última', () => {
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }], cat, {});
  const itens = n => Array.from({ length: n }, (_, i) => ({ qtd: i + 1, nome: 'Item ' + (i + 1), obs: '' }));
  const dados = q => ({ telasTxt: 'Central', info: ['IBET'], grupos: [{ nome: 'Energia', itens: itens(q) }], carimbo: [[['Itens', String(q)]], [['Ida', '—']], [['Volta', '—']]], ass: ['', '', ''] });
  const curta = Cab.folhasListaMaterial(ps, { sala: 'Auditório' }, dados(20), { inicio: 3, total: 4 });
  assert.equal(curta.length, 1);
  assert.equal(curta[0].tipo, 'lista');
  const tx = f => f.prims.filter(p => p.t === 'text');
  assert.ok(tx(curta[0]).some(p => p.txt === '4/4'));                                     // numeração do projeto
  assert.ok(tx(curta[0]).filter(p => /^Item /.test(p.txt)).every(p => p.size >= 9.5));    // letra de impressão
  assert.ok(tx(curta[0]).some(p => p.txt === 'Separado por'));                            // assinaturas
  const longa = Cab.folhasListaMaterial(ps, { sala: 'Auditório' }, dados(200), { formato: 'a4' });
  assert.ok(longa.length >= 3);                                                           // quebra em quantas folhas precisar
  assert.ok(tx(longa[1]).some(p => p.txt === 'ENERGIA (CONT.)'));                         // a categoria continua
  assert.ok(!tx(longa[0]).some(p => p.txt === 'Separado por') && tx(longa[longa.length - 1]).some(p => p.txt === 'Separado por'));
  const todos = longa.flatMap(f => tx(f).filter(p => /^Item /.test(p.txt)).map(p => p.txt));
  assert.equal(new Set(todos).size, 200);                                                 // nenhum item some
});

test('prancha: processadora excluída (nenhuma), rack novo/excluído com o lugar e o nome indo junto', async () => {
  const { energiaEditavel } = await import('../js/ui/montagem.js');
  const cat = catalogoInicial();
  const telas = [{ id: 'e', nome: 'Esq', painel: 'led-v10', modo: 'medida', largura_m: 4, altura_m: 3 }, { id: 'd', nome: 'Dir', painel: 'led-v10', modo: 'medida', largura_m: 4, altura_m: 3 }];
  const alvos = ps => Cab.folhasTecnicas(ps, { sala: 'S' }, { folhas: 'separadas' }).flatMap(f => f.alvos || []);
  // 2 telas sem modelo: a caixa genérica; "nenhuma": sem processadora nenhuma (e o carimbo diz —)
  assert.ok(alvos(M.planoSala(telas, cat, {})).some(a => a.tipo === 'proc'));
  const semP = M.planoSala(telas, cat, { processadora: Cab.SEM_PROCESSADORA });
  assert.equal(semP.sem_proc, true);
  assert.equal(semP.cfg.processadora, '');
  assert.ok(!alvos(semP).some(a => a.tipo === 'proc'));
  assert.deepEqual(Cab.opcoesProcessadora('Minha X').map(o => o[0]), ['', 'H2', 'H5', 'H9', 'H15', 'nenhuma', 'Minha X']);
  // rack: a sugestão vira da pessoa; o lugar arrastado e o nome escrito acompanham o id novo
  const ps = M.planoSala(telas, cat, { layout: { ac: { 'rack:auto-k1': { fx: 0.3, fy: 0.8 }, 'txt:rotulo:rack:auto-k1': { dx: 5, dy: 0 } } }, textos: { 'rotulo:rack:auto-k1': 'Rack palco' } });
  assert.ok(ps.racks.length >= 1 && ps.racks[0].id === 'auto-k1');
  let n = 0;
  const m = energiaEditavel({ novoId: () => 'x' + (++n) }, ps);
  const kid = m.novo('auto-k1');
  assert.notEqual(kid, 'auto-k1');
  m.energia.racks.push({ id: 'novo', tipo: 'rack-5' });
  const pj = m.projetoCom({ layout: ps.cfg.layout, textos: ps.cfg.textos }, m.energia);
  assert.deepEqual(pj.layout.ac['rack:' + kid], { fx: 0.3, fy: 0.8 });
  assert.deepEqual(pj.layout.ac['txt:rotulo:rack:' + kid], { dx: 5, dy: 0 });
  assert.equal(pj.textos['rotulo:rack:' + kid], 'Rack palco');
  const ps2 = M.planoSala(telas, cat, pj);
  assert.equal(ps2.racks.length, ps.racks.length + 1);                     // o rack novo entra (vazio, para receber réguas)
  assert.ok(ps2.racks.some(k => k.id === 'novo' && k.tipo === 'rack-5'));
  assert.equal(ps2.reguas, ps.reguas);                                     // nenhuma régua some
  assert.ok(alvos(ps2).some(a => a.tipo === 'rack' && a.chave === 'rack:novo'));
});

test('a processadora vem antes do CVT: 1 tela com CVT já desenha a processadora (série H)', () => {
  const cat = catalogoInicial();
  const t = (ctrl) => [{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3, projeto: { controladora: ctrl } }];
  const alvos = ps => Cab.folhasTecnicas(ps, { sala: 'S' }, { folhas: 'separadas' }).flatMap(f => f.alvos || []);
  assert.ok(!alvos(M.planoSala(t('send-660'), cat, {})).some(a => a.tipo === 'proc'));      // 1 tela, MCTRL660: sem
  const cvt = M.planoSala(t('cvt10'), cat, {});
  assert.ok(cvt.processamento.ctrls.some(c => c.tipo === 'cvt10'));
  assert.ok(alvos(cvt).some(a => a.tipo === 'proc'));                                          // com CVT: aparece
  const h9 = Cab.folhasTecnicas(M.planoSala(t('cvt10'), cat, { processadora: 'H9' }), { sala: 'S' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  assert.ok(h9.prims.some(p => p.t === 'text' && p.txt === 'Processadora H9'));
  assert.ok(!alvos(M.planoSala(t('cvt10'), cat, { processadora: Cab.SEM_PROCESSADORA })).some(a => a.tipo === 'proc'));
});

test('folhas do projeto: excluir AC/Sinal, acrescentar em branco, com imagem e cópia (depois da folha escolhida)', () => {
  const cat = catalogoInicial();
  const telas = [{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }];
  const meta = { sala: 'Auditório', os: '34630' };
  const fl = sala => Cab.folhasTecnicas(M.planoSala(telas, cat, Object.assign({ folhas: 'separadas' }, sala)), meta, { capa: true });
  const num = f => f.prims.filter(p => p.t === 'text' && /^\d+\/\d+$/.test(p.txt)).map(p => p.txt)[0];
  // excluir a de AC: fica título + sinal, numerada 1/1
  const semAc = fl({ ocultas: ['ac'] });
  assert.deepEqual(semAc.map(f => f.tipo), ['titulo', 'sinal']);
  assert.equal(semAc[1].prims.some(p => p.t === 'text' && p.txt === '1'), true);
  // acrescentar: imagem depois do título, em branco depois do sinal, cópia do sinal depois da de AC
  const img = { data: 'data:image/jpeg;base64,AAAA', w: 2000, h: 1000 };
  const ex = [{ id: 'i', tipo: 'imagem', depois: 'titulo', img }, { id: 'b', tipo: 'branco', depois: 'sinal' }, { id: 'k', tipo: 'copia', base: 'sinal', depois: 'ac' }];
  const todas = fl({ extras: ex, layout: { 'x:k': { zoom: 0.5 } }, textos: { 'titulo:x:k': 'Sinal — vista do palco' }, notas: [{ id: 'n', folha: 'x:b', txt: 'Montar antes do palco', fx: 0.1, fy: 0.2 }] });
  assert.deepEqual(todas.map(f => f.tipo), ['titulo', 'x:i', 'ac', 'x:k', 'sinal', 'x:b']);
  assert.deepEqual(todas.slice(1).map(num), ['1/5', '2/5', '3/5', '4/5', '5/5']);
  assert.deepEqual(todas.slice(1).map(f => f.nome || f.tipo), ['Imagem', 'ac', 'Sinal (cópia)', 'sinal', 'Em branco']);
  // a imagem cabe na área sem deformar (2:1)
  const im = todas[1].prims.find(p => p.t === 'img' && p.data);
  assert.ok(Math.abs(im.w / im.h - 2) < 1e-9 && im.w <= todas[1].area.w + 1e-9 && im.h <= todas[1].area.h + 1e-9);
  assert.ok(Cab.svg(todas[1]).includes('data:image/jpeg;base64,AAAA'));
  // a cópia: o zoom e o título são só dela; a original continua igual
  const copia = todas[3], orig = todas[4];
  assert.equal(copia.base, 'sinal');
  assert.ok(Math.abs(copia.escala - orig.escala * 0.5) < 1e-9);
  assert.ok(copia.prims.some(p => p.txt === 'Sinal — vista do palco') && !orig.prims.some(p => p.txt === 'Sinal — vista do palco'));
  assert.ok(copia.alvos.some(a => a.tipo === 'texto' && a.chave === 'titulo:x:k'));
  // o texto livre é da folha em branco
  assert.ok(todas[5].prims.some(p => p.txt === 'Montar antes do palco') && !orig.prims.some(p => p.txt === 'Montar antes do palco'));
  // a folha de referência saiu (AC excluída): a cópia vai pro fim
  assert.deepEqual(fl({ ocultas: ['ac'], extras: [ex[2]] }).map(f => f.tipo), ['titulo', 'sinal', 'x:k']);
});

test('rack de 9: réguas descem pela coluna (uma em cada fase), sem cabo cruzado', async () => {
  const { tomadasVerticais } = await import('../js/cabeamento.js');
  // tomadas do rack de 9 (3 × 3): x por coluna, y por fileira
  const socks = [];
  for (let i = 0; i < 9; i++) { const col = i % 3, row = Math.floor(i / 3); socks.push({ x: 100 + col * 10, y: 200 + row * 8, m: 4, col, row, cols: 3 }); }
  const xr = 110, w = 34, yTip = 150, yRk = 190, k = 1;
  // 3 réguas por cima do rack → coluna da esquerda, de cima a baixo (fileiras 0, 1 e 2 = as 3 fases)
  const rs3 = [{ xm: 104 }, { xm: 110 }, { xm: 116 }];
  const l3 = tomadasVerticais(rs3, socks, xr, w, yTip, yRk, k);
  assert.deepEqual(l3.map(l => l.s.col), [0, 0, 0]);
  assert.deepEqual(l3.map(l => l.s.row).sort(), [0, 1, 2]);
  assert.equal(l3.find(l => l.r === rs3[0]).s.row, 2);   // a mais de fora vai na de baixo
  // 4 réguas, a maioria vindo da direita → enche pela coluna da direita e a 4ª vai na de cima da coluna do meio
  const rs4 = [{ xm: 108 }, { xm: 140 }, { xm: 150 }, { xm: 160 }];
  const l4 = tomadasVerticais(rs4, socks, xr, w, yTip, yRk, k);
  assert.deepEqual(l4.map(l => [l.s.col, l.s.row]).sort(), [[1, 0], [2, 0], [2, 1], [2, 2]]);
  // nenhum trecho horizontal de um cabo corta o trecho vertical de outro
  const seg = l => { const o = []; for (let i = 1; i < l.pts.length; i++) o.push([l.pts[i - 1], l.pts[i]]); return o; };
  for (const ls of [l3, l4]) for (const a of ls) for (const b of ls) {
    if (a === b) continue;
    for (const [p, q] of seg(a)) for (const [u, v] of seg(b)) {
      if (p[1] !== q[1] || u[0] !== v[0]) continue;      // a horizontal, b vertical
      const x = u[0], y = p[1];
      const dentroX = x > Math.min(p[0], q[0]) + 1e-6 && x < Math.max(p[0], q[0]) - 1e-6;
      const dentroY = y > Math.min(u[1], v[1]) + 1e-6 && y < Math.max(u[1], v[1]) - 1e-6;
      assert.ok(!(dentroX && dentroY), `cabos cruzados em (${x}, ${y})`);
    }
  }
});

test('processadora H15 da largura do CVT (as duas são de rack 19")', () => {
  const cat = catalogoInicial();
  const T = (id, l, a) => ({ id, nome: id, painel: 'led-v10', modo: 'medida', largura_m: l, altura_m: a, projeto: { controladora: 'cvt4k-s' } });
  for (const telas of [[T('a', 6, 3), T('b', 3, 2)], [T('c', 10, 4)]]) {
    const ps = M.planoSala(telas, cat, { processadora: 'H15' });
    const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
    const proc = sinal.alvos.find(a => a.tipo === 'proc'), ctrl = sinal.alvos.find(a => a.tipo === 'ctrl');
    assert.ok(proc.w >= ctrl.w * 0.85, `H15 ${proc.w.toFixed(1)} mm × CVT ${ctrl.w.toFixed(1)} mm`);
    assert.ok(proc.y + proc.h <= sinal.area.y + sinal.area.h + 0.01);   // cabe na área (não entra no carimbo)
  }
});

test('OS com processadora H: lê o modelo e o CVT; sem H, nada muda', async () => {
  const { processamentoDaOS } = await import('../js/os.js');
  assert.deepEqual(processamentoDaOS([{ texto: 'Processador de vídeo Novastar H9' }]), { processadora: 'H9', controladora: null });
  assert.deepEqual(processamentoDaOS([{ texto: 'H15' }, { texto: 'Conversor de fibra CVT10' }]), { processadora: 'H15', controladora: 'cvt10' });
  assert.equal(processamentoDaOS([{ texto: 'Sending card MCTRL660' }, { texto: 'Switcher VX1000' }, { texto: 'Cabo HDMI 15m' }]), null);
  // sala com H9 e telas no automático: nenhuma sending card na conta
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'c', nome: 'c', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }], cat, { processadora: 'H9' });
  assert.deepEqual(Object.keys(ps.controladoras), ['cvt10']);   // 4 cabos: CVT10
  // mais de 8 cabos: CVT4K-S
  const ps2 = M.planoSala([{ id: 'c', nome: 'c', painel: 'led-v10', modo: 'medida', largura_m: 16, altura_m: 4 }], cat, { processadora: 'H9' });
  assert.equal(ps2.portas, 16);
  assert.deepEqual(ps2.controladoras, { 'cvt4k-s': 1 });
});

test('folha de título: nome e local compridos encolhem antes da faixa azul e do anel', () => {
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'a', nome: 'a', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }], cat, {});
  for (const formato of ['a3', 'a4', '16:9']) {
    const f = Cab.folhaTitulo(ps, { sala: 'Plenária - Sala Imperial A até J', os: '34333-33', cliente: 'Esfera', local: 'Royal Palm Tower Campinas (Anhanguera) · Campinas · SP' }, { formato });
    const faixa = f.prims.filter(p => p.t === 'rect' && p.fill === '#14a0f8').sort((a, b) => b.x - a.x)[0];
    for (const p of f.prims.filter(p => p.t === 'text')) assert.ok(p.x + Cab.larguraTexto(p.txt, p.size, false) < faixa.x, p.txt);
  }
});

test('redundância: 16 cabos principais num CVT e 16 reservas no CVT BKP, que entram pelo fim da corrente', () => {
  const cat = catalogoInicial();
  const T = (ctrl, backup) => ({ id: 'p', nome: 'Painel', painel: 'led-v10', modo: 'medida', largura_m: 16, altura_m: 4, projeto: { controladora: ctrl, backup } });
  const ps = M.planoSala([T('cvt4k-s', true)], cat, { processadora: 'H9' });
  assert.equal(ps.portas, 16);
  assert.deepEqual(ps.controladoras, { 'cvt4k-s': 2 });
  assert.equal(ps.telas[0].cabos_dados, 32);
  const [b] = ps.processamento.bkps;
  assert.equal(b.usadas, 16);
  assert.equal(Cab.nomeCtrl(b), 'CVT 1 BKP');
  const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  const textos = sinal.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(textos.includes('CVT 1 BKP · 16 portas') && textos.includes('P1B–P16B: Painel'));
  assert.ok(sinal.alvos.some(a => a.tipo === 'ctrlbkp') && sinal.alvos.filter(a => a.tipo === 'ctrl').length === 1);
  // o cabo da reserva (vermelho) desce da coluna onde a corrente acaba (a bolinha 1B), não da que ela começa
  const pt = ps.telas[0].pl.dados.portas[0], cols = ps.telas[0].pl.colunas;
  assert.notEqual(pt.caminho[0][0], pt.caminho[pt.caminho.length - 1][0]);
  assert.ok(sinal.prims.some(p => p.t === 'line' && p.stroke === '#dc2626'));
  assert.ok(cols > 0);
  // sem redundância: nenhuma reserva; MCTRL660 com redundância: o dobro de sending cards (na lista também)
  assert.equal(M.planoSala([T('cvt4k-s', false)], cat, { processadora: 'H9' }).processamento.bkps.length, 0);
  assert.deepEqual(M.planoSala([T('send-660', true)], cat, {}).controladoras, { 'send-660': 8 });
  const r = M.calcularSugestoes([T('send-660', true)], cat, regrasIniciais(), {});
  assert.equal((r.itens.get('send-660') || { qtd: 0 }).qtd, 9);   // 4 principais + 4 de reserva + 1 sobressalente da lista
});

test('redundância na mesma CVT (pouca CVT): a Piscina P3.9 8 × 4 m (4 portas) fica numa CVT10 só — saídas 1–4 e as reservas 1B–4B nas 5–8', () => {
  const cat = catalogoInicial();
  const T = (pj, l = 8) => ({ id: 'p', nome: 'Piscina', painel: 'led-p39-l1', modo: 'medida', largura_m: l, altura_m: 4, projeto: pj });
  const textos = ps => Cab.folhasTecnicas(ps, { sala: 'Piscina' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal').prims.filter(p => p.t === 'text').map(p => p.txt);
  // o padrão continua a CVT BKP
  const pad = M.planoSala([T({ backup: true })], cat, { processadora: 'H2' });
  assert.deepEqual(pad.controladoras, { cvt10: 2 });
  assert.equal(pad.processamento.bkps.length, 1);
  // na mesma: 1 CVT10 com 8 saídas; a carga em pixels é a mesma (a reserva repete a corrente)
  const ps = M.planoSala([T({ backup: true, bkp_mesma: true })], cat, { processadora: 'H2' });
  assert.deepEqual(ps.controladoras, { cvt10: 1 });
  assert.equal(ps.processamento.bkps.length, 0);
  const [c] = ps.processamento.ctrls;
  assert.equal(c.usadas, 8);
  assert.equal(c.px, pad.processamento.ctrls[0].px);
  assert.deepEqual(c.reservas.map(r => r.k), [4, 5, 6, 7]);
  assert.deepEqual([3, 4, 5, 6, 7, 8].map(i => Cab.reservaNaSaida(c, i)), ['', '1B', '2B', '3B', '4B', '']);
  assert.equal(ps.telas[0].cabos_dados, 8);   // os cabos continuam 2 por porta: a lista não muda
  assert.ok(!ps.telas[0].bkp_nao_coube);
  const tx = textos(ps);
  for (const t of ['CVT 1 · 8 portas', 'P1–P4: Piscina', 'P5–P8: reserva 1B–4B', '2 por porta (mesma CVT)', '1 × CVT10']) assert.ok(tx.includes(t), t);
  assert.ok(!tx.some(t => /BKP/.test(t)));
  // 5 portas = 10 cabos: passa dos 8 da CVT10, vira CVT4K-S (o automático conta os dois cabos de cada porta)
  const ps5 = M.planoSala([T({ backup: true, bkp_mesma: true }, 10)], cat, { processadora: 'H2' });
  assert.equal(ps5.portas, 5);
  assert.deepEqual(ps5.controladoras, { 'cvt4k-s': 1 });
  assert.ok(textos(ps5).includes('P6–P10: reserva 1B–5B'));
  // CVT10 escolhida com 6 portas: 3 + 3 reservas em cada uma das 2
  const ps6 = M.planoSala([T({ backup: true, bkp_mesma: true, controladora: 'cvt10' }, 12)], cat, { processadora: 'H2' });
  assert.equal(ps6.portas, 6);
  assert.deepEqual(ps6.processamento.ctrls.map(x => x.usadas), [6, 6]);
  // ligada à mão numa CVT sem saída livre para todas as reservas: elas vão para a CVT BKP, com aviso na tela
  const lig = {};
  for (let n = 1; n <= 6; n++) lig['p:' + n] = { ctrl: 'k1', saida: n };
  const cheia = M.planoSala([T({ backup: true, bkp_mesma: true, controladora: 'cvt10' }, 12)], cat, { processadora: 'H2', processamento: { ctrls: [{ id: 'k1', tipo: 'cvt10' }], ligacoes: lig } });
  assert.deepEqual(cheia.processamento.ctrls[0].reservas, []);
  assert.equal(cheia.processamento.bkps[0].usadas, 6);
  assert.ok(cheia.telas[0].bkp_nao_coube);
  assert.ok(textos(cheia).includes('2 por porta'));
  // sem redundância a opção não faz nada
  assert.deepEqual(M.planoSala([T({ backup: false, bkp_mesma: true })], cat, { processadora: 'H2' }).processamento.ctrls[0].reservas, []);
});

test('portas repartidas por igual entre as controladoras (EDIDs iguais): 45 portas em 3 CVT4K-S = 15 + 15 + 15', () => {
  const cat = catalogoInicial();
  const T = (l, a, ctrl, backup) => ({ id: 'p', nome: 'Painel', painel: 'led-v10', modo: 'medida', largura_m: l, altura_m: a, projeto: { controladora: ctrl, backup } });
  const usadas = ps => ps.processamento.ctrls.map(c => c.usadas);
  // o caso do Caio: 45 x 4 m (2 colunas por porta) → antes 16 + 16 + 13
  const ps = M.planoSala([T(45, 4, 'cvt4k-s')], cat, { processadora: 'H15' });
  assert.equal(ps.portas, 45);
  assert.deepEqual(usadas(ps), [15, 15, 15]);
  assert.deepEqual(ps.controladoras, { 'cvt4k-s': 3 });   // a mesma quantidade de antes
  assert.deepEqual(ps.processamento.ctrls.map(c => c.saidas.map(p => p.n).join(',')),
    [1, 16, 31].map(i => Array.from({ length: 15 }, (_, k) => i + k).join(',')));   // em ordem: cada uma com um terço da tela
  const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, { folhas: 'separadas' }).find(f => f.tipo === 'sinal');
  const textos = sinal.prims.filter(p => p.t === 'text').map(p => p.txt);
  for (const n of [1, 2, 3]) assert.ok(textos.includes(`CVT ${n} · 15 portas`), 'CVT ' + n);
  assert.equal(textos.filter(t => t === 'P1–P15: Painel').length, 3);
  // não dá conta exata: as primeiras levam uma a mais (44 → 15 + 15 + 14, antes 16 + 16 + 12)
  assert.deepEqual(usadas(M.planoSala([T(44, 4, 'cvt4k-s')], cat, { processadora: 'H15' })), [15, 15, 14]);
  // redundância: a reserva espelha a principal
  const r = M.planoSala([T(45, 4, 'cvt4k-s', true)], cat, { processadora: 'H15' });
  assert.deepEqual(r.processamento.bkps.map(b => b.usadas), [15, 15, 15]);
  // quando o limite é de pixels (MCTRL660: 3 portas de 592 mil px) também: 7 portas → 3 + 2 + 2, não 3 + 3 + 1
  const m = M.planoSala([T(10.5, 3.5, 'send-660')], cat, {});
  assert.equal(m.portas, 7);
  assert.deepEqual(usadas(m), [3, 2, 2]);
  // cabendo numa só, continua uma só
  assert.deepEqual(usadas(M.planoSala([T(16, 4, 'cvt4k-s')], cat, { processadora: 'H15' })), [16]);
});

test('rack de 12: fases na horizontal (R S T R / S T R S / T R S T) — 3 réguas seguidas em 3 fases, sem cruzar', () => {
  const socks = [];
  for (let i = 0; i < 12; i++) { const col = i % 4, row = Math.floor(i / 4); socks.push({ x: 100 + col * 10 + 3, y: 50 + row * 8 + 4, m: 4, col, row, cols: 4 }); }
  assert.deepEqual(socks.map(s => Cab.faseDaTomada(12, s)).join(''), 'RSTRSTRSTRST');
  assert.deepEqual([0, 3, 6].map(i => Cab.faseDaTomada(9, { row: i / 3, col: 0, cols: 3 })), ['R', 'S', 'T']);
  const xr = 120, w = 44, yTip = 20, yRk = 46, k = 1;
  const segs = l => l.pts.slice(1).map((p, i) => [l.pts[i], p]);
  const cruza = ([a, b], [c, d]) => {
    // só segmentos horizontais × verticais (o desenho é ortogonal)
    const h = a[1] === b[1] ? [a, b] : c[1] === d[1] ? [c, d] : null, v = a[0] === b[0] ? [a, b] : c[0] === d[0] ? [c, d] : null;
    if (!h || !v || h[0] === v[0]) return false;
    const [x1, x2] = [Math.min(h[0][0], h[1][0]), Math.max(h[0][0], h[1][0])], [y1, y2] = [Math.min(v[0][1], v[1][1]), Math.max(v[0][1], v[1][1])];
    return v[0][0] > x1 + 1e-6 && v[0][0] < x2 - 1e-6 && h[0][1] > y1 + 1e-6 && h[0][1] < y2 - 1e-6;
  };
  for (const xs of [[60, 80, 150, 170], [40, 60, 80, 100, 140, 160], [30, 50, 70, 90, 110, 150, 170, 190]]) {
    const rs = xs.map(xm => ({ xm }));
    const lig = Cab.tomadasHorizontais(rs, socks, xr, w, yTip, yRk, k);
    assert.equal(lig.length, xs.length);
    // as tomadas usadas são as primeiras na ordem (fileira de cima inteira, depois a do meio)
    const idx = lig.map(l => l.s.row * 4 + l.s.col).sort((a, b) => a - b);
    assert.deepEqual(idx, xs.map((_, i) => i));
    const fases = lig.map(l => Cab.faseDaTomada(12, l.s));
    for (const f of ['R', 'S', 'T']) assert.ok(Math.abs(fases.filter(x => x === f).length - xs.length / 3) <= 1, fases.join(''));
    // cada cabo termina na tomada dele e nenhum cruza outro
    for (const l of lig) { const [x, y] = l.pts[l.pts.length - 1]; assert.ok(Math.abs(y - (l.s.row ? l.s.y : l.s.y - 2)) < 1e-6 && Math.abs(x - (l.s.row ? l.s.x - 2 : l.s.x)) < 1e-6); }
    for (let i = 0; i < lig.length; i++) for (let j = i + 1; j < lig.length; j++)
      for (const a of segs(lig[i])) for (const b of segs(lig[j])) assert.ok(!cruza(a, b), `cruzou: ${xs} (${i} × ${j})`);
  }
});

test('vários painéis: cada um com a resolução dele em cima; no carimbo, o total lado a lado e os pitches', () => {
  const cat = catalogoInicial();
  const T = (id, p, l, a) => ({ id, nome: id, painel: p, modo: 'medida', largura_m: l, altura_m: a });
  const ps = M.planoSala([T('Lateral E', 'led-p39-l1', 3, 2), T('Central', 'led-v10', 6, 3), T('Lateral D', 'led-p39-l1', 3, 2)], cat, { folhas: 'separadas' });
  const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, {}).find(f => f.tipo === 'sinal');
  const textos = sinal.prims.filter(p => p.t === 'text').map(p => p.txt);
  for (const t of ['Lateral E · 3 x 2 m · 768 × 512 px', 'Central · 6 x 3 m · 2.016 × 1.008 px', 'Lateral D · 3 x 2 m · 768 × 512 px']) assert.ok(textos.includes(t), t);
  assert.ok(textos.some(t => /resolução total/i.test(t)) && textos.includes('3.552 × 1.008 px'));
  assert.ok(textos.includes('3,91 / 2,98 mm'));
  // um painel só: o carimbo continua "Resolução" com a dele
  const um = Cab.folhasTecnicas(M.planoSala([T('Central', 'led-v10', 6, 3)], cat, { folhas: 'separadas' }), { sala: 'Plenária' }, {}).find(f => f.tipo === 'sinal');
  const t1 = um.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(t1.includes('2.016 × 1.008 px') && !t1.some(t => /resolução total/i.test(t)));
});

test('todo cabo vai até a bolinha dele, sem passar por outra bolinha nem pelas letras; carimbo com o valor de cada painel', () => {
  const cat = catalogoInicial();
  const T = (id, painel, l, a, pj) => ({ id, nome: id, painel, modo: 'medida', largura_m: l, altura_m: a, projeto: pj });
  const casos = {
    // 6 × 3: a corrente sobe na última coluna da porta e acaba no alto (1B lá em cima)
    misto: [T('Central', 'led-v10', 6, 3, { backup: true }), T('Lateral', 'led-p39-l1', 3, 2, { px_porta: 520000 })],
    // 5 × 3: faixas deitadas, todas as bolinhas empilhadas na coluna da esquerda
    faixas: [T('Painel', 'led-v10', 5, 3, { backup: true })],
    // uma coluna por porta: a 1 embaixo e a 1B em cima, na mesma coluna
    colunas: [T('Painel', 'led-v10', 4, 3, { backup: true, px_porta: 170000 })],
    // a reserva na mesma controladora: o preto e o vermelho chegam no mesmo aparelho
    mesma: [T('Painel', 'led-v10', 6, 3, { backup: true, bkp_mesma: true })]
  };
  const PT = 25.4 / 72, CABO = ['#111827', '#dc2626'];
  for (const [nome, telas] of Object.entries(casos)) {
    const ps = M.planoSala(telas, cat, { folhas: 'separadas' }, { procAuto: false });
    const sinal = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, {}).find(f => f.tipo === 'sinal');
    const textos = sinal.prims.filter(p => p.t === 'text');
    // as bolinhas que recebem cabo: verdes (1, 2…) e vermelhas com número (1B…)
    const bolas = sinal.prims.filter(p => p.t === 'circle' && (p.fill === '#16a34a' || p.fill === '#dc2626'))
      .filter(b => textos.some(t => Math.abs(t.x - b.x) < 1e-6 && Math.abs(t.y - b.y) < b.r && /^\d+B?$/.test(t.txt)));
    const reservas = ps.processamento.bkps.reduce((a, b) => a + b.usadas, 0) + ps.processamento.ctrls.reduce((a, c) => a + c.reservas.length, 0);
    assert.ok(reservas > 0 && bolas.length >= 2 * reservas, nome);
    const segs = [];
    for (const p of sinal.prims) {
      if (!CABO.includes(p.stroke)) continue;
      if (p.t === 'line') segs.push([[p.x1, p.y1], [p.x2, p.y2]]);
      if (p.t === 'poly') for (let i = 1; i < p.pts.length; i++) segs.push([p.pts[i - 1], p.pts[i]]);
    }
    const dist = ([x, y], [[ax, ay], [bx, by]]) => {
      const L2 = (bx - ax) ** 2 + (by - ay) ** 2, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2)) : 0;
      return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
    };
    for (const b of bolas) {
      // encosta na borda da bolinha; na fileira de baixo pode sair da borda do painel, logo embaixo dela
      const encosta = segs.some(s => s.some(([x, y]) => Math.abs(Math.hypot(x - b.x, y - b.y) - b.r) < b.r * 0.06));
      const embaixo = segs.some(([[x1, y1], [x2]]) => x1 === x2 && Math.abs(x1 - b.x) < b.r * 0.1 && y1 > b.y && y1 - b.y < b.r * 3);
      assert.ok(encosta || embaixo, `${nome}: cabo até a bolinha ${textos.find(t => Math.abs(t.x - b.x) < 1e-6 && Math.abs(t.y - b.y) < b.r).txt}`);
      // nenhum cabo atravessa uma bolinha que não é a dele
      for (const s of segs) {
        if (s.some(([x, y]) => Math.hypot(x - b.x, y - b.y) < b.r * 1.06)) continue;
        assert.ok(dist([b.x, b.y], s) > b.r * 0.9, `${nome}: cabo por cima de uma bolinha`);
      }
    }
    // nem por cima das letras da etiqueta Novastar (C · P · RV · A · WH)
    for (const t of textos.filter(t => /^(C|P|RV|A|WH)-/.test(t.txt))) {
      const x0 = t.x, x1 = t.x + Cab.larguraTexto(t.txt, t.size, false), y1 = t.y, y0 = t.y - t.size * PT * 0.75;
      for (const [[ax, ay], [bx, by]] of segs) {
        const sx0 = Math.min(ax, bx), sx1 = Math.max(ax, bx), sy0 = Math.min(ay, by), sy1 = Math.max(ay, by);
        assert.ok(sx1 < x0 || sx0 > x1 || sy1 < y0 || sy0 > y1, `${nome}: cabo por cima de "${t.txt}"`);
      }
    }
    if (nome === 'faixas') {
      // saem todas pelo lado esquerdo e descem por fora do painel, no mesmo passo
      const cel = sinal.prims.filter(p => p.t === 'rect' && p.stroke === '#ffffff');
      const x0P = Math.min(...cel.map(p => p.x)), yBaixo = Math.max(...cel.map(p => p.y + p.h));
      const fora = [...new Set(segs.filter(([[ax, ay], [bx, by]]) => ax === bx && ax < x0P && Math.min(ay, by) < yBaixo).map(([[ax]]) => +ax.toFixed(4)))].sort((a, b) => a - b);
      assert.equal(fora.length, 6);   // as 6 da coluna (1, 1B, 2, 2B, 3, 3B) descem por fora, lado a lado
      const passos = fora.slice(1).map((x, i) => +(x - fora[i]).toFixed(3));
      assert.ok(passos.every(p => Math.abs(p - passos[0]) < 1e-3), passos.join(' '));
    }
    if (nome === 'misto') {
      const tx = textos.map(p => p.txt);
      assert.ok(tx.includes('650.000 / 520.000 px'), 'limite por porta de cada painel');
      assert.ok(tx.includes('2 por porta: Central'), 'cabo de dados: só o Central tem reserva');
      assert.deepEqual(ps.controladoras, { 'send-660': 3 });
    }
    if (nome === 'mesma') {
      // sem gêmea BKP: cada sending card leva as principais e as reservas delas (os dois cabos chegam nela)
      assert.equal(ps.processamento.bkps.length, 0);
      assert.ok(ps.processamento.ctrls.every(c => c.reservas.length === c.saidas.filter(Boolean).length));
      assert.ok(textos.some(t => /^P\d+(–P\d+)?: reserva \d+B/.test(t.txt) && t.color === '#dc2626'));
    }
  }
});

test('placas misturadas: NT 0,5 × 0,5 com NT 0,5 × 1 em qualquer lugar — 4 portas de 14/10/10/20 placas com os mesmos pixels', () => {
  const cat = catalogoInicial(), idx = M.indexar(cat);
  const NT = idx.get('led-nt').painel, NT2 = idx.get('led-nt-50x100').painel;
  assert.deepEqual(Cab.misturaCompativel(NT, NT2), { u: 0.5, kA: 1, kB: 2, px_a: 168 });
  assert.equal(Cab.misturaCompativel(NT, idx.get('led-p39-l1').painel), null);   // outro pixel: não mistura
  // o caso do NovaLCT do Caio: 2 colunas com 4 pequenas em cima e 3 grandes embaixo, 4 colunas de grandes, 2 de pequenas
  // (gravado como a v71 gravava: um 2º modelo só, em mistura.painel)
  const cols = ['aaaabbb', 'aaaabbb', 'bbbbb', 'bbbbb', 'bbbbb', 'bbbbb', 'a'.repeat(10), 'a'.repeat(10)];
  const t = { id: 't1', nome: 'Central', painel: 'led-nt', modo: 'medida', largura_m: 4, altura_m: 5, mistura: { painel: 'led-nt-50x100', colunas: cols } };
  const g = M.geometriaDaTela(t, idx);
  assert.deepEqual([g.gabinetes, g.mistura.n.a, g.mistura.n.b, g.colunas, g.linhas], [54, 28, 26, 8, 10]);
  const pl = M.planoProjeto(t, NT, M.outrosModelos(t, idx));
  assert.deepEqual(pl.dados.portas.map(p => p.gabinetes), [14, 10, 10, 20]);
  assert.ok(pl.dados.portas.every(p => p.pixels === 2 * 10 * 168 * 168));   // a mesma resolução em cada porta (EDID igual)
  // cada placa entra uma vez, pelo ponto dela (a fileira fina de baixo): a grande de baixo da 1ª coluna é a [0, 9]
  assert.deepEqual(pl.dados.portas[0].caminho, [[0, 9], [0, 7], [0, 5], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [1, 5], [1, 7], [1, 9]]);
  // AC: o circuito é a porta — sobe e desce como o sinal, sejam quais forem as placas (antes o "3 NT 0,5 × 1 por
  // circuito" cortava a coluna no meio: 3 | 8 | 3); 8 pequenas + 6 grandes = 2.490 W, cabe nos 3,5 kW
  assert.deepEqual(pl.energia.circuitos.map(c => c.caminho), pl.dados.portas.map(p => p.caminho));
  assert.equal(pl.energia.circuitos[0].w, 8 * 124.5 + 6 * 249);
  // passando do consumo, divide em colunas inteiras (1,5 kW: cada coluna da porta 1 é um circuito — uma sobe, a outra desce)
  const pl15 = M.planoProjeto(Object.assign({}, t, { projeto: { kw_circuito: 1.5 } }), NT, M.outrosModelos(t, idx));
  const p1 = pl15.energia.circuitos.filter(c => c.porta === 1);
  assert.deepEqual(p1.map(c => [...new Set(c.caminho.map(q => q[0]))]), [[0], [1]]);
  assert.deepEqual(p1.map(c => c.gabinetes), [7, 7]);
  assert.equal(pl.energia.w_total, 28 * 124.5 + 26 * 249);
  // a Plenária (NT Flexível 45 × 4 m com 23 colunas de NT 0,5 × 1): 45 portas = 45 circuitos, nenhum corta coluna
  const plen = { id: 'pl', nome: 'Plenária', painel: 'led-nt-flex', modo: 'medida', largura_m: 45, altura_m: 4,
    mistura: { paineis: ['led-nt-50x100'], colunas: Array.from({ length: 90 }, (_, c) => (c < 23 ? 'bbbb' : 'a'.repeat(8))) } };
  const pp = M.planoSala([plen], cat, {}).telas[0].pl;
  assert.equal(pp.energia.circuitos.length, 45);
  assert.deepEqual(pp.energia.circuitos.map(c => c.caminho), pp.dados.portas.map(p => p.caminho));
  assert.ok(pp.energia.circuitos.every(c => c.w <= 3500));
  // sem o 2º modelo no catálogo, a tela volta a ser de um modelo só (8 × 10 NT)
  assert.equal(M.geometriaDaTela(t, M.indexar(cat.filter(c => c.id !== 'led-nt-50x100'))).gabinetes, 80);
  // a placa grande desenhada inteira na folha, com a etiqueta do tamanho dela; no AC, o consumo de cada placa
  const ps = M.planoSala([t], cat, { folhas: 'separadas' }, { procAuto: false });
  assert.deepEqual(ps.telas[0].modelos, ['Absen NT P2.9', 'Absen NT P2.9 · 0,5×1 m']);
  const fs = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, {});
  const sinal = fs.find(f => f.tipo === 'sinal'), ac = fs.find(f => f.tipo === 'ac');
  assert.equal(sinal.prims.filter(p => p.t === 'rect' && p.stroke === '#ffffff').length, 54);
  const tx = f => f.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.equal(tx(sinal).filter(s => s === 'WH-168x336').length, 26);
  assert.equal(tx(sinal).filter(s => s === 'WH-168x168').length, 28);
  assert.equal(tx(ac).filter(s => s === 'W-249').length, 26);
  assert.ok(tx(sinal).includes('Absen NT P2.9 + Absen NT P2.9 · 0,5×1 m'));
});

test('pincel das placas misturadas: a grande junta as pequenas (alinhada a partir do chão), a pequena divide a grande', () => {
  const K = { a: 1, b: 2 }, col = (s, L) => Cab.colunasDaMistura([s], 1, L, K)[0], txt = bs => bs && Cab.textoDaColuna(bs);
  assert.equal(txt(Cab.pintarPlaca(col('aaaaaa', 6), 2, 'b', K, 6)), 'aabaa');
  assert.equal(txt(Cab.pintarPlaca(col('aaaaaa', 6), 3, 'b', K, 6)), 'aabaa');   // na fileira 3, a grande fica 2–3 (pares do chão)
  assert.equal(txt(Cab.pintarPlaca(col('aaaaa', 5), 0, 'b', K, 5)), 'baaa');     // sem par do chão: para baixo
  assert.equal(txt(Cab.pintarPlaca(col('aabaa', 6), 3, 'a', K, 6)), 'aaaaaa');   // a pequena divide a grande
  const igual = col('bbb', 6);
  assert.equal(Cab.pintarPlaca(igual, 0, 'b', K, 6), igual);                    // já era: nada muda
  assert.equal(Cab.pintarPlaca(col('abb', 5), 0, 'b', K, 5), null);              // não cabe (cortaria a grande de baixo)
  assert.equal(txt(Cab.colunaCheia(5, K, 'b')), 'abb');                          // tudo grande: a fileira que sobra vai em cima, pequena
  // coluna que não fecha a altura (a tela mudou de tamanho) volta ao modelo da tela
  assert.equal(txt(col('bb', 6)), 'aaaaaa');
});

test('3 lotes na mesma tela (NT Flexível + NT Reto + NT Quina, 45 × 4 m): cada placa com o modelo dela; tirar um modelo devolve as placas ao da tela', () => {
  const cat = catalogoInicial(), idx = M.indexar(cat);
  const NTF = idx.get('led-nt-flex').painel, NT = idx.get('led-nt').painel, NTQ = idx.get('led-nt-q').painel, NT2 = idx.get('led-nt-50x100').painel;
  assert.deepEqual(Cab.misturaDeModelos([NTF, NT, NTQ]), { u: 0.5, k: [1, 1, 1], px_a: 168 });
  assert.deepEqual(Cab.misturaDeModelos([NTF, NT, NTQ, NT2]).k, [1, 1, 1, 2]);                // até 4 modelos
  assert.equal(Cab.misturaDeModelos([NTF, NT, NTQ, NT2, NT]), null);                           // 5 não
  assert.equal(Cab.misturaDeModelos([NTF, NT, idx.get('led-p39-l1').painel]), null);          // um de outro pixel (P3.9) desliga
  // pontas curvas com o Flexível, o reto no meio com NT Reto e NT Quina
  const C8 = l => l.repeat(8);
  const cols = [...Array(20).fill(C8('a')), ...Array(25).fill(C8('b')), ...Array(24).fill(C8('c')), ...Array(21).fill(C8('a'))];
  const t = { id: 'p1', nome: 'Plenária', painel: 'led-nt-flex', modo: 'medida', largura_m: 45, altura_m: 4, montagem: 'chao', mistura: { paineis: ['led-nt', 'led-nt-q'], colunas: cols } };
  const g = M.geometriaDaTela(t, idx);
  assert.deepEqual([g.gabinetes, g.mistura.n, g.colunas, g.linhas, g.cases], [720, { a: 328, b: 200, c: 192 }, 90, 8, 41 + 25 + 24]);
  const pl = M.planoProjeto(t, NTF, M.outrosModelos(t, idx));
  assert.deepEqual([pl.dados.portas.length, pl.energia.circuitos.length, pl.energia.w_total], [45, 45, 720 * 124.5]);
  assert.ok(pl.dados.portas.every(p => p.gabinetes === 16));
  assert.equal(Cab.modeloDaPlaca(pl, Cab.gabineteEm(pl, 50, 3)), NTQ);
  assert.deepEqual(M.planoSala([t], cat, {}).telas[0].modelos, ['Absen NT P2.9 · Flexível', 'Absen NT P2.9', 'Absen NT P2.9 · Quina']);
  // um modelo que saiu do catálogo desliga a mistura: a tela fica com o dela (90 × 8 Flexível)
  assert.equal(M.geometriaDaTela(t, M.indexar(cat.filter(c => c.id !== 'led-nt-q'))).mistura, undefined);
  // o pincel com 3 modelos e a coluna inteira
  const K = { a: 1, b: 1, c: 1 }, col = s => Cab.colunasDaMistura([s], 1, s.length, K)[0], txt = bs => Cab.textoDaColuna(bs);
  assert.equal(txt(Cab.pintarPlaca(col('aaaa'), 1, 'c', K, 4)), 'acaa');
  assert.equal(txt(Cab.colunaCheia(4, K, 'c')), 'cccc');
  assert.equal(txt(Cab.colunasDaMistura(['abdc'], 1, 4, K)[0]), 'aaaa');                     // letra sem modelo: volta ao da tela
  // tirar o 'b': as placas dele voltam para o da tela e o 'c' vira 'b'
  assert.deepEqual(Cab.tirarModelo(['aabbcc', 'abcabc'], 'b', K), ['aaaabb', 'aabaab']);
  assert.deepEqual(Cab.tirarModelo(['abbc'], 'b', { a: 1, b: 2, c: 1 }), ['aaaaab']);          // a grande vira 2 pequenas
  assert.deepEqual(Cab.tirarModelo(['ab', 'abb'], 'b', { a: 2, b: 1 }), ['', 'aa']);           // não fecha: a coluna volta inteira
  assert.deepEqual(Cab.tirarModelo(['ab'], 'a', K), ['ab']);                                   // o da tela não sai
});

test('racks cheios até as saídas e repartidos por igual: 15 réguas → 8 + 7, 24 → 8 + 8 + 8 (a 10ª régua abre o 2º rack)', () => {
  // a regra: um rack de 9 leva até 9 réguas; passou, abre outro e as réguas se repartem por igual
  const racks = (n, tipo = 'rack-9', escrito) => Cab.dividir(n, Math.ceil(n / Cab.reguasPorRack(escrito, tipo)));
  assert.deepEqual(racks(9), [9]);
  assert.deepEqual(racks(10), [5, 5]);
  assert.deepEqual(racks(15), [8, 7]);
  assert.deepEqual(racks(24), [8, 8, 8]);
  assert.deepEqual(racks(13, 'rack-12'), [7, 6]);
  assert.deepEqual(racks(6, 'rack-5'), [3, 3]);
  assert.deepEqual(racks(8, 'rack-9', 4), [4, 4]);          // "Réguas por rack" escrito no projeto vale…
  assert.deepEqual(racks(20, 'rack-9', 12), [7, 7, 6]);     // …até as saídas do rack
  // a Plenária de 45 × 4 m (NT): 15 réguas → 2 racks (antes 4: 4 + 4 + 4 + 3)
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'p', nome: 'Plenária', painel: 'led-nt-flex', modo: 'medida', largura_m: 45, altura_m: 4 }], cat);
  assert.equal(ps.reguas, 15);
  assert.deepEqual(ps.racks.map(k => k.reguas.length), [8, 7]);
  const ac = Cab.folhasTecnicas(ps, { sala: 'Plenária' }, {}).find(f => f.tipo === 'ac');
  const tx = ac.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.deepEqual(tx.filter(t => /^Rack \d+ · /.test(t)), ['Rack 1 · 9 saídas · 8 réguas', 'Rack 2 · 9 saídas · 7 réguas']);
  assert.ok(tx.includes('8 + 7'));                            // "Réguas por rack" no carimbo
  // a lista: 2 racks de 9 (antes 4) e o rack de 5 do processamento → 2 × 5 + 3 = 13 camlocks
  const r = M.calcularSugestoes([{ id: 'p', nome: 'Plenária', painel: 'led-nt-flex', modo: 'medida', largura_m: 45, altura_m: 4, montagem: 'chao' }], cat, regrasIniciais());
  assert.deepEqual([r.itens.get('rack-9').qtd, r.itens.get('rack-5').qtd, r.itens.get('camlock-150').qtd], [2, 1, 13]);
});

test('folha de lotes: onde, quantos e quais (NT Reto nas pontas, Flexível, Quina no meio), na escala da folha de AC', () => {
  const cat = catalogoInicial();
  const C8 = l => l.repeat(8);
  const cols = [...Array(4).fill(C8('b')), ...Array(7).fill(C8('a')), ...Array(68).fill(C8('c')), ...Array(7).fill(C8('a')), ...Array(4).fill(C8('b'))];
  const t = { id: 'p1', nome: 'Plenária', painel: 'led-nt-flex', modo: 'medida', largura_m: 45, altura_m: 4, montagem: 'chao', mistura: { paineis: ['led-nt', 'led-nt-q'], colunas: cols } };
  const ps = M.planoSala([t], cat, { lotes: '1' });
  const lotes = Cab.lotesDaSala(ps);
  assert.deepEqual(lotes.map(l => [l.chave, l.placas, l.cases, l.m2]), [['led-nt-flex', 112, 14, 28], ['led-nt', 64, 8, 16], ['led-nt-q', 544, 68, 136]]);
  assert.deepEqual(lotes.map(l => Cab.ondeDoLote(l, ps)), ['2–5,5 m (col. 5–11) e 39,5–43 m (col. 80–86)', '0–2 m (col. 1–4) e 43–45 m (col. 87–90)', '5,5–39,5 m (col. 12–79)']);
  assert.deepEqual(lotes.map(l => l.cor), Cab.CORES_LOTE.slice(0, 3));
  // por padrão não entra, nem com 2+ lotes; '1' põe (logo depois do título), mesmo com um lote só
  assert.equal(Cab.temFolhaDeLotes(M.planoSala([t], cat, {})), false);
  assert.deepEqual(Cab.folhasTecnicas(M.planoSala([t], cat, {}), {}, { capa: true }).map(f => f.tipo), ['titulo', 'ac', 'sinal']);
  const fl = Cab.folhasTecnicas(ps, { sala: 'Plenária', os: '34333' }, { capa: true });
  assert.deepEqual(fl.map(f => f.tipo), ['titulo', 'lotes', 'ac', 'sinal']);
  const lt = fl[1], ac = fl[2];
  assert.equal(lt.ref, 'ac');
  assert.ok(lt.escala > 0 && Math.abs(lt.escala - ac.escala) < 1e-9);                   // a mesma escala da de AC
  const tx = f => f.prims.filter(p => p.t === 'text').map(p => p.txt);
  assert.ok(tx(lt).includes('1/3') && tx(ac).includes('2/3'));
  assert.ok(tx(lt).includes('45 m — 15.120 px') && tx(lt).includes('4 m — 1.344 px'));     // as cotas como no editor
  assert.ok(tx(lt).includes('544') && tx(lt).includes('Total'));                         // a tabela
  assert.ok(tx(lt).includes('112 + 64 + 544') && tx(lt).includes('14 + 8 + 68'));       // carimbo: placas e cases por lote
  assert.ok(lt.alvos.some(a => a.chave === 'tela:p1') && lt.alvos.some(a => a.chave === 'tabela'));
  assert.equal(lt.prims.flatMap(p => Object.values(p)).filter(v => typeof v === 'number' && !Number.isFinite(v)).length, 0);
  const ps0 = M.planoSala([t], cat, { lotes: '0' });
  assert.equal(Cab.temFolhaDeLotes(ps0), false);
  assert.deepEqual(Cab.folhasTecnicas(ps0, {}, { capa: true }).map(f => f.tipo), ['titulo', 'ac', 'sinal']);
  const so = { id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 };
  assert.equal(Cab.temFolhaDeLotes(M.planoSala([so], cat, {})), false);                 // um lote só: não entra
  const ps1 = M.planoSala([so], cat, { lotes: '1', folhas: 'separadas' });
  assert.equal(Cab.ondeDoLote(Cab.lotesDaSala(ps1)[0], ps1), 'a tela inteira');
  assert.deepEqual(Cab.folhasTecnicas(ps1, {}, {}).map(f => f.tipo), ['lotes', 'ac', 'sinal']);
  // o zoom da folha de AC vale para a de lotes; sem a de AC, a escala é a da de Sinal
  const psZ = M.planoSala([t], cat, { lotes: '1', layout: { ac: { zoom: 0.6 } } });
  const [lz, az] = Cab.folhasTecnicas(psZ, {}, {});
  assert.ok(Math.abs(lz.escala - az.escala) < 1e-9 && lz.escala < lt.escala);
  const psS = M.planoSala([t], cat, { lotes: '1', ocultas: ['ac'] });
  const fS = Cab.folhasTecnicas(psS, {}, {});
  assert.deepEqual(fS.map(f => f.tipo), ['lotes', 'sinal']);
  assert.equal(fS[0].ref, 'sinal');
  assert.ok(Math.abs(fS[0].escala - fS[1].escala) < 1e-9);
});

test('ordem das folhas: a escolhida manda; folha nova entra depois da que vinha antes dela; a lista anda inteira', () => {
  assert.deepEqual(Cab.ordenarChaves(['titulo', 'lotes', 'ac', 'sinal'], null), ['titulo', 'lotes', 'ac', 'sinal']);
  assert.deepEqual(Cab.ordenarChaves(['titulo', 'lotes', 'ac', 'sinal'], ['sinal', 'titulo', 'ac', 'lotes']), ['sinal', 'titulo', 'ac', 'lotes']);
  // 'x:n' é nova (não estava na ordem): fica logo depois da 'ac', onde nasceu
  assert.deepEqual(Cab.ordenarChaves(['titulo', 'ac', 'x:n', 'sinal'], ['sinal', 'ac', 'titulo']), ['sinal', 'ac', 'x:n', 'titulo']);
  // chave da ordem que não existe mais (folha excluída) é ignorada; nova no começo vai para o começo
  assert.deepEqual(Cab.ordenarChaves(['x:a', 'ac', 'sinal'], ['sumiu', 'sinal', 'ac']), ['x:a', 'sinal', 'ac']);
  const cat = catalogoInicial();
  const telas = [{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }];
  const dados = { telasTxt: 'Central', info: [], grupos: [{ nome: 'Energia', itens: Array.from({ length: 200 }, (_, i) => ({ qtd: 1, nome: 'Item ' + i, obs: '' })) }], carimbo: [[['Itens', '200']], [['Ida', '—']], [['Volta', '—']]], ass: ['', '', ''] };
  const cfg = { folhas: 'separadas', lotes: '1', extras: [{ id: 'b', tipo: 'branco', depois: 'ac' }], ordem: ['titulo', 'lista', 'sinal', 'lotes', 'ac'] };
  const ps = M.planoSala(telas, cat, cfg);
  assert.deepEqual(Cab.ordemDasFolhas(ps, { capa: true, lista: true }), ['titulo', 'lista', 'sinal', 'lotes', 'ac', 'x:b']);
  const fl = Cab.folhasTecnicas(ps, {}, { capa: true, lista: dados });
  const nl = fl.filter(f => f.tipo === 'lista').length;
  assert.ok(nl >= 2);
  assert.deepEqual(fl.map(f => f.tipo), ['titulo', ...Array(nl).fill('lista'), 'sinal', 'lotes', 'ac', 'x:b']);
  // numeração corrida na ordem escolhida (o título não conta; cada página da lista conta)
  const num = f => f.prims.filter(p => p.t === 'text' && /^\d+\/\d+$/.test(p.txt)).map(p => p.txt)[0];
  const tot = nl + 4;
  assert.deepEqual(fl.slice(1).map(num), Array.from({ length: tot }, (_, i) => `${i + 1}/${tot}`));
  // a de lotes, fora da posição padrão, continua na escala da de AC
  const lt = fl.find(f => f.tipo === 'lotes'), ac = fl.find(f => f.tipo === 'ac');
  assert.ok(Math.abs(lt.escala - ac.escala) < 1e-9);
  // sem projeto.ordem: título, lotes, AC (+ a acrescentada depois dela), Sinal e a lista no fim
  assert.deepEqual(Cab.ordemDasFolhas(M.planoSala(telas, cat, Object.assign({}, cfg, { ordem: undefined })), { capa: true, lista: true }), ['titulo', 'lotes', 'ac', 'x:b', 'sinal', 'lista']);
});

test('lista no PDF do projeto: observação curta numa linha; comprida em duas linhas menores (e "…" se ainda sobrar)', () => {
  const cat = catalogoInicial();
  const ps = M.planoSala([{ id: 'c', nome: 'Central', painel: 'led-v10', modo: 'medida', largura_m: 6, altura_m: 3 }], cat, {});
  const linhasObs = (o, formato) => {
    const dados = { telasTxt: '', info: [], grupos: [{ nome: 'Estrutura', itens: [{ qtd: 1, nome: 'Item', obs: o }] }], carimbo: [[['Itens', '1']], [['Ida', '—']], [['Volta', '—']]], ass: ['', '', ''] };
    const [fl] = Cab.folhasListaMaterial(ps, {}, dados, { formato });
    const x0 = fl.prims.find(p => p.t === 'text' && p.txt === 'Obs.').x, fim = fl.area.x + fl.area.w / 2;  // a 1ª coluna de itens termina antes do meio
    const ls = fl.prims.filter(p => p.t === 'text' && p.color === '#4b5563' && !/ por$/.test(p.txt));   // (sem as assinaturas)
    assert.ok(ls.every(p => p.x >= x0 && p.x + Cab.larguraTexto(p.txt, p.size) <= fim));            // não passa da coluna
    return ls.map(p => p.txt);
  };
  for (const formato of ['a3', 'a4']) {
    assert.deepEqual(linhasObs('ok', formato), ['ok']);
    assert.equal(linhasObs('faltam 6,  chegam amanhã', formato).join(' '), 'faltam 6, chegam amanhã');  // inteira
    const media = 'faltam 10 cases, chegam amanhã de manhã com o caminhão';
    assert.deepEqual(linhasObs(media, formato).join(' '), media);                                 // 2 linhas, inteira
    assert.equal(linhasObs(media, formato).length, 2);
    const longa = media + ' da locadora, junto com os racks, as réguas e as prolongas que faltaram';
    const ls = linhasObs(longa, formato);
    assert.equal(ls.length, 2);
    assert.ok(ls[1].endsWith('…') && longa.startsWith(ls[0] + ' ' + ls[1].slice(0, -1)));
  }
});

test('limite por cabo também na tela sem desenho (m² / nº de gabinetes): padrão 3 kW, e o digitado na sala vale', () => {
  const cat = catalogoInicial();
  const t = { id: 'e1', nome: 'Estimada', painel: 'led-v10', modo: 'gabinetes', gabinetes: 40, montagem: 'chao' };
  // 40 V10 × 135 W = 5,4 kW: até 3 kW cabem 22 por cabo → 2 circuitos
  assert.equal(M.planoSala([t], cat, {}).circuitos, 2);
  // com 6 kW digitados na sala, 44 por cabo → 1 circuito (antes a tela sem desenho ignorava o limite da sala)
  assert.equal(M.planoSala([Object.assign({}, t, { projeto: { kw_circuito: 6 } })], cat, {}).circuitos, 1);
  // 1,5 kW → 11 por cabo → 4 circuitos
  assert.equal(M.planoSala([Object.assign({}, t, { projeto: { kw_circuito: 1.5 } })], cat, {}).circuitos, 4);
});
