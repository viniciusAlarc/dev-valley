import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { linhasDaCota, linhasDosLimites, textoDoCredito } from '../src/ui/limites-texto.js';

describe('canto inferior esquerdo: limites (09/11/2026; só limites, profissional e pessoal, 30/11/2026)', () => {
  test('limites do Claude viram 5h e 7d nos chips', () => {
    const usage = {
      updatedAt: 0,
      rows: [
        { kind: 'five_hour', group: '', label: 'Sessão atual', percent: 30.4, severity: 'normal', resetsAt: null },
        { kind: 'seven_day', group: '', label: 'Semana', percent: 91, severity: 'critical', resetsAt: null },
      ],
    } as any;
    assert.deepEqual(linhasDosLimites(usage).map((l) => [l.curto, l.percent, l.sev]), [['5h', 30, 'normal'], ['7d', 91, 'critical']]);
    assert.deepEqual(linhasDosLimites(null), []);
  });

  test('cota do agy: 5h e semana, mesmos limiares do Claude; grupo sem uso diz "sem uso"', () => {
    const agora = new Date('2026-11-30T20:00:00');
    const l = linhasDaCota(
      [
        { janela: '5h', usado: 76.4, renovaEm: '2026-11-30T23:00:00' },
        { janela: 'semana', usado: 3, renovaEm: null },
      ],
      agora,
    );
    assert.deepEqual(l.map((x) => [x.curto, x.percent, x.sev]), [['5h', 76, 'warning'], ['7d', 3, 'normal']]);
    assert.match(l[0]!.detalhe, /^volta às /);
    assert.equal(l[1]!.detalhe, 'sem uso');
  });

  test('crédito da DeepSeek em dinheiro, não em porcentagem', () => {
    assert.equal(textoDoCredito('USD', 4.3), 'US$ 4,30');
    assert.equal(textoDoCredito('CNY', 12), '¥ 12,00');
  });
});
