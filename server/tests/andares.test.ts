import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, test } from 'node:test';
import { ligarAndares } from '../src/world.js';
import { casa as casaDeMentira } from './servidor.js';
import { projeto } from './util.js';

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' });

/** Repositório de mentira com um commit (worktree precisa de um HEAD). */
async function repositorio(): Promise<string> {
  const dir = await projeto({ 'README.md': 'oi' });
  git(dir, 'init', '-q');
  git(dir, 'add', '.');
  git(dir, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'inicial');
  return dir;
}

const casa = (id: string, dir: string, isGit = true) => casaDeMentira(id, dir, { isGit });

describe('worktree vira andar da casa (WT-1)', () => {
  test('a worktree aponta para a casa do repositório principal; o principal e a pasta sem git ficam sem casa principal', async () => {
    const principal = await repositorio();
    const wt = path.join(await projeto(), 'andar');
    git(principal, 'worktree', 'add', '-q', '-b', 'tarefa', wt);
    const semGit = await projeto();
    const projects = [casa('principal', principal), casa('andar', wt), casa('sem-git', semGit, false)];
    await ligarAndares(projects);
    assert.equal(projects[1]!.casaPrincipal, 'principal');
    assert.equal(projects[0]!.casaPrincipal, null);
    assert.equal(projects[2]!.casaPrincipal, null);
  });

  test('worktree cujo repositório principal não está na vila continua casa própria', async () => {
    const principal = await repositorio();
    const wt = path.join(await projeto(), 'andar');
    git(principal, 'worktree', 'add', '-q', '-b', 'tarefa', wt);
    const projects = [casa('andar', wt)];
    await ligarAndares(projects);
    assert.equal(projects[0]!.casaPrincipal, null);
  });
});
