import React from 'react';
import { useGame, GIT_MISSION_REWARD } from '@/src/game/state/slice';
import { Cpu, GitBranch, Workflow, Lock, Crosshair, Gift, CheckCircle2, Sparkles } from 'lucide-react';
import { cn } from '@/src/lib/utils';

function ResourceBar() {
  const buildPower = useGame((s) => s.buildPower);
  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
      <div className="sky-glass sky-neon-border rounded-2xl px-5 py-2.5 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-sky-solar/15 border border-sky-solar/40 flex items-center justify-center">
          <Cpu className="w-5 h-5 text-sky-solar" />
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-[9px] font-black uppercase tracking-[0.25em] text-slate-400">BuildPower</span>
          <span className="text-lg font-black font-mono text-sky-solar tabular-nums">{Math.floor(buildPower).toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

const GUIDE: Record<string, { title: string; body: string; cta?: string }> = {
  intro: {
    title: 'Boot Sequence Complete',
    body: 'Welcome, Architect. Your Main Repository is online at the center of the cluster. I have provisioned 500 BuildPower to bootstrap your infrastructure.',
    cta: 'Receive BuildPower & Continue',
  },
  placeGit: {
    title: 'Establish Version Control',
    body: 'Every resilient system starts with version control. Deploy your Git Base on the highlighted tile to begin tracking your work.',
  },
  constructing: {
    title: 'Provisioning...',
    body: 'Your Git Base is compiling. Construction takes a few seconds — watch the structure assemble on the grid.',
  },
  gitActive: {
    title: 'Version Control Online',
    body: 'Your Git Base is active. Version control lets you branch safely, track every change, and roll back without losing work. Claim your first sprint reward from the mission panel.',
  },
  techRevealed: {
    title: 'Next Frontier: CI/CD',
    body: 'With version control established, Continuous Integration is your next step. The Jenkins Lab has appeared on your tech tree — it stays locked until a future sprint.',
  },
};

function GuidePanel() {
  const guideStep = useGame((s) => s.guideStep);
  const advanceIntro = useGame((s) => s.advanceIntro);
  const g = GUIDE[guideStep];
  if (!g) return null;
  return (
    <div className="absolute bottom-6 left-6 z-20 w-80 pointer-events-auto">
      <div className="sky-glass rounded-2xl p-4 border border-sky-electric/30 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-[2px] gemini-gradient" />
        <div className="flex items-center gap-2 mb-2">
          <div className="w-7 h-7 rounded-lg bg-sky-electric/20 border border-sky-electric/40 flex items-center justify-center text-sm">🤖</div>
          <span className="text-[11px] font-black uppercase tracking-widest text-sky-electric">{g.title}</span>
        </div>
        <p className="text-[12px] text-slate-300 leading-relaxed">{g.body}</p>
        {g.cta && (
          <button
            onClick={advanceIntro}
            className="mt-3 w-full py-2 gemini-gradient rounded-xl text-white font-black text-[11px] uppercase tracking-widest active:scale-95 transition-transform"
          >
            {g.cta}
          </button>
        )}
      </div>
    </div>
  );
}

function MissionPanel() {
  const complete = useGame((s) => s.missionGitComplete);
  const claimed = useGame((s) => s.missionGitClaimed);
  const claim = useGame((s) => s.claimGitMission);
  const [flash, setFlash] = React.useState(false);

  const onClaim = () => {
    claim();
    setFlash(true);
    setTimeout(() => setFlash(false), 2500);
  };

  return (
    <div className="absolute bottom-6 right-6 z-20 w-72 pointer-events-auto flex flex-col gap-2">
      {flash && (
        <div className="sky-glass border border-sky-neon/40 rounded-xl p-3 flex items-center gap-2 text-sky-neon">
          <Sparkles className="w-4 h-4 animate-bounce" />
          <span className="text-[10px] font-black uppercase tracking-wider">Reward Claimed: +{GIT_MISSION_REWARD} BuildPower</span>
        </div>
      )}
      <div className="sky-glass rounded-2xl p-4 border border-sky-electric/20 shadow-xl">
        <div className="text-[10px] font-black uppercase tracking-[0.25em] text-sky-neon mb-3">First Sprint</div>
        <div className={cn(
          'p-3 rounded-xl border flex flex-col gap-2',
          claimed ? 'border-emerald-500/20 opacity-70' : complete ? 'border-sky-neon/40 bg-sky-neon/5' : 'border-sky-electric/10'
        )}>
          <div className="flex items-center gap-2">
            {claimed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            <span className="text-[11px] font-black text-white uppercase tracking-tight">Establish Version Control</span>
          </div>
          <p className="text-[9px] text-slate-400">Build and activate your Git Base.</p>
          {claimed ? (
            <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Merged ✓</span>
          ) : complete ? (
            <button
              onClick={onClaim}
              className="py-1.5 bg-sky-neon text-slate-950 rounded-lg font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
            >
              <Gift className="w-3.5 h-3.5" /> Claim +{GIT_MISSION_REWARD} BP
            </button>
          ) : (
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">In Progress…</span>
          )}
        </div>
      </div>
    </div>
  );
}

function TechPanel() {
  const gitActive = useGame((s) => s.buildings.some((b) => b.type === 'git_base' && b.status === 'active'));
  const revealed = useGame((s) => s.techCiCdRevealed);
  return (
    <div className="absolute top-4 right-4 z-20 w-56 pointer-events-none">
      <div className="sky-glass rounded-2xl p-3 border border-sky-electric/20 shadow-xl">
        <div className="text-[10px] font-black uppercase tracking-[0.25em] text-sky-electric mb-3">Tech Tree</div>
        <div className="flex flex-col gap-2">
          <div className={cn(
            'p-2.5 rounded-xl border flex items-center gap-2.5',
            gitActive ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-sky-electric/10'
          )}>
            <GitBranch className={cn('w-4 h-4', gitActive ? 'text-emerald-400' : 'text-slate-500')} />
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-white uppercase tracking-tight">Version Control</span>
              <span className={cn('text-[8px] font-black uppercase tracking-widest', gitActive ? 'text-emerald-400' : 'text-slate-500')}>
                {gitActive ? 'Unlocked' : 'Pending'}
              </span>
            </div>
          </div>
          <div className={cn(
            'p-2.5 rounded-xl border flex items-center gap-2.5 transition-all',
            revealed ? 'border-sky-neon/30 bg-sky-neon/5' : 'border-slate-800 opacity-50'
          )}>
            {revealed ? <Workflow className="w-4 h-4 text-sky-neon" /> : <Lock className="w-4 h-4 text-slate-600" />}
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-white uppercase tracking-tight">
                {revealed ? 'CI/CD · Jenkins Lab' : 'Encrypted'}
              </span>
              <span className="text-[8px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" /> Locked
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FocusButton() {
  const requestFocus = useGame((s) => s.requestFocus);
  return (
    <button
      onClick={requestFocus}
      className="absolute top-20 right-4 z-20 pointer-events-auto w-11 h-11 sky-glass sky-neon-border rounded-xl flex items-center justify-center text-sky-electric hover:bg-sky-glow/30 active:scale-95 transition-all"
      title="Focus Main Repository"
    >
      <Crosshair className="w-5 h-5" />
    </button>
  );
}

export function GameUI() {
  return (
    <div className="absolute inset-0 z-10 pointer-events-none">
      <ResourceBar />
      <TechPanel />
      <FocusButton />
      <GuidePanel />
      <MissionPanel />
    </div>
  );
}
