import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Repositorio } from '../db/repositorio';
import { hacerCopia } from './exportar';

const repoFalso = (registrarRespaldo: () => Promise<void>) =>
  ({
    exportarTodo: async () => ({ tablas: { sesiones: [], conteos: [] } }),
    registrarRespaldo,
  }) as unknown as Repositorio;

afterEach(() => vi.unstubAllGlobals());

describe('hacerCopia', () => {
  it('si el archivo se entregó, la copia está hecha aunque no se pueda anotar en el log', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', { share });
    const sinEspacio = () => Promise.reject(new DOMException('', 'QuotaExceededError'));
    expect(await hacerCopia(repoFalso(sinEspacio), 'compartir')).toBe('compartir');
    expect(share).toHaveBeenCalledOnce();
  });

  it('si la persona cierra Compartir sin elegir, no se anota ninguna copia', async () => {
    vi.stubGlobal('navigator', { share: () => Promise.reject(new DOMException('', 'AbortError')) });
    const registrar = vi.fn(async () => {});
    expect(await hacerCopia(repoFalso(registrar), 'compartir')).toBeNull();
    expect(registrar).not.toHaveBeenCalled();
  });
});
