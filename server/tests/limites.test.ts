import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Conta } from '../src/config.js';
import { chaveDaDeepSeek, Limites, lerSaldoDeepSeek, lerUsageDoAgy } from '../src/limites.js';
import { subir } from './servidor.js';
import { projeto } from './util.js';

// Formato do `agy -p /usage --output-format json` visto em 30/11/2026 (só o que a vila lê).
const USAGE = {
  command: {
    data: {
      groups: [
        {
          name: 'Gemini Models',
          buckets: [
            { window: 'weekly', remaining_fraction: 0.97, reset_time: '2026-12-07T21:03:36Z' },
            { window: '5h', remaining_fraction: 0.25, reset_time: '2026-12-01T02:03:36Z' },
          ],
        },
        {
          name: 'Claude and GPT models',
          buckets: [
            { window: 'weekly', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
            { window: '5h', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
          ],
        },
      ],
    },
  },
};

const gemini: Conta = { nome: 'Gemini', provedor: 'gemini', configDir: '/x/gemini', roots: [], finalidade: 'pessoal' };

describe('limites das contas além do Claude (30/11/2026)', () => {
  it('cota do agy: dois grupos (Gemini; Claude AGY, nome de 01/12/2026), 5h antes da semana, usado = 1 − restante, 1970 = sem uso', () => {
    const g = lerUsageDoAgy(USAGE);
    assert.deepEqual(g.map((x) => x.nome), ['Gemini', 'Claude AGY']);
    assert.deepEqual(g[0]!.janelas.map((j) => [j.janela, Math.round(j.usado), j.renovaEm]), [
      ['5h', 75, '2026-12-01T02:03:36.000Z'],
      ['semana', 3, '2026-12-07T21:03:36.000Z'],
    ]);
    assert.deepEqual(g[1]!.janelas.map((j) => [j.usado, j.renovaEm]), [[0, null], [0, null]]);
    assert.deepEqual(lerUsageDoAgy({ response: 'texto' }), []);
  });

  it('saldo da DeepSeek: o em dólar; sem saldo, null', () => {
    const r = { balance_infos: [{ currency: 'CNY', total_balance: '30.00' }, { currency: 'USD', total_balance: '4.30' }] };
    assert.deepEqual(lerSaldoDeepSeek(r), { moeda: 'USD', total: 4.3 });
    assert.equal(lerSaldoDeepSeek({ balance_infos: [] }), null);
  });

  it('chave: só de conta que fala com a DeepSeek, nunca a de exemplo', async () => {
    const env = (e: object) => ({ 'settings.json': JSON.stringify({ env: e }) });
    assert.equal(chaveDaDeepSeek(await projeto(env({ ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic', ANTHROPIC_AUTH_TOKEN: 'sk-1' }))), 'sk-1');
    assert.equal(chaveDaDeepSeek(await projeto(env({ ANTHROPIC_BASE_URL: 'https://outra.com', ANTHROPIC_AUTH_TOKEN: 'sk-1' }))), null);
    assert.equal(chaveDaDeepSeek(await projeto(env({ ANTHROPIC_BASE_URL: 'https://api.deepseek.com', ANTHROPIC_AUTH_TOKEN: 'COLE_AQUI' }))), null);
    assert.equal(chaveDaDeepSeek(await projeto()), null);
  });

  it('lê uma vez por janela de validade; agy que falha mantém a leitura anterior; sem conta Gemini, não roda o agy', async () => {
    let chamadas = 0;
    let falhar = false;
    const executar = async () => {
      chamadas++;
      if (falhar) throw new Error('agy ocupado');
      return JSON.stringify(USAGE);
    };
    const l = new Limites({ contas: [gemini] }, () => '/bin/agy', executar, (async () => new Response('{}')) as typeof fetch);
    const t0 = 1_000_000;
    assert.equal((await l.ler(t0)).gemini?.grupos.length, 2);
    await l.ler(t0 + 60_000);
    assert.equal(chamadas, 1, 'dentro de 3 min, sem nova leitura');
    falhar = true;
    assert.equal((await l.ler(t0 + 4 * 60_000)).gemini?.grupos.length, 2, 'falhou: fica a anterior');
    let rodou = false;
    const semGemini = new Limites({ contas: [] }, () => '/bin/agy', async () => ((rodou = true), '{}'));
    assert.deepEqual(await semGemini.ler(), { gemini: null, deepseek: [] });
    assert.equal(rodou, false);
  });

  it('crédito: manda a chave só à API da DeepSeek e devolve só nome, moeda e total', async () => {
    const dir = await projeto({ 'settings.json': JSON.stringify({ env: { ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic', ANTHROPIC_AUTH_TOKEN: 'sk-segredo' } }) });
    const conta: Conta = { nome: 'DeepSeek', provedor: 'deepseek', configDir: dir, roots: [], finalidade: 'trabalho' };
    const urls: string[] = [];
    const buscar = (async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ balance_infos: [{ currency: 'USD', total_balance: '4.30' }] }));
    }) as unknown as typeof fetch;
    const v = await new Limites({ contas: [conta] }, () => null, async () => '{}', buscar).ler();
    assert.deepEqual(urls, ['https://api.deepseek.com/user/balance']);
    assert.deepEqual(v.deepseek, [{ conta: 'DeepSeek', moeda: 'USD', total: 4.3 }]);
    assert.ok(!JSON.stringify(v).includes('sk-segredo'), 'a chave nunca sai do servidor (G13)');
  });

  it('rota GET /api/limites devolve a leitura', async () => {
    const valor = { gemini: null, deepseek: [{ conta: 'DeepSeek', moeda: 'USD', total: 1 }] };
    const s = await subir({}, { limites: { ler: async () => valor } });
    assert.deepEqual(await (await s.get('/api/limites')).json(), valor);
  });
});
