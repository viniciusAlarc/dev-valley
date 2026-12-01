import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { activityOf, type Session } from '../src/api.js';

const sessao = (live: boolean, status: Session['status']) => ({ live, status }) as unknown as Session;

// Bug dos "..." eternos (01/12/2026): depois de reiniciar o servidor, terminal aberto chega sem estado de hook.
describe('activityOf', () => {
  test('viva sem estado de hook conta como parada, sem balão', () => {
    assert.equal(activityOf(sessao(true, null)), 'idle');
  });
  test('o estado do hook manda quando existe', () => {
    assert.equal(activityOf(sessao(true, 'working')), 'working');
    assert.equal(activityOf(sessao(true, 'permission')), 'permission');
    assert.equal(activityOf(sessao(true, 'idle')), 'idle');
  });
  test('encerrada fica offline', () => {
    assert.equal(activityOf(sessao(false, null)), 'offline');
  });
});
