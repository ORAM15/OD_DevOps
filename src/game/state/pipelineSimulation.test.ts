import assert from 'node:assert/strict';
import test from 'node:test';
import { PIPELINE_STAGES, PIPELINE_STAGE_DURATION_MS, snapshotPipelineRun } from './pipelineSimulation';

test('pipeline simulation advances through its configured stages on elapsed time', () => {
  const run = { runId: 'run-1', startedAt: 10_000, failureAt: null } as const;
  const started = snapshotPipelineRun(run, run.startedAt);
  assert.equal(started.simulation, true);
  assert.equal(started.status, 'running');
  assert.equal(started.activeStage, 'trigger');
  assert.equal(started.stages[0].status, 'running');

  const midway = snapshotPipelineRun(run, run.startedAt + PIPELINE_STAGE_DURATION_MS * 4);
  assert.equal(midway.activeStage, 'tests');
  assert.deepEqual(midway.stages.slice(0, 4).map((stage) => stage.status), Array(4).fill('succeeded'));
  assert.equal(midway.stages[4].status, 'running');

  const complete = snapshotPipelineRun(run, run.startedAt + PIPELINE_STAGE_DURATION_MS * PIPELINE_STAGES.length);
  assert.equal(complete.status, 'succeeded');
  assert.equal(complete.activeStage, null);
  assert.equal(complete.completedAt, run.startedAt + PIPELINE_STAGE_DURATION_MS * PIPELINE_STAGES.length);
  assert.ok(complete.logs.every((log) => log.startsWith('SIMULATION:')));
});

test('a configured training failure stops later pipeline stages and remains deterministic', () => {
  const run = { runId: 'run-2', startedAt: 2_000, failureAt: 'tests' } as const;
  const failureTime = run.startedAt + PIPELINE_STAGE_DURATION_MS * 5;
  const result = snapshotPipelineRun(run, failureTime);
  assert.equal(result.status, 'failed');
  assert.equal(result.activeStage, null);
  assert.equal(result.stages[4].status, 'failed');
  assert.equal(result.stages[5].status, 'pending');
  assert.equal(result.completedAt, failureTime);
  assert.deepEqual(result, snapshotPipelineRun(run, failureTime));
});
