import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { atividadeDoAgy, traduzir } from '../../mod/gemini/logica.ts';
import type { Mapa } from '../../mod/hooks/moradores.ts';
import { CONTA_CLAUDE } from '../src/config.js';
import { Gasto } from '../src/gasto.js';
import { brainDoAgy, ConversasGemini, lerTranscriptAgy, pedidoDoUsuario, tituloDaAnotacao, transcriptDoAgy } from '../src/gemini.js';
import { CHAVE_AGY, hooksDoAgy } from '../src/gemini-hooks.js';
import { Moradores } from '../src/moradores.js';
import { contaDoArquivo } from '../src/perfil.js';
import { resumoDe, type Project } from '../src/world.js';
import { projeto } from './util.js';

const ID = '11111111-2222-3333-4444-555555555555';
const PROVISORIO = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const VERA = '99999999-8888-7777-6666-555555555555';
const MAPA: Mapa = {
  atualizadoEm: '2026-11-30T18:00:00.000Z',
  moradores: { Vera: { sessao: VERA, projeto: 'exemplo', pasta: '/tmp/exemplo', titulo: 'Arrumar a praça', estado: 'trabalhando', conversa: null } },
};
const base = { conversationId: ID, workspacePaths: ['/tmp/exemplo'] };
/** O que a regra 3 deixa ir à vila: ids, cwd, evento, categoria, ids citados e o id provisório do terminal. */
const PERMITIDOS = new Set(['session_id', 'cwd', 'hook_event_name', 'terminal', 'citados', 'atividade']);

describe('hook do agy: eventos traduzidos para a vila (GM-1, 30/11/2026)', () => {
  it('início manda o id provisório herdado, ou vazio (a vila liga pela pasta); id inválido não vai', () => {
    assert.deepEqual(traduzir({ ...base, hookEventName: 'SessionStart' }, { terminal: PROVISORIO }).corpo, {
      session_id: ID,
      cwd: '/tmp/exemplo',
      hook_event_name: 'SessionStart',
      terminal: PROVISORIO,
    });
    assert.equal(traduzir({ ...base, hookEventName: 'SessionStart' }).corpo?.terminal, '');
    assert.equal(traduzir({ ...base, hookEventName: 'SessionStart' }, { terminal: 'x; rm' }).corpo?.terminal, '');
    assert.equal(traduzir({ hookEventName: 'SessionStart', conversationId: 'nao-e-id' }).corpo, undefined);
  });

  it('PreToolUse e Stop respondem sempre decision allow (fluxo normal de permissão), mesmo sem id', () => {
    assert.deepEqual(traduzir({ hookEventName: 'PreToolUse' }).resposta, { decision: 'allow' });
    assert.deepEqual(traduzir({ ...base, hookEventName: 'Stop' }).resposta, { decision: 'allow' });
    assert.deepEqual(traduzir({ ...base, hookEventName: 'PostToolUse' }).resposta, {});
  });

  it('ferramenta vira só a categoria; ask_permission vira pedido de permissão', () => {
    assert.equal(traduzir({ ...base, hookEventName: 'PreToolUse', toolCall: { name: 'run_command' } }).corpo?.atividade, 'rodar');
    assert.equal(atividadeDoAgy('view_file'), 'ler');
    assert.equal(atividadeDoAgy('replace_file_content'), 'editar');
    assert.equal(atividadeDoAgy('search_web'), 'web');
    assert.equal(atividadeDoAgy('invoke_subagent'), 'agente');
    assert.equal(atividadeDoAgy('generate_image'), undefined);
    assert.equal(traduzir({ ...base, hookEventName: 'PreToolUse', toolCall: { name: 'ask_permission' } }).corpo?.hook_event_name, 'PermissionRequest');
  });

  it('prompt novo vira UserPromptSubmit com os ids citados e o contexto do citado; o mesmo prompt de novo não', () => {
    const t = traduzir(
      { ...base, hookEventName: 'PreInvocation', lastUserInput: 'pergunta pra @Vera o segredo 123' },
      { marca: 'm1', marcaAnterior: 'm0', mapa: MAPA, mapaPath: '/tmp/moradores.json' },
    );
    assert.equal(t.corpo?.hook_event_name, 'UserPromptSubmit');
    assert.deepEqual(t.corpo?.citados, [VERA]);
    assert.equal(t.marcaDoPrompt, 'm1');
    assert.match(JSON.stringify(t.resposta), /@Vera/);
    const repetido = traduzir({ ...base, hookEventName: 'PreInvocation', lastUserInput: 'pergunta pra @Vera' }, { marca: 'm1', marcaAnterior: 'm1', mapa: MAPA });
    assert.equal(repetido.corpo?.hook_event_name, 'PostToolUse');
    assert.equal(repetido.marcaDoPrompt, undefined);
  });

  it('regra 3: nenhum corpo leva texto do prompt, nome digitado ou nome de ferramenta', () => {
    const eventos = [
      traduzir({ ...base, hookEventName: 'SessionStart' }, { terminal: PROVISORIO }),
      traduzir({ ...base, hookEventName: 'PreInvocation', lastUserInput: 'segredo 123 @Vera' }, { marca: 'a', mapa: MAPA, mapaPath: '/tmp/m.json' }),
      traduzir({ ...base, hookEventName: 'PreToolUse', toolCall: { name: 'run_command' } }),
      traduzir({ ...base, hookEventName: 'PostToolUse' }),
      traduzir({ ...base, hookEventName: 'Stop', fullyIdle: true }),
    ];
    for (const { corpo } of eventos) {
      assert.ok(corpo);
      for (const k of Object.keys(corpo)) assert.ok(PERMITIDOS.has(k), k);
      const texto = JSON.stringify(corpo);
      for (const proibido of ['segredo', 'Vera', 'run_command']) assert.ok(!texto.includes(proibido), proibido);
    }
  });

  it('a pasta é a do projeto que a vila passou, mesmo com as pastas do --add-dir antes dela na lista do agy', () => {
    const e = { conversationId: ID, workspacePaths: ['/h/.claude/dev-valley', '/h/.claude/projects', '/proj/app'], hookEventName: 'PostToolUse' };
    assert.equal(traduzir(e, { pasta: '/proj/app' }).corpo?.cwd, '/proj/app');
    assert.equal(traduzir(e).corpo?.cwd, '/h/.claude/dev-valley', 'sem a vila: a primeira, como antes');
    assert.equal(traduzir(e, { pasta: '/outra' }).corpo?.cwd, '/h/.claude/dev-valley', 'pasta que o agy não lista não vale');
  });

  it('Stop com trabalho em segundo plano (fullyIdle falso) não avisa parada', () => {
    assert.equal(traduzir({ ...base, hookEventName: 'Stop', fullyIdle: false }).corpo, undefined);
  });
});

