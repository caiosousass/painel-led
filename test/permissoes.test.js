// Quem pode o quê — o app e o banco usam esta mesma tabela.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/permissoes.js';

test('admin pode tudo, inclusive a equipe', () => {
  const admin = { papel: 'admin' };
  assert.equal(P.podeEditar(admin, 'regras'), true);
  assert.equal(P.podeAbrir(admin, 'equipe'), true);
  assert.equal(P.podeGravar(admin, 'catalogo'), true);
  assert.equal(P.ehAdmin({ papel: 'supervisor' }), true); // nome antigo
});

test('membro só faz o que o admin marcou', () => {
  const ze = { papel: 'membro', permissoes: { listas: 'ver', separacao: 'editar', retorno: 'editar', estoque: 'nao', regras: 'ver' } };
  assert.equal(P.podeVer(ze, 'listas'), true);
  assert.equal(P.podeEditar(ze, 'listas'), false);
  assert.equal(P.podeEditar(ze, 'separacao'), true);
  assert.equal(P.podeAbrir(ze, 'lista'), true);     // abre a lista para chegar na separação
  assert.equal(P.podeAbrir(ze, 'estoque'), false);
  assert.equal(P.podeAbrir(ze, 'equipe'), false);
  assert.equal(P.podeAbrir(ze, 'inicio'), false);   // não marcado = sem acesso
  assert.equal(P.telaInicial(ze), 'listas');
  // gravação: separação grava linhas; não grava catálogo nem regras
  assert.equal(P.podeGravar(ze, 'linhas'), true);
  assert.equal(P.podeGravar(ze, 'catalogo'), false);
  assert.equal(P.podeGravar(ze, 'regras'), false);
  assert.equal(P.podeGravar(ze, 'movimentos'), true); // fechar retorno tira do inventário o que faltou
  assert.equal(P.podeGravar(ze, 'atividade'), true);
});

test('nível inválido para o módulo vira "sem acesso"; sem configuração vale o modelo de técnico', () => {
  assert.equal(P.nivel({ papel: 'membro', permissoes: { inicio: 'editar' } }, 'inicio'), 'nao'); // início só tem "ver"
  const novo = { papel: 'membro', permissoes: {} };
  assert.deepEqual(P.permissoesDe(novo), P.PERFIS.tecnico.permissoes);
  assert.equal(P.podeAbrir(null, 'listas'), false);
});

test('os modelos prontos só usam níveis válidos', () => {
  for (const perfil of Object.values(P.PERFIS)) {
    for (const [k, , , niveis] of P.MODULOS) assert.ok(niveis.includes(perfil.permissoes[k]), perfil.nome + ' / ' + k);
  }
});

test('o banco (supabase-led.sql) usa o mesmo modelo de técnico e as mesmas tabelas que o app', async () => {
  const fs = await import('node:fs');
  const sql = fs.readFileSync(new URL('../supabase-led.sql', import.meta.url), 'utf8');
  const json = JSON.parse(sql.match(/'(\{"inicio"[^']+\})'::jsonb/)[1]);
  assert.deepEqual(json, P.PERFIS.tecnico.permissoes);
  for (const [tabela, modulos] of Object.entries(P.GRAVA)) {
    const linha = sql.split('\n').find(l => l.includes(`when '${tabela}'`));
    assert.ok(linha, 'falta a tabela ' + tabela + ' no SQL');
    for (const m of modulos) assert.ok(linha.includes(`led_pode('${m}')`), `${tabela}: falta ${m} no SQL`);
  }
});

test('equipe da produção: ativos, sem administrador, com editar em Manutenção ou Bancada; mantém o "desde"', () => {
  const membros = [
    { nome: 'Caio', papel: 'admin' },
    { nome: 'Zé', papel: 'membro', permissoes: P.PERFIS.tecnico.permissoes },
    { nome: 'Ana', papel: 'membro', permissoes: P.PERFIS.separacao.permissoes },
    { nome: 'Lia', papel: 'membro', permissoes: P.PERFIS.consulta.permissoes },          // só vê: não é cobrada
    { nome: 'Rui', papel: 'membro', permissoes: P.PERFIS.tecnico.permissoes, ativo: false }
  ];
  const p1 = P.equipeProducao(membros, null, '2026-12-09');
  assert.deepEqual(p1, [{ nome: 'Ana', desde: '2026-12-09' }, { nome: 'Zé', desde: '2026-12-09' }]);
  assert.equal(P.equipeProducao(membros, { pessoas: p1 }, '2026-12-20'), null);          // nada mudou
  const p2 = P.equipeProducao(membros.concat([{ nome: 'Bia', papel: 'membro', permissoes: {} }]), { pessoas: p1 }, '2026-12-20');  // sem nada configurado = técnico
  assert.deepEqual(p2, [{ nome: 'Ana', desde: '2026-12-09' }, { nome: 'Bia', desde: '2026-12-20' }, { nome: 'Zé', desde: '2026-12-09' }]);
});

test('chat: todo mundo da equipe grava; no banco, ninguém edita mensagem (só cria)', async () => {
  assert.equal(P.podeGravar({ papel: 'membro', permissoes: P.PERFIS.consulta.permissoes }, 'chat'), true);
  assert.equal(P.podeGravar(null, 'chat'), false);
  const fs = await import('node:fs');
  const sql = fs.readFileSync(new URL('../supabase-led.sql', import.meta.url), 'utf8');
  assert.ok(sql.split('\n').some(l => l.includes("when 'chat'") && l.includes('led_membro()')), 'falta o chat no led_pode_gravar');
  assert.ok(/tabela not in \('atividade', 'chat'\)/.test(sql), 'mensagem do chat não pode ser editada no banco');
  const eq = P.equipeChat([{ user_id: 'b', nome: 'Bia', ativo: true }, { user_id: 'a', nome: 'Ana', papel: 'admin' }, { user_id: 'x', nome: 'Xu', ativo: false }], null);
  assert.deepEqual(eq, [{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Bia' }]);
  assert.equal(P.equipeChat([{ user_id: 'a', nome: 'Ana' }], { pessoas: [{ id: 'a', nome: 'Ana' }] }), null);
});
