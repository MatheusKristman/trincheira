import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'shared',
          root: './shared',
          environment: 'node',
        },
      },
      {
        test: {
          name: 'tooling',
          include: ['tooling/**/*.test.ts'],
          // Sem isto, o padrão de benchmarks (relativo à raiz) pegaria os .bench.ts do shared.
          benchmark: { include: ['tooling/**/*.bench.ts'] },
          environment: 'node',
        },
      },
    ],
  },
});
