import { andarAceso, andaresDa, andarPedeVoce, getWorld, naSala, nomeDoAndar, type Project } from '../api';
import { escapeHtml, openPanel } from './panel';

/**
 * Escada da casa (WT-1, 30/11/2026): a lista dos andares, um por worktree do repositório, com a branch, quantos moradores
 * tem e se alguém de lá pede permissão. Clicar num andar fecha o painel e sobe até ele.
 */
export function openAndares(casa: Project, subir: (andarId: string) => void) {
  const world = getWorld();
  const andares = andaresDa(world, casa.id);
  const panel = openPanel({ title: `Escada — ${casa.name}`, subtitle: `${andares.length} andar(es): cada um é uma worktree do repositório, na branch dela`, size: 'sm', scroll: true });
  if (!andares.length) {
    panel.body.innerHTML = '<p class="empty">Nenhum andar: o repositório não tem worktree na vila.</p>';
    return;
  }
  panel.body.innerHTML = `<ul class="session-list pend-list">${andares
    .map((a, i) => {
      const moradores = world.sessions.filter((s) => s.projectId === a.id && naSala(s)).length;
      const estado = andarPedeVoce(world, a.id) ? ' · ❗ alguém pede permissão' : andarAceso(world, a.id) ? ' · rodando' : '';
      return `<li>
        <code class="book-link" data-i="${i}" title="Subir até este andar">${escapeHtml(nomeDoAndar(a))}</code>
        <span class="pend-item">${escapeHtml(a.name)} · ${moradores} morador(es)${estado}</span>
      </li>`;
    })
    .join('')}</ul>`;
  for (const el of panel.body.querySelectorAll<HTMLElement>('[data-i]'))
    el.addEventListener('click', () => {
      panel.close();
      subir(andares[Number(el.dataset.i)].id);
    });
}
