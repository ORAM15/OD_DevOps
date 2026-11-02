import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTAINER_IMAGE_BUILD_MS, snapshotContainerImageBuild } from './dockerLifecycle';

test('training container image build stages are deterministic and labelled as a simulation', () => {
  const build = { imageId: 'web_service' as const, startedAt: 100_000 };
  const middle = snapshotContainerImageBuild(build, build.startedAt + CONTAINER_IMAGE_BUILD_MS / 2);
  assert.equal(middle.simulation, true);
  assert.equal(middle.stages[0].status, 'complete');
  assert.equal(middle.stages[2].status, 'running');
  assert.match(middle.stages[2].terminal ?? '', /SIMULATION/);
  const ready = snapshotContainerImageBuild(build, build.startedAt + CONTAINER_IMAGE_BUILD_MS);
  assert.equal(ready.ready, true);
  assert.equal(ready.stages.every((stage) => stage.status === 'complete'), true);
});
