import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false },
});

await Promise.all([
  vite.ssrLoadModule('/src/moyuSkits.test.ts'),
  vite.ssrLoadModule('/src/webRuntimeState.test.ts'),
  vite.ssrLoadModule('/src/eyeGaze.test.ts'),
  vite.ssrLoadModule('/src/knittingState.test.ts'),
  vite.ssrLoadModule('/src/moyuTodo.test.ts'),
  vite.ssrLoadModule('/src/petMonologue.test.ts'),
  vite.ssrLoadModule('/src/monologueBubbleLayout.test.ts'),
  vite.ssrLoadModule('/src/catCafeAudit.test.ts'),
  vite.ssrLoadModule('/src/moyuCountdown.test.ts'),
]);
await vite.close();
