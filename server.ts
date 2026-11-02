import { randomUUID } from 'node:crypto';
import express from 'express';
import path from 'path';
import {
  isPipelineStageId,
  snapshotPipelineRun,
  type PipelineRunRecord,
} from './src/game/state/pipelineSimulation.js';

const pipelineRuns = new Map<string, PipelineRunRecord>();
const MAX_RETAINED_PIPELINE_RUNS = 25;

function latestPipelineRun(): PipelineRunRecord | undefined {
  return [...pipelineRuns.values()].at(-1);
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  app.use(express.json({ limit: '12kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.post('/api/pipeline/runs', (req, res) => {
    const body: unknown = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).some((key) => key !== 'failureAt')) {
      res.status(400).json({ error: 'Expected an optional failureAt stage for the training simulation.' });
      return;
    }
    const requestedFailureAt = (body as { failureAt?: unknown }).failureAt;
    let failureAt: PipelineRunRecord['failureAt'] = null;
    if (requestedFailureAt !== undefined && requestedFailureAt !== null) {
      if (!isPipelineStageId(requestedFailureAt)) {
        res.status(400).json({ error: 'failureAt must name a supported pipeline stage.' });
        return;
      }
      failureAt = requestedFailureAt;
    }

    while (pipelineRuns.size >= MAX_RETAINED_PIPELINE_RUNS) {
      const oldestRunId = pipelineRuns.keys().next().value as string | undefined;
      if (!oldestRunId) break;
      pipelineRuns.delete(oldestRunId);
    }
    const run: PipelineRunRecord = { runId: randomUUID(), startedAt: Date.now(), failureAt };
    pipelineRuns.set(run.runId, run);
    res.status(202).json(snapshotPipelineRun(run, Date.now()));
  });

  app.get('/api/pipeline/status', (req, res) => {
    const requestedRunId = typeof req.query.runId === 'string' ? req.query.runId : null;
    const run = requestedRunId ? pipelineRuns.get(requestedRunId) : latestPipelineRun();
    if (!run && requestedRunId) {
      res.status(404).json({ error: 'Pipeline run not found. Simulated runs are held in memory until the server restarts.' });
      return;
    }
    if (!run) {
      res.json({ simulation: true, status: 'idle', runId: null, activeStage: null, startedAt: null, completedAt: null, stages: [], logs: [] });
      return;
    }
    res.json(snapshotPipelineRun(run, Date.now()));
  });

  const isDevelopmentServer = process.env.NODE_ENV !== 'production' && import.meta.url.endsWith('server.ts');
  if (isDevelopmentServer) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
      optimizeDeps: {
        // Keep the Fiber and Drei subpaths used by the scene in the same optimized bundle.
        force: true,
        include: [
          '@react-three/drei/core/OrbitControls',
          '@react-three/drei/web/Html',
          '@react-three/fiber',
          'three',
        ],
      },
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

void startServer().catch((error: unknown) => {
  console.error('Application server could not start.', error);
  process.exitCode = 1;
});