describe('hooks.json do agy: só a entrada da vila (regra 4)', () => {
  it('põe e tira a entrada dev-valley sem tocar nos hooks do usuário', () => {
    const doUsuario = { 'meu-lint': { PostToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: './lint.sh' }] }] } };
    const posto = hooksDoAgy(doUsuario, '/node hook.ts');
    assert.deepEqual(posto['meu-lint'], doUsuario['meu-lint']);
    const nosso = posto[CHAVE_AGY] as Record<string, unknown>;
    assert.deepEqual(Object.keys(nosso).sort(), ['PostToolUse', 'PreInvocation', 'PreToolUse', 'SessionStart', 'Stop']);
    assert.deepEqual(nosso.PreToolUse, [{ matcher: '*', hooks: [{ type: 'command', command: '/node hook.ts', timeout: 5 }] }]);
    assert.deepEqual(hooksDoAgy(posto, null), doUsuario);
    assert.deepEqual(hooksDoAgy(null, null), {});
  });
});

describe('Moradores.trocarId: o morador Gemini não muda de nome quando o terminal ganha o id da conversa', () => {
  it('nome e título passam ao id novo', async () => {
    const m = new Moradores();
    const nome = await m.claim(PROVISORIO);
    await m.renomear(PROVISORIO, 'Estudo do agy');
    await m.trocarId(PROVISORIO, ID);
    assert.equal(await m.claim(ID), nome);
  });
});

// ---------------- fase 3: a vila lê as conversas do agy do disco ----------------

const passo = (o: object) => JSON.stringify(o) + '\n';
const TRANSCRIPT =
  passo({ step_index: 0, type: 'USER_INPUT', source: 'USER_EXPLICIT', created_at: '2026-11-30T21:00:00Z', content: '<USER_REQUEST>\nquanto  gastei no mês?\n</USER_REQUEST>\n<ADDITIONAL_METADATA>hora</ADDITIONAL_METADATA>' }) +
  passo({ step_index: 1, type: 'PLANNER_RESPONSE', source: 'MODEL', created_at: '2026-11-30T21:00:05Z', model: 'gemini-x', input_tokens: 100, cache_read_tokens: 900, output_tokens: 50, content: 'r' }) +
  passo({ step_index: 2, type: 'PLANNER_RESPONSE', source: 'MODEL', created_at: '2026-11-30T22:00:05Z', model: 'gemini-y', input_tokens: 200, cache_read_tokens: 1000, output_tokens: 10, content: 'r' }) +
  '{"step_index":3,"type":"PLAN';

/** Uma pasta `~/.gemini` de mentira com as conversas dadas: id → transcript, título e se está no `last_conversations`. */
async function gemini(conversas: Record<string, { transcript?: string; titulo?: string }>, ultimas: Record<string, string> = {}) {
  const arquivos: Record<string, string> = { 'antigravity-cli/cache/last_conversations.json': JSON.stringify(ultimas) };
  for (const [id, c] of Object.entries(conversas)) {
    if (c.transcript !== undefined) arquivos[`antigravity-cli/brain/${id}/.system_generated/logs/transcript.jsonl`] = c.transcript;
    if (c.titulo) arquivos[`antigravity-cli/annotations/${id}.pbtxt`] = `title:${JSON.stringify(c.titulo)}\n`;
  }
  return projeto(arquivos);
}

