import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Artifact "Sprints" da casa (decisão do usuário, 30/11/2026): o fechamento da sprint publica o roteiro, o estudo e o
 * guia num artifact privado do claude.ai, um por projeto, e grava o link em `<pastaSprints>/painel/artifact.txt`. A
 * vila só lê esse link para o quadrinho ao lado do agente de sprint. Só vale link de artifact do claude.ai: o arquivo
 * mora no projeto, e a vila abre o link numa aba nova.
 */
const LINK_ARTIFACT = /^https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9-]+$/;

export async function readPainelSprints(dir: string, pastaSprints: string): Promise<string | null> {
  let texto: string;
  try {
    texto = await fs.readFile(path.join(dir, pastaSprints, 'painel', 'artifact.txt'), 'utf8');
  } catch {
    return null;
  }
  const link = texto.trim();
  return LINK_ARTIFACT.test(link) ? link : null;
}
