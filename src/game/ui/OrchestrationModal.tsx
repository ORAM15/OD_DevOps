import React from 'react';
import { CheckCircle2, Circle, Loader2, Play, X } from 'lucide-react';
import { PIPELINE_STAGES, type PipelineRunStatus, type PipelineStageId, type PipelineStageStatus } from '@/src/game/state/pipelineSimulation';

type DisplayStatus = PipelineRunStatus | 'idle';
interface PipelineSnapshot {
  simulation: true;
  runId: string | null;
  status: DisplayStatus;
  activeStage: PipelineStageId | null;
  startedAt: number | null;
  completedAt: number | null;
  stages: Array<{ id: PipelineStageId; name: string; status: PipelineStageStatus; log: string | null }>;
  logs: string[];
}

async function requestSnapshot(url: string, init?: RequestInit): Promise<PipelineSnapshot> {
  const response = await fetch(url, init);
  const payload = await response.json() as PipelineSnapshot | { error?: string };
  if (!response.ok) throw new Error('error' in payload && payload.error ? payload.error : 'The simulation request failed.');
  return payload as PipelineSnapshot;
}

function stageIcon(status: PipelineStageStatus) {
  if (status === 'succeeded') return <CheckCircle2 size={15} />;
  if (status === 'running') return <Loader2 size={15} className="pipeline-spin" />;
  if (status === 'failed') return <X size={15} />;
  return <Circle size={15} />;
}

export function OrchestrationModal({ onClose }: { onClose: () => void }) {
  const [snapshot, setSnapshot] = React.useState<PipelineSnapshot | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [starting, setStarting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void requestSnapshot('/api/pipeline/status').then((result) => {
      if (active) setSnapshot(result);
    }).catch((requestError: unknown) => {
      if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load the simulated run.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => { active = false; window.removeEventListener('keydown', onKeyDown); };
  }, [onClose]);

  React.useEffect(() => {
    if (!snapshot?.runId || snapshot.status !== 'running') return;
    let active = true;
    const timer = window.setInterval(() => {
      void requestSnapshot(`/api/pipeline/status?runId=${encodeURIComponent(snapshot.runId!)}`).then((result) => {
        if (active) setSnapshot(result);
      }).catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Could not refresh the simulated run.');
          window.clearInterval(timer);
        }
      });
    }, 350);
    return () => { active = false; window.clearInterval(timer); };
  }, [snapshot?.runId, snapshot?.status]);

  const startRun = async (failureAt?: PipelineStageId) => {
    setStarting(true);
    setError('');
    try {
      const body = failureAt ? { failureAt } : {};
      setSnapshot(await requestSnapshot('/api/pipeline/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not start the simulated run.');
    } finally {
      setStarting(false);
    }
  };

  const stages = snapshot?.stages ?? [];
  return <div className="learning-overlay orchestration-overlay" role="presentation"><section className="learning-dialog orchestration-dialog" role="dialog" aria-modal="true" aria-labelledby="orchestration-title">
    <header className="learning-heading"><div><span className="dock-kicker">PIPELINE WORKSHOP · GAME SIMULATION</span><h2 id="orchestration-title">Release orchestration</h2><p>Walk through a repeatable delivery pipeline. This exercise does not connect to Jenkins or deploy an application.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close orchestration centre"><X size={19}/></button></header>
    <div className="orchestration-controls"><button type="button" className="primary-action" onClick={() => void startRun()} disabled={starting || snapshot?.status === 'running'}><Play size={14}/>{starting ? 'Starting simulation…' : snapshot?.status === 'running' ? 'Pipeline running' : 'Run successful scenario'}</button><button type="button" className="secondary-action" onClick={() => void startRun('tests')} disabled={starting || snapshot?.status === 'running'}>Run test failure exercise</button><small>The failure exercise stops at Unit tests and shows why a failed check blocks delivery.</small></div>
    <div className="orchestration-summary" role="status"><strong>{loading ? 'Loading run status…' : snapshot?.status === 'idle' ? 'No run yet' : snapshot?.status === 'running' ? `Running · ${snapshot.activeStage ?? 'Preparing'}` : snapshot?.status === 'succeeded' ? 'Simulation succeeded' : snapshot?.status === 'failed' ? 'Simulation stopped at a failed stage' : 'Status unavailable'}</strong><span>{snapshot?.runId ? `Run ${snapshot.runId}` : 'Run history is held in server memory until restart.'}</span></div>
    {error&&<div className="learning-feedback" role="alert">{error}</div>}
    <div className="pipeline-stage-list">{PIPELINE_STAGES.map((stage,index)=>{
      const current=stages.find((item)=>item.id===stage.id);
      const status=current?.status??'pending';
      return <article className={`pipeline-stage ${status}`} key={stage.id}><span className="pipeline-stage-icon">{stageIcon(status)}</span><span className="pipeline-stage-copy"><strong>{index+1}. {stage.name}</strong><small>{current?.log??(status==='pending'?'Waiting for the previous stage.':'Stage status unavailable.')}</small></span><b>{status==='succeeded'?'DONE':status==='running'?'RUNNING':status==='failed'?'FAILED':'QUEUED'}</b></article>;
    })}</div>
    <footer className="orchestration-footer">SIMULATED WORKFLOW · deterministic stage timing · no external credentials used</footer>
  </section></div>;
}
