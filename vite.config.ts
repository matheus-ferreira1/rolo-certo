import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/rolo-certo/',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