describe('conversas do agy lidas do disco (GM-1 fase 3, 30/11/2026)', () => {
  it('transcript: pedido sem a moldura do agy, último modelo e contexto (entrada + cache lido); linha pela metade não quebra', () => {
    assert.equal(pedidoDoUsuario('<USER_REQUEST>\n  oi\n tudo bem </USER_REQUEST><ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>'), 'oi tudo bem');
    assert.deepEqual(lerTranscriptAgy(TRANSCRIPT), { primeiroPedido: 'quanto gastei no mês?', model: 'gemini-y', contextTokens: 1200 });
    assert.equal(tituloDaAnotacao('title:"Nome de \\"Morador\\""\n'), 'Nome de "Morador"');
    assert.equal(tituloDaAnotacao('outra:1'), null);
  });

  it('lista as do cadastro e as do last_conversations com transcript, com título da anotação ou do primeiro pedido', async () => {
    const A = '00000000-0000-0000-0000-00000000000a';
    const B = '00000000-0000-0000-0000-00000000000b';
    const C = '00000000-0000-0000-0000-00000000000c';
    const dir = await gemini({ [A]: { transcript: TRANSCRIPT, titulo: 'Gastos do mês' }, [B]: { transcript: TRANSCRIPT }, [C]: {} }, { '/proj/b': B });
    const c = new ConversasGemini(path.join(await projeto(), 'cadastro.json'));
    await c.registrar(A, '/proj/a');
    await c.registrar(C, '/proj/c');
    await c.registrar('nao-e-id', '/x');
    await c.registrar(A, 'relativo');
    const lista = await c.listar(dir, 14);
    assert.deepEqual(lista.map((s) => [s.id, s.cwd, s.title, s.model]).sort(), [
      [A, '/proj/a', 'Gastos do mês', 'gemini-y'],
      [B, '/proj/b', 'quanto gastei no mês?', 'gemini-y'],
    ]);
    assert.equal(lista.find((s) => s.id === A)!.file, transcriptDoAgy(dir, A));
    assert.equal(await c.pastaDe(B, dir), '/proj/b');
    assert.equal(await c.pastaDe(C, dir), '/proj/c');
  });

  it('o transcript do agy é da conta Gemini (retomar abre o agy)', () => {
    const g = { nome: 'Gemini', provedor: 'gemini' as const, configDir: '/x/gemini', roots: ['/x/pessoais'], finalidade: 'pessoal' as const };
    const cfg = { contas: [CONTA_CLAUDE, g] };
    assert.equal(contaDoArquivo(transcriptDoAgy('/x/gemini', ID), cfg), g);
    assert.equal(contaDoArquivo('/x/gemini/projects/app/1.jsonl', cfg), null);
  });

  it('apagar: sessão do Claude Code não chama o agy; a do agy sai do cadastro', async () => {
    const dir = await gemini({ [ID]: { transcript: TRANSCRIPT } });
    const cadastro = path.join(await projeto(), 'cadastro.json');
    const c = new ConversasGemini(cadastro);
    await c.registrar(ID, '/proj/a');
    await c.apagar(VERA, dir, '/nao/existe/agy');
    await c.apagar(ID, dir, null);
    assert.deepEqual(JSON.parse(await fs.readFile(cadastro, 'utf8')), {});
  });

  it('moinho: o Gemini em lista própria, peso pelos tokens do agy e projeto pela pasta do cadastro', async () => {
    const repo = await projeto();
    const dir = await gemini({ [ID]: { transcript: TRANSCRIPT } });
    const g = { nome: 'Gemini', provedor: 'gemini' as const, configDir: dir, roots: [], finalidade: 'pessoal' as const };
    const dirs = () => [{ dir: brainDoAgy(dir), conta: resumoDe(g), pastaDe: async () => repo }];
    const gasto = new Gasto({ contas: [CONTA_CLAUDE, g] }, () => [{ id: 'r', name: 'repo', path: repo } as Project], path.join(await projeto(), 'g.json'), dirs);
    const v = await gasto.resumo(null, Date.parse('2026-12-01T00:00:00Z'));
    // passo 1: 100 + 50 + 900/10 = 240; passo 2: 200 + 10 + 1000/10 = 310
    assert.deepEqual(v.contas.map((c) => [c.conta.nome, c.conta.provedor, c.total, c.projetos[0]?.nome, c.projetos[0]?.sessoes]), [
      ['Gemini', 'gemini', 550, 'repo', [{ id: ID, peso: 550 }]],
    ]);
  });
});
