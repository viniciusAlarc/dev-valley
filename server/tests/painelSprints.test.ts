import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readPainelSprints } from '../src/painelSprints.js';
import { projeto } from './util.js';

describe('artifact "Sprints" da casa', () => {
  it('lê o link do artifact.txt na pasta das sprints', async () => {
    const dir = await projeto({ 'docs-dev/sprints/painel/artifact.txt': 'https://claude.ai/artifact/AbC123xyz\n' });
    assert.equal(await readPainelSprints(dir, 'docs-dev/sprints'), 'https://claude.ai/artifact/AbC123xyz');
  });

  it('segue a pasta das sprints do config', async () => {
    const dir = await projeto({ 'outra/painel/artifact.txt': 'https://claude.ai/code/artifact/1b2c-3d4e' });
    assert.equal(await readPainelSprints(dir, 'outra'), 'https://claude.ai/code/artifact/1b2c-3d4e');
    assert.equal(await readPainelSprints(dir, 'docs-dev/sprints'), null);
  });

  it('sem o arquivo, não há atalho', async () => {
    assert.equal(await readPainelSprints(await projeto(), 'docs-dev/sprints'), null);
  });

  it('recusa link que não é artifact do claude.ai', async () => {
    for (const texto of ['http://claude.ai/artifact/abc', 'https://exemplo.com/artifact/abc', 'javascript:alert(1)', 'https://claude.ai/artifact/abc?x=1', '']) {
      const dir = await projeto({ 'docs-dev/sprints/painel/artifact.txt': texto });
      assert.equal(await readPainelSprints(dir, 'docs-dev/sprints'), null, texto);
    }
  });
});
