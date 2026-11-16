import React from 'react';
import { useGame, armyCapacity, armyHousing, chapterAccessRequirement, chapterRequirements, headquartersLevel, queuedHousing, troopTrainingError, type BuilderAiPriority, type QuizResult } from '@/src/game/state/slice';
import { BASE_STORAGE_CAPACITY, BUILDING_CATALOG, BUILDING_UPGRADE_RULES, CHAPTERS, CONTAINER_IMAGES, CROPS, DAILY_MISSIONS, FARM_RULES, PLAYER_LEVEL_XP_THRESHOLDS, PROCESSING_RECIPES, REPOSITORY_NETWORK, TROOP_CATALOG, VILLAGE_ORDERS, playerLevelForXp, type BuildingDefinition, type BuildingId, type ChapterId, type ContainerImageId, type CropId, type DailyMissionId, type OrderId, type ProcessedGoodId, type RepositoryId, type TroopId } from '@/src/game/content/definitions';
import { ArrowRight, ArrowUpCircle, BookOpen, Bot, Box, CheckCircle2, Coins, Cpu, Crosshair, Database, Droplets, Gift, GitBranch, GraduationCap, Hammer, Layers, Lock, Rotate3D, Settings2, Shield, Swords, Timer, Trees, Users, Workflow, X, Zap } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { MentorSystem, MentorTeachingNote } from '@/src/game/ui/Mentor';
import { OrchestrationModal } from '@/src/game/ui/OrchestrationModal';
import { ClanDemoModal } from '@/src/game/ui/ClanDemoModal';
import type { GameOverlay, LearningTab, OpenLearning } from '@/src/game/ui/overlay';
import { EXPEDITION_RULES, SCOUT } from '@/src/game/content/definitions';
import { DEMO_PLAYERS, opponentDefenses, opponentLoot, recommendedOpponents, searchDemoPlayers, type DemoPlayer } from '@/src/game/content/demoPlayers';
import { BattleCanvas } from '@/src/game/scene/BattleCanvas';
import { battleStars, troopsLeftToDeploy } from '@/src/game/state/battle';
import type { BattleReward } from '@/src/game/state/slice';
import { evaluateExpedition, INFILTRATION_STRATEGIES, INFILTRATION_TARGETS, utcDayKey, type InfiltrationStrategyId, type InfiltrationTargetId } from '@/src/game/state/activities';
import { REPOSITORY_FORK_DURATION_MS, snapshotRepositoryFork } from '@/src/game/state/repositoryFork';
import { CONTAINER_IMAGE_BUILD_MS, snapshotContainerImageBuild } from '@/src/game/state/dockerLifecycle';
import { devopsResourceCapacities } from '@/src/game/state/devopsResources';

function ResourceBar() {
  const buildPower = useGame((s) => s.buildPower);
  const gold = useGame((s) => s.gold);
  const elixir = useGame((s) => s.elixir);
  const data = useGame((s) => s.data);
  const containers = useGame((s) => s.containers);
  const xp = useGame((s) => s.xp);
  const buildings = useGame((s) => s.buildings);
  const localMode = useGame((s) => s.localMode);
  const hqLevel = headquartersLevel(buildings);
  const devopsCaps = devopsResourceCapacities(buildings);
  const level = playerLevelForXp(xp);
  const nextXp = PLAYER_LEVEL_XP_THRESHOLDS[level] ?? PLAYER_LEVEL_XP_THRESHOLDS[PLAYER_LEVEL_XP_THRESHOLDS.length - 1];
  const goldCap = BASE_STORAGE_CAPACITY + buildings.filter((b) => b.type === 'gold_storage' && b.status === 'active').reduce((total, building) => total + (BUILDING_CATALOG.gold_storage.capacityBonus ?? 0) * building.level, 0);
  const elixirCap = BASE_STORAGE_CAPACITY + buildings.filter((b) => b.type === 'elixir_storage' && b.status === 'active').reduce((total, building) => total + (BUILDING_CATALOG.elixir_storage.capacityBonus ?? 0) * building.level, 0);
  const online = buildings.filter((building) => building.type !== 'townhall' && building.status === 'active').length;

  return <header className="village-topbar">
    <div className="village-brand"><div className="brand-mark">CD</div><div><div className="brand-name">Clashing DevTools</div><div className="brand-sub">GREENFIELD OUTPOST <span>{localMode ? '● LOCAL SAVE' : '● CLOUD SAVE'}</span></div></div></div>
    <div className="resource-rack">
      <Resource icon={<Cpu/>} title="BuildPower" value={Math.floor(buildPower).toLocaleString()} tint="gold"/>
      <Resource icon={<Coins/>} title="Gold" value={`${Math.floor(gold).toLocaleString()} / ${goldCap.toLocaleString()}`} tint="wood"/>
      <Resource icon={<Droplets/>} title="Elixir" value={`${Math.floor(elixir).toLocaleString()} / ${elixirCap.toLocaleString()}`} tint="mint"/>
      <Resource icon={<Database/>} title="Data" value={`${Math.floor(data).toLocaleString()} / ${devopsCaps.data.toLocaleString()}`} tint="data"/>
      <Resource icon={<Box/>} title="Containers" value={`${Math.floor(containers).toLocaleString()} / ${devopsCaps.containers.toLocaleString()}`} tint="containers"/>
    </div>
    <div className="top-level"><div className="level-badge">{hqLevel}</div><div><small>ARCHITECT · LV {level}</small><strong>HQ {hqLevel} · {xp} XP{nextXp > xp ? ` / ${nextXp}` : ''}</strong><span className="xp-track"><i style={{width:`${nextXp > (PLAYER_LEVEL_XP_THRESHOLDS[level - 1] ?? 0) ? Math.min(100,((xp - (PLAYER_LEVEL_XP_THRESHOLDS[level - 1] ?? 0)) / (nextXp - (PLAYER_LEVEL_XP_THRESHOLDS[level - 1] ?? 0))) * 100) : 100}%`}}/></span></div></div>
  </header>;
}

function Resource({icon,title,value,tint}:{icon:React.ReactNode;title:string;value:string;tint:string}) {
  return <div className="resource-chip"><span className={`resource-icon ${tint}`}>{icon}</span><span><small>{title}</small><strong>{value}</strong></span></div>;
}

const CHAPTER_SHORT_NAME: Record<ChapterId, string> = { git: 'Git', cicd: 'CI/CD', docker: 'Docker' };

function BuildMenu({onOpenBuildings,onOpenLearning,onOpenEconomy,onOpenClan,onOpenArmy,onOpenOpponents}:{onOpenBuildings:()=>void;onOpenLearning:OpenLearning;onOpenEconomy:()=>void;onOpenClan:()=>void;onOpenArmy:()=>void;onOpenOpponents:()=>void}) {
  const placing = useGame((s) => s.placing);
  const cancelPlacement = useGame((s) => s.cancelPlacement);
  const buildings = useGame((s) => s.buildings);
  const armyCount = useGame((s) => Object.values(s.army).reduce((total, count) => total + (count ?? 0), 0));
  const queueCount = useGame((s) => s.trainingQueue.length);
  const hq = headquartersLevel(buildings);
  const currentChapter: ChapterId = hq >= 3 ? 'docker' : hq >= 2 ? 'cicd' : 'git';
  const lessonComplete = useGame((s) => s.chapterProgress[currentChapter].lessonCompleted);
  const challengeComplete = useGame((s) => s.chapterProgress[currentChapter].challengeCompleted);
  const quizPassed = useGame((s) => s.chapterProgress[currentChapter].quizPassed);
  const tab: LearningTab = !lessonComplete ? 'lesson' : !challengeComplete ? 'challenge' : 'quiz';
  if (placing) return <section className="build-dock placing" aria-label="Placing a building">
    <button type="button" className="dock-action cancel" onClick={cancelPlacement}><X size={19}/><span>Cancel placement</span></button>
    <small>Tap a glowing tile to place the building</small>
  </section>;
  return <section className="build-dock" aria-label="Village actions">
    <div className="dock-actions">
      <button type="button" className="dock-action" onClick={onOpenBuildings}><Hammer size={20}/><span>Build</span></button>
      <button type="button" className="dock-action" onClick={() => onOpenLearning(tab,currentChapter)}><BookOpen size={20}/><span>{CHAPTER_SHORT_NAME[currentChapter]}</span>{!quizPassed && <i className="dock-dot" aria-label="Chapter in progress"/>}</button>
      <button type="button" className="dock-action" onClick={onOpenEconomy}><Trees size={20}/><span>Farm</span></button>
      <button type="button" className="dock-action" onClick={onOpenArmy}><Shield size={20}/><span>Army</span>{(armyCount > 0 || queueCount > 0) && <i className="rail-badge">{armyCount + queueCount}</i>}</button>
      <button type="button" className="dock-action" onClick={onOpenOpponents}><Swords size={20}/><span>Rivals</span></button>
      <button type="button" className="dock-action" onClick={onOpenClan}><Users size={20}/><span>Clan</span></button>
    </div>
  </section>;
}

function RotateHint() {
  const [dismissed, setDismissed] = React.useState(() => {
    try { return window.localStorage.getItem('cdt-rotate-hint-dismissed') === '1'; } catch { return false; }
  });
  const [portrait, setPortrait] = React.useState(() => typeof window !== 'undefined' && window.matchMedia('(orientation: portrait) and (max-width: 700px)').matches);
  React.useEffect(() => {
    const mq = window.matchMedia('(orientation: portrait) and (max-width: 700px)');
    const onChange = () => setPortrait(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  if (dismissed || !portrait) return null;
  const dismiss = () => {
    try { window.localStorage.setItem('cdt-rotate-hint-dismissed', '1'); } catch { /* Hint stays for this session only. */ }
    setDismissed(true);
  };
  return <div className="rotate-hint" role="status"><Rotate3D size={14}/><span>Tip: rotate your phone for a wider village, like Clash of Clans</span><button type="button" onClick={dismiss} aria-label="Dismiss rotate tip"><X size={13}/></button></div>;
}

function RailHint({ panel }: { panel: string }) {
  const [dismissed, setDismissed] = React.useState(() => {
    try { return window.localStorage.getItem('cdt-rail-hint-dismissed') === '1'; } catch { return false; }
  });
  React.useEffect(() => {
    if (panel !== 'none' && !dismissed) {
      try { window.localStorage.setItem('cdt-rail-hint-dismissed', '1'); } catch { /* Hint stays for this session only. */ }
      setDismissed(true);
    }
  }, [panel, dismissed]);
  if (dismissed) return null;
  const dismiss = () => {
    try { window.localStorage.setItem('cdt-rail-hint-dismissed', '1'); } catch { /* Hint stays for this session only. */ }
    setDismissed(true);
  };
  return <div className="rail-hint" role="status"><span>Roadmap &amp; missions live here</span><button type="button" onClick={dismiss} aria-label="Dismiss hint"><X size={13}/></button></div>;
}

function SettingsPanel() {
  const localMode = useGame((s) => s.localMode);
  const lastSavedAt = useGame((s) => s.lastSavedAt);
  const saveError = useGame((s) => s.saveError);
  const exportSaveJson = useGame((s) => s.exportSaveJson);
  const importSaveJson = useGame((s) => s.importSaveJson);
  const resetVillage = useGame((s) => s.resetVillage);
  const [feedback, setFeedback] = React.useState('');
  const [armingReset, setArmingReset] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (!armingReset) return;
    // A slow second tap must not silently fail: give the player 10 s, and
    // clear the stale confirm note when the window lapses so the panel
    // never says "tap again" while the button has gone back to "Reset village".
    const timer = window.setTimeout(() => {
      setArmingReset(false);
      setFeedback((current) => (current.startsWith('Tap again to confirm') ? '' : current));
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [armingReset]);
  const savedLabel = lastSavedAt ? new Date(lastSavedAt).toLocaleTimeString() : null;
  const downloadExport = () => {
    const blob = new Blob([exportSaveJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'clashing-devtools-save.json';
    link.click();
    URL.revokeObjectURL(url);
    setFeedback('Save file downloaded.');
  };
  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const error = importSaveJson(text);
    setFeedback(error ?? 'Save imported. Welcome back, Architect.');
  };
  const handleReset = async () => {
    if (!armingReset) {
      setArmingReset(true);
      setFeedback('Tap again to confirm: this erases the village and starts fresh.');
      return;
    }
    setArmingReset(false);
    setFeedback('Resetting…');
    await resetVillage();
    const after = useGame.getState();
    setFeedback(after.saveError ?? 'Village reset. Fresh start — talk to Patch to begin the first sprint.');
  };
  return <aside className="settings-card">
    <div className="settings-heading"><small>SETTINGS</small><strong>Save &amp; village</strong></div>
    <div className="settings-status"><span>{localMode ? '● Local save' : '● Cloud save'}</span><span>{savedLabel ? `Saved ${savedLabel}` : 'Not saved yet this session'}</span></div>
    {saveError && <div className="settings-error" role="alert">{saveError}</div>}
    <p className="settings-note">Your village saves automatically. Export a copy to keep it safe, import one to restore it, or reset to start over.</p>
    <div className="settings-actions">
      <button type="button" className="secondary-action" onClick={downloadExport}>Export save file</button>
      <button type="button" className="secondary-action" onClick={() => fileRef.current?.click()}>Import save file</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => { void handleImportFile(event.target.files?.[0]); event.target.value = ''; }} />
    </div>
    <button type="button" className={armingReset ? 'danger-action armed' : 'danger-action'} onClick={() => { void handleReset(); }}>{armingReset ? 'Tap again to confirm reset' : 'Reset village'}</button>
    {feedback && <div className="settings-feedback" role="status">{feedback}</div>}
  </aside>;
}

function MissionPanel({onOpenLearning,onOpenBuildings,onOpenExpedition,onOpenRepositories,onOpenDocker,onOpenClan}:{onOpenLearning:OpenLearning;onOpenBuildings:()=>void;onOpenExpedition:()=>void;onOpenRepositories:()=>void;onOpenDocker:()=>void;onOpenClan:()=>void}) {
  const buildings = useGame((s) => s.buildings);
  const hq = headquartersLevel(buildings);
  const chapter: ChapterId = hq >= 3 ? 'docker' : hq >= 2 ? 'cicd' : 'git';
  const definition = CHAPTERS[chapter];
  const progress = useGame((s) => s.chapterProgress[chapter]);
  const allProgress = useGame((s) => s.chapterProgress);
  const claimedFirst = useGame((s) => s.missionGitClaimed);
  const claimedCicd = useGame((s) => s.missionCicdClaimed);
  const requirements = chapterRequirements({buildings,chapterProgress:allProgress,missionGitClaimed:claimedFirst,missionCicdClaimed:claimedCicd},chapter);
  const claimChapter = useGame((s) => s.claimChapterReward);
  const dailyMissionDay = useGame((s) => s.dailyMissionDay);
  const dailyMissionProgress = useGame((s) => s.dailyMissionProgress);
  const dailyMissionClaimed = useGame((s) => s.dailyMissionClaimed);
  const claimDailyMission = useGame((s) => s.claimDailyMission);
  const builderCount = useGame((s) => s.builderCount);
  const builderBusy = buildings.filter((building) => building.status === 'constructing').length;
  const builderQueue = buildings.filter((building) => building.status === 'queued').sort((a,b) => (a.builderQueuedAt ?? 0) - (b.builderQueuedAt ?? 0));
  const builderAiEnabled = useGame((s) => s.builderAiEnabled);
  const builderAiPriority = useGame((s) => s.builderAiPriority);
  const builderActivityLog = useGame((s) => s.builderActivityLog);
  const setBuilderAiEnabled = useGame((s) => s.setBuilderAiEnabled);
  const setBuilderAiPriority = useGame((s) => s.setBuilderAiPriority);
  const pending = useGame((s) => s.actionPending);
  const claimPending = useGame((s) => s.claimPending);
  const ready = requirements.length === 0;
  const tasks = [
    { label: 'Lesson', done: progress.lessonCompleted, tab: 'lesson' as const },
    { label: 'Practical challenge', done: progress.challengeCompleted, tab: 'challenge' as const },
    { label: 'Three-question quiz', done: progress.quizPassed, tab: 'quiz' as const },
    { label: 'Required buildings', done: definition.requiredBuildings.every((type) => buildings.some((b) => b.type === type && b.status === 'active')), tab: null },
  ];
  return <section className="mission-card">
    <div className="mission-title"><span className="mission-icon">{chapter === 'git' ? <GitBranch size={15}/> : <Workflow size={15}/>}</span><div><small>CHAPTER {definition.headquartersLevel} · HQ {definition.headquartersLevel}</small><strong>{definition.title}</strong></div></div>
    <div className="chapter-task-list">{tasks.map((task) => <button key={task.label} className="chapter-task" onClick={() => task.tab ? onOpenLearning(task.tab,chapter) : onOpenBuildings()}><span className={cn('mission-check',task.done&&'done')}>{task.done?<CheckCircle2 size={14}/>:<ArrowRight size={13}/>}</span><b>{task.label}</b><small>{task.done?'Complete':'Open'}</small></button>)}</div>
    {!progress.rewardClaimed && ready && <button className="claim-button" onClick={() => { void claimChapter(chapter); }} disabled={pending}><Gift size={14}/> Claim chapter reward</button>}
    {progress.rewardClaimed && <div className="mission-next"><ArrowUpCircle size={13}/> {chapter === 'git' ? 'Upgrade headquarters to unlock CI/CD' : chapter === 'cicd' ? 'Upgrade headquarters to unlock Docker' : 'Cloud curriculum preview only'}</div>}
    {!ready && <small className="mission-locked">{requirements[0]}</small>}
    <div className="daily-missions">
      <div className="daily-missions-heading"><small>DAILY MISSIONS</small><span>UTC · {dailyMissionDay}</span></div>
      {(Object.keys(DAILY_MISSIONS) as DailyMissionId[]).map((id) => {
        const mission = DAILY_MISSIONS[id];
        const progressToday = dailyMissionDay === utcDayKey(Date.now()) ? dailyMissionProgress[id] : 0;
        const claimedToday = dailyMissionDay === utcDayKey(Date.now()) && dailyMissionClaimed.includes(id);
        const complete = progressToday >= mission.target;
        return <article className="daily-mission" key={id}>
          <div className="daily-mission-copy"><b>{mission.title}</b><small>{mission.description}</small><div className="daily-mission-track"><i style={{ width: `${Math.min(100, progressToday / mission.target * 100)}%` }}/></div><span>{progressToday} / {mission.target} · +{mission.reward.buildPower} BP{mission.reward.gold ? ` · +${mission.reward.gold} Gold` : ''} · +{mission.reward.xp} XP</span></div>
          <button type="button" className="daily-claim-button" disabled={!complete || claimedToday || claimPending || pending} onClick={() => { void claimDailyMission(id); }}>{claimedToday ? 'Claimed' : complete ? 'Claim' : 'In progress'}</button>
        </article>;
      })}
    </div>
    <div className="builder-management">
      <div className="builder-heading"><span><Bot size={14}/><b>BUILDER MANAGEMENT</b></span><small>{Math.max(0,builderCount-builderBusy)} available · {builderBusy} busy</small></div>
      <button type="button" className={cn('builder-ai-toggle',builderAiEnabled&&'enabled')} onClick={()=>setBuilderAiEnabled(!builderAiEnabled)}><Settings2 size={13}/><span><b>Builder AI</b><small>{builderAiEnabled?'Automation enabled':'Automation paused'}</small></span><strong>{builderAiEnabled?'ON':'OFF'}</strong></button>
      <div className="builder-priorities" aria-label="Builder AI priority">
        {([{id:'resource',label:'Resources',icon:<Zap size={11}/>,hint:'production'}, {id:'level',label:'Lowest level',icon:<Layers size={11}/>,hint:'level first'}, {id:'balanced',label:'Balanced',icon:<Settings2 size={11}/>,hint:'value/cost'}] as const).map((item)=> <button key={item.id} type="button" className={cn(builderAiPriority===item.id&&'selected')} aria-pressed={builderAiPriority===item.id} onClick={()=>setBuilderAiPriority(item.id as BuilderAiPriority)} title={`Prioritize ${item.hint}`}>{item.icon}{item.label}</button>)}
      </div>
      {(builderQueue.length>0||builderActivityLog.length>0)&&<div className="builder-queue-list"><small>CONSTRUCTION &amp; UPGRADE QUEUE</small>{builderQueue.map((building)=><span key={building.id}>{BUILDING_CATALOG[building.type as BuildingId].name}{building.pendingUpgradeLevel?` · upgrade to Lv ${building.pendingUpgradeLevel}`:' · construction'}</span>)}{builderActivityLog.slice(-2).reverse().map((entry,index)=><span className="builder-log-entry" key={`${index}-${entry}`}>{entry}</span>)}</div>}
    </div>
    <button type="button" className="expedition-open-button repository-open-button" onClick={onOpenRepositories}><GitBranch size={14}/><span><b>Repository Network</b><small>Fork educational demo repositories · game simulation</small></span><ArrowRight size={14}/></button>
    {buildings.some((building)=>building.type==='docker_yard'&&building.status==='active')&&<button type="button" className="expedition-open-button repository-open-button" onClick={onOpenDocker}><Box size={14}/><span><b>Docker Yard</b><small>Build images and run training containers · simulation</small></span><ArrowRight size={14}/></button>}
    <button type="button" className="expedition-open-button repository-open-button" onClick={onOpenClan}><Users size={14}/><span><b>ID Hunters demo clan</b><small>NPC roles, invitations, and local resource contributions</small></span><ArrowRight size={14}/></button>
    <button type="button" className="expedition-open-button" onClick={onOpenExpedition}><Swords size={14}/><span><b>Training &amp; expeditions</b><small>Optional repeatable single-player activity</small></span><ArrowRight size={14}/></button>
  </section>;
}

function ExpeditionModal({onClose,onOpenBuildings}:{onClose:()=>void;onOpenBuildings:()=>void}) {
  const buildings=useGame((s)=>s.buildings);
  const scouts=useGame((s)=>s.scouts);
  const trainingUntil=useGame((s)=>s.scoutTrainingUntil);
  const elixir=useGame((s)=>s.elixir);
  const attempts=useGame((s)=>s.expeditionAttemptsToday);
  const attemptDay=useGame((s)=>s.expeditionDay);
  const lastAt=useGame((s)=>s.lastExpeditionAt);
  const lastResult=useGame((s)=>s.lastExpeditionResult);
  const infiltrationTrophies=useGame((s)=>s.infiltrationTrophies);
  const pending=useGame((s)=>s.actionPending);
  const train=useGame((s)=>s.trainScout);
  const run=useGame((s)=>s.runExpedition);
  const runInfiltration=useGame((s)=>s.runInfiltration);
  const [deployed,setDeployed]=React.useState(1);
  const [targetId,setTargetId]=React.useState<InfiltrationTargetId>('build_lane');
  const [strategyId,setStrategyId]=React.useState<InfiltrationStrategyId>('patch_validation');
  const [now,setNow]=React.useState(()=>Date.now());
  const [feedback,setFeedback]=React.useState('');
  React.useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  React.useEffect(()=>{const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};window.addEventListener('keydown',closeOnEscape);return()=>window.removeEventListener('keydown',closeOnEscape);},[onClose]);
  const guild=buildings.find((building)=>building.type==='automation_guild');
  const trainingRemaining=Math.max(0,(trainingUntil??0)-now);
  const day=utcDayKey(now);
  const gate=evaluateExpedition({guildOnline:guild?.status==='active',scouts,trainingUntil,lastExpeditionAt:lastAt,attemptsToday:attempts,attemptDay},deployed,now);
  const trainDisabled=pending||!guild||guild.status!=='active'||trainingRemaining>0||scouts>=SCOUT.capacity||elixir<SCOUT.trainingCostElixir;
  const trainingStatus=!guild?'Build the Automation Guild to unlock Scout training.':guild.status==='constructing'?'Finish Automation Guild construction first.':trainingRemaining>0?`Training completes in ${Math.ceil(trainingRemaining/1000)} seconds.`:scouts>=SCOUT.capacity?`Army capacity reached (${SCOUT.capacity}). Deploy a Scout before training more.`:elixir<SCOUT.trainingCostElixir?`Need ${SCOUT.trainingCostElixir} Elixir to train a Scout.`:'One Scout takes 12 seconds and costs 30 Elixir.';
  const handleTrain=async()=>{const message=await train();setFeedback(message??'Scout training started. The unit will join your saved army when its timer finishes.');};
  const handleDeploy=async()=>{const result=await run(deployed);if(result.status==='blocked'){setFeedback(result.message);return;}const summary=result.summary;setFeedback(summary.outcome==='victory'?`Victory. ${summary.survivors} Scout returned; ${summary.reward.xp} XP, ${summary.reward.buildPower} BuildPower, and ${summary.reward.gold} Gold were added.`:`The camp held. Your Scouts lost the engagement; no victory reward was granted. Retrain and try a stronger deployment.`);};
  const handleInfiltration=async()=>{const result=await runInfiltration(targetId,strategyId,deployed);if(result.status==='blocked'){setFeedback(result.message);return;}const summary=result.summary;if(summary.activity!=='infiltration'){setFeedback('The saved operation result was not an infiltration drill.');return;}setFeedback(summary.outcome==='victory'?`Sandbox drill succeeded against ${summary.targetName}. +${summary.trophiesEarned} trophies, ${summary.reward.xp} XP, ${summary.reward.buildPower} BuildPower, and ${summary.reward.gold} Gold.`:`The sandbox defenses held at ${summary.targetName}. No rewards or trophies were earned; the result is saved for review.`);};
  return <div className="learning-overlay expedition-overlay" role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="learning-dialog expedition-dialog" role="dialog" aria-modal="true" aria-labelledby="expedition-title">
      <header className="learning-heading"><div><span className="dock-kicker">SINGLE-PLAYER TRAINING GROUND</span><h2 id="expedition-title">Train &amp; deploy Scouts</h2><p>{EXPEDITION_RULES.description}</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close training and expedition panel"><X size={19}/></button></header>
      {!guild?<div className="expedition-locked"><Users size={23}/><h3>Open the Automation Guild</h3><p>It is an optional village structure. BuildPower cost: 10. Scouts train there for a repeatable, deterministic encounter.</p><button type="button" className="primary-action" onClick={onOpenBuildings}>Open building catalogue<ArrowRight size={15}/></button></div>:<>
        <section className="expedition-section"><div className="expedition-section-heading"><div><small>TRAINING ROSTER</small><h3>Scout</h3></div><span className="expedition-count"><Users size={15}/>{scouts} / {SCOUT.capacity}</span></div>
          <p>A low-cost recon unit. Each Scout contributes {SCOUT.strength} deployment strength. Training is saved as a finish timestamp, so a refresh does not restart it.</p>
          {trainingRemaining>0&&<div className="training-progress" role="status"><Timer size={14}/> Training in progress · {Math.ceil(trainingRemaining/1000)}s remaining</div>}
          <button type="button" className="primary-action" onClick={()=>{void handleTrain();}} disabled={trainDisabled}><Users size={15}/>{pending?'Saving…':trainingRemaining>0?'Scout is training':`Train Scout · ${SCOUT.trainingCostElixir} Elixir`}</button>
          <small className="expedition-hint">{trainingStatus}</small>
        </section>
        <section className="expedition-section"><div className="expedition-section-heading"><div><small>REPEATABLE ENCOUNTER</small><h3>{EXPEDITION_RULES.title}</h3></div><span className="expedition-count"><Swords size={15}/>{attemptDay===day?attempts:0} / {EXPEDITION_RULES.attemptsPerUtcDay} today</span></div>
          <p>Threat strength: {EXPEDITION_RULES.threat}. One Scout has strength {SCOUT.strength}; two can overpower the camp. Victory costs at least one Scout, while a failed deployment loses every deployed unit.</p>
          <div className="deployment-choice" role="group" aria-label="Choose Scouts to deploy">{[1,2,3].map((count)=><button type="button" key={count} className={cn('deployment-option',deployed===count&&'selected')} disabled={count>scouts} onClick={()=>{setDeployed(count);setFeedback('');}}>{count} Scout{count===1?'':'s'}<small>Strength {count*SCOUT.strength}</small></button>)}</div>
          <button type="button" className="expedition-deploy" disabled={pending||!gate.ready} onClick={()=>{void handleDeploy();}}><Swords size={16}/>{pending?'Resolving…':'Start expedition'}</button>
          {gate.ready===false&&<small className="expedition-hint" role="status">{gate.message}</small>}
          <small className="expedition-hint">Victory reward: {EXPEDITION_RULES.reward.xp} XP, {EXPEDITION_RULES.reward.buildPower} BuildPower, and up to {EXPEDITION_RULES.reward.gold} Gold. Eight attempts per UTC day; 30-second recovery between attempts.</small>
        </section>
        <section className="expedition-section infiltration-section"><div className="expedition-section-heading"><div><small>AUTHORIZED SANDBOX EXERCISE</small><h3>Pipeline infiltration drill</h3></div><span className="expedition-count"><Shield size={14}/>{infiltrationTrophies} trophies</span></div>
          <p>This fictional, single-player drill runs only against fixed game targets. Select a target and a defensive review strategy; no network, real pipeline, or outside system is contacted.</p>
          <div className="infiltration-targets" role="group" aria-label="Choose a fictional sandbox target">{(Object.keys(INFILTRATION_TARGETS) as InfiltrationTargetId[]).map((id)=>{const target=INFILTRATION_TARGETS[id];return <button type="button" key={id} className={cn('infiltration-choice',targetId===id&&'selected')} aria-pressed={targetId===id} onClick={()=>{setTargetId(id);setFeedback('');}}><b>{target.name}</b><small>Defense {target.defense} · +{target.trophies} trophies on success</small></button>;})}</div>
          <div className="infiltration-strategies" role="group" aria-label="Choose a defensive review strategy">{(Object.keys(INFILTRATION_STRATEGIES) as InfiltrationStrategyId[]).map((id)=>{const strategy=INFILTRATION_STRATEGIES[id];const recommended=INFILTRATION_TARGETS[targetId].recommendedStrategy===id;return <button type="button" key={id} className={cn('strategy-choice',strategyId===id&&'selected')} aria-pressed={strategyId===id} onClick={()=>{setStrategyId(id);setFeedback('');}}><b>{strategy.name}{recommended?' · matches target':''}</b><small>{strategy.description}{recommended?' Matching review adds 3 strength.':' No scenario bonus.'}</small></button>;})}</div>
          <div className="deployment-choice" role="group" aria-label="Choose Scouts for the sandbox drill">{[1,2,3].map((count)=><button type="button" key={count} className={cn('deployment-option',deployed===count&&'selected')} disabled={count>scouts} onClick={()=>{setDeployed(count);setFeedback('');}}>{count} Scout{count===1?'':'s'}<small>Strength {count*SCOUT.strength}</small></button>)}</div>
          <small className="expedition-hint">Strength is {SCOUT.strength} per deployed Scout, plus 3 for a matching review. Results are deterministic. The drill shares the expedition's 30-second recovery and eight-attempt UTC limit.</small>
          <button type="button" className="expedition-deploy infiltration-deploy" disabled={pending||!gate.ready} onClick={()=>{void handleInfiltration();}}><Shield size={16}/>{pending?'Resolving…':'Run authorized sandbox drill'}</button>
          {gate.ready===false&&<small className="expedition-hint" role="status">{gate.message}</small>}
        </section>
        {lastResult&&<div className={cn('expedition-result',lastResult.outcome==='victory'?'won':'lost')} role="status"><strong>Last result: {lastResult.activity==='infiltration'?'Sandbox drill':'Expedition'} · {lastResult.outcome==='victory'?'Victory':'Defeat'}</strong><span>{lastResult.activity==='infiltration'?`${lastResult.targetName} · ${lastResult.strategyId.replaceAll('_',' ')} · ${lastResult.trophiesEarned} trophies earned · `:''}Deployed {lastResult.deployed} · strength {lastResult.strength}/{lastResult.threat} · {lastResult.survivors} returned</span></div>}
        {feedback&&<div className="learning-feedback" role="status">{feedback}</div>}
      </>}
    </section>
  </div>;
}

function RepositoryNetworkModal({onClose}:{onClose:()=>void}) {
  const buildings=useGame((s)=>s.buildings);
  const data=useGame((s)=>s.data);
  const chapterProgress=useGame((s)=>s.chapterProgress);
  const activeFork=useGame((s)=>s.activeRepositoryFork);
  const forkedRepositories=useGame((s)=>s.forkedRepositories);
  const claimPending=useGame((s)=>s.claimPending);
  const startFork=useGame((s)=>s.startRepositoryFork);
  const completeFork=useGame((s)=>s.completeRepositoryFork);
  const hq=headquartersLevel(buildings);
  const [selected,setSelected]=React.useState<RepositoryId>('web_starter');
  const [now,setNow]=React.useState(()=>Date.now());
  const [feedback,setFeedback]=React.useState('');
  React.useEffect(()=>{
    if(!activeFork)return;
    const timer=window.setInterval(()=>setNow(Date.now()),250);
    return ()=>window.clearInterval(timer);
  },[activeFork?.repositoryId,activeFork?.startedAt]);
  const current=REPOSITORY_NETWORK[selected];
  const currentUnlocked=hq>=current.headquartersLevel;
  const gitRewardClaimed=chapterProgress.git.rewardClaimed;
  const dataCap=devopsResourceCapacities(buildings,now).data;
  const canPayData=data>=current.dataCost;
  const simulation=activeFork?snapshotRepositoryFork(activeFork,now):null;
  const progress=simulation?Math.min(100,simulation.elapsedMs/REPOSITORY_FORK_DURATION_MS*100):0;
  const handleStart=()=>setFeedback(startFork(selected));
  const handleComplete=async()=>{
    if(!activeFork)return;
    const definition=REPOSITORY_NETWORK[activeFork.repositoryId];
    if(await completeFork(activeFork.repositoryId,Date.now())) setFeedback(`Simulated fork complete. +${definition.reward.buildPower} BuildPower, up to +${definition.reward.data} Data, and +${definition.reward.xp} XP.`);
    else setFeedback('The fork is not ready to complete or its cloud save could not be confirmed.');
  };
  return <div className="modal-backdrop repository-backdrop" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="repository-dialog" role="dialog" aria-modal="true" aria-labelledby="repository-title">
      <header className="learning-heading"><div><span className="dock-kicker">REPOSITORY NETWORK · GAME MODE</span><h2 id="repository-title">Fork an educational repository</h2><p>Select a demo project, inspect its focus, then run the saved fork simulation.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close repository network"><X size={19}/></button></header>
      <div className="repository-simulation-note"><GitBranch size={14}/> Simulation only. This does not contact GitHub or create an external fork.</div>
      <div className="repository-grid">
        <div className="repository-list">{(Object.keys(REPOSITORY_NETWORK) as RepositoryId[]).map((id)=>{
          const repository=REPOSITORY_NETWORK[id];
          const locked=hq<repository.headquartersLevel;
          const complete=forkedRepositories.includes(id);
          return <button type="button" key={id} className={cn('repository-choice',selected===id&&'selected')} onClick={()=>setSelected(id)}>
            <span className="repository-choice-icon"><GitBranch size={15}/></span><span><b>{repository.name}</b><small>{locked?`Requires Town Hall ${repository.headquartersLevel}`:complete?'Fork saved in this village':`Town Hall ${repository.headquartersLevel} repository`}</small></span><strong>{complete?'DONE':locked?'LOCKED':'OPEN'}</strong>
          </button>;
        })}</div>
        <article className="repository-detail"><small>EDUCATIONAL DEMO</small><h3>{current.name}</h3><p>{current.focus}</p><div className="repository-benefit">Cost · {current.dataCost} Data<br/>Completion reward · {current.reward.buildPower} BuildPower · up to {current.reward.data} Data · {current.reward.xp} XP</div><small className="resource-balance-note">Git Base Data storage · {Math.floor(data)} / {dataCap}{!gitRewardClaimed?' · Complete Git Fundamentals to earn Data':''}</small>
          {forkedRepositories.includes(selected)&&!activeFork&&<div className="repository-complete-note"><CheckCircle2 size={14}/> This one-time fork reward has already been collected.</div>}
          {activeFork&&<div className="repository-operation"><div className="repository-operation-heading"><b>ACTIVE FORK · {REPOSITORY_NETWORK[activeFork.repositoryId].name}</b><span>{simulation?.ready?'READY':`${Math.floor(progress)}%`}</span></div><div className="daily-mission-track"><i style={{width:`${progress}%`}}/></div><div className="repository-terminal"><small>SIMULATED TERMINAL OUTPUT</small>{simulation?.stages.filter((stage)=>stage.terminal).map((stage)=><code key={stage.id}>{stage.terminal}</code>)}</div>{simulation?.ready&&<button type="button" className="primary-action" disabled={claimPending} onClick={()=>void handleComplete()}>Complete simulated fork</button>}</div>}
          {!activeFork&&!forkedRepositories.includes(selected)&&<button type="button" className="primary-action" disabled={!gitRewardClaimed||!currentUnlocked||!canPayData||claimPending} onClick={handleStart}>{!gitRewardClaimed?'Complete Git Fundamentals first':!currentUnlocked?`Unlock at Town Hall ${current.headquartersLevel}`:canPayData?'Start simulated fork':`Need ${current.dataCost} Data to fork`}</button>}
          {feedback&&<small className="repository-feedback" role="status">{feedback}</small>}
        </article>
      </div>
      <div className="repository-concepts"><b>What the operation represents</b><span><strong>Fork</strong> creates your own copy of a source project.</span><span><strong>Upstream</strong> keeps a reference to the original project.</span><span><strong>Branch</strong> lets you work on changes separately before syncing.</span></div>
    </section>
  </div>;
}

function DockerYardModal({onClose}:{onClose:()=>void}) {
  const buildings=useGame((s)=>s.buildings);
  const activeBuild=useGame((s)=>s.activeContainerImageBuild);
  const containerImages=useGame((s)=>s.containerImages);
  const runningContainers=useGame((s)=>s.runningContainers);
  const containers=useGame((s)=>s.containers);
  const activityLog=useGame((s)=>s.containerActivityLog);
  const claimPending=useGame((s)=>s.claimPending);
  const startBuild=useGame((s)=>s.startContainerImageBuild);
  const completeBuild=useGame((s)=>s.completeContainerImageBuild);
  const runContainer=useGame((s)=>s.runContainer);
  const stopContainer=useGame((s)=>s.stopContainer);
  const yardOnline=buildings.some((building)=>building.type==='docker_yard'&&building.status==='active');
  const [now,setNow]=React.useState(()=>Date.now());
  const [feedback,setFeedback]=React.useState('');
  const containerCap=devopsResourceCapacities(buildings,now).containers;
  React.useEffect(()=>{
    if(!activeBuild)return;
    const timer=window.setInterval(()=>setNow(Date.now()),250);
    return ()=>window.clearInterval(timer);
  },[activeBuild?.imageId,activeBuild?.startedAt]);
  const buildSnapshot=activeBuild?snapshotContainerImageBuild(activeBuild,now):null;
  const buildProgress=buildSnapshot?Math.min(100,buildSnapshot.elapsedMs/CONTAINER_IMAGE_BUILD_MS*100):0;
  const handleCompleteBuild=async(imageId:ContainerImageId)=>{
    if(await completeBuild(imageId,Date.now()))setFeedback(`Built ${CONTAINER_IMAGES[imageId].imageTag} in the game simulation and received 1 container deployment credit.`);
    else setFeedback('The simulated image build is not ready or its cloud save could not be confirmed.');
  };
  return <div className="modal-backdrop repository-backdrop" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="repository-dialog docker-dialog" role="dialog" aria-modal="true" aria-labelledby="docker-yard-title">
      <header className="learning-heading"><div><span className="dock-kicker">DOCKER YARD · TRAINING MODE</span><h2 id="docker-yard-title">Images &amp; containers</h2><p>Build a training image, then run or stop its simulated container.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close Docker Yard"><X size={19}/></button></header>
      <div className="repository-simulation-note"><Box size={14}/> Game simulation only. No Docker daemon, image registry, or host container is accessed.</div>
      <div className="repository-benefit">Container deployment credits · {containers} / {containerCap}<br/>A completed image build grants 1 credit; starting a container spends 1. Stopping it does not refund the credit.</div>
      {!yardOnline&&<div className="repository-feedback">The Docker Yard must be active before you can build or run a training image.</div>}
      <div className="container-image-grid">{(Object.keys(CONTAINER_IMAGES) as ContainerImageId[]).map((id)=>{
        const image=CONTAINER_IMAGES[id];
        const built=containerImages.includes(id);
        const running=runningContainers.includes(id);
        const buildingThis=activeBuild?.imageId===id;
        return <article className="container-image-card" key={id}>
          <div className="container-image-heading"><div><small>SIMULATED IMAGE</small><h3>{image.name}</h3></div><span className={cn('container-state',running?'running':built?'built':buildingThis?'building':'empty')}>{running?'RUNNING':built?'BUILT':buildingThis?'BUILDING':'NOT BUILT'}</span></div>
          <code>{image.imageTag}</code><p>{image.description}</p>
          <div className="container-specs"><span>Port · {image.portMapping}</span><span>Environment · {image.environment}</span></div>
          {!built&&!buildingThis&&<button type="button" className="primary-action" disabled={!yardOnline||Boolean(activeBuild)||claimPending} onClick={()=>setFeedback(startBuild(id))}>Build image · {image.buildPowerCost} BP · {image.goldCost} Gold</button>}
          {buildingThis&&buildSnapshot&&<div className="container-build-progress"><div><b>{buildSnapshot.ready?'Image build ready':`Building image · ${Math.floor(buildProgress)}%`}</b><span>{buildSnapshot.ready?'Ready':buildSnapshot.activeStage}</span></div><div className="daily-mission-track"><i style={{width:`${buildProgress}%`}}/></div><div className="repository-terminal">{buildSnapshot.stages.filter((stage)=>stage.terminal).map((stage)=><code key={stage.id}>{stage.terminal}</code>)}</div>{buildSnapshot.ready&&<button type="button" className="primary-action" disabled={claimPending} onClick={()=>void handleCompleteBuild(id)}>Complete image build</button>}</div>}
          {built&&<button type="button" className={running?'secondary-action':'primary-action'} disabled={!yardOnline||claimPending||(!running&&containers<1)} onClick={()=>setFeedback(running?stopContainer(id):runContainer(id))}>{running?'Stop container':containers>0?'Run container':'No deployment credit'}</button>}
        </article>;
      })}</div>
      <div className="repository-terminal docker-activity"><small>RECENT SIMULATED ACTIVITY</small>{activityLog.length?activityLog.slice(-5).reverse().map((entry,index)=><code key={`${entry}-${index}`}>SIMULATION: {entry}</code>):<code>SIMULATION: No image or container actions recorded yet.</code>}</div>
      {feedback&&<small className="repository-feedback" role="status">{feedback}</small>}
    </section>
  </div>;
}

function EconomyModal({onClose,onOpenBuildings}:{onClose:()=>void;onOpenBuildings:()=>void}) {
  const buildings=useGame((s)=>s.buildings);
  const seeds=useGame((s)=>s.cropSeeds);
  const crops=useGame((s)=>s.cropInventory);
  const products=useGame((s)=>s.processedInventory);
  const plots=useGame((s)=>s.farmPlots);
  const gold=useGame((s)=>s.gold);
  const job=useGame((s)=>s.processingJob);
  const fulfilled=useGame((s)=>s.ordersFulfilled);
  const plant=useGame((s)=>s.plantCrop);
  const harvest=useGame((s)=>s.harvestCrop);
  const startProcessing=useGame((s)=>s.startProcessing);
  const collectProcessed=useGame((s)=>s.collectProcessed);
  const sellCrop=useGame((s)=>s.sellCrop);
  const sellProduct=useGame((s)=>s.sellProduct);
  const fulfillOrder=useGame((s)=>s.fulfillOrder);
  const [tab,setTab]=React.useState<'farm'|'workshop'|'orders'>('farm');
  const [now,setNow]=React.useState(()=>Date.now());
  const [feedback,setFeedback]=React.useState('');
  React.useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  React.useEffect(()=>{const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};window.addEventListener('keydown',closeOnEscape);return()=>window.removeEventListener('keydown',closeOnEscape);},[onClose]);
  const farm=buildings.find((building)=>building.type==='crop_farm');
  const workshop=buildings.find((building)=>building.type==='processing_workshop');
  const goldCap=BASE_STORAGE_CAPACITY+buildings.filter((building)=>building.type==='gold_storage'&&building.status==='active').reduce((total,building)=>total+(BUILDING_CATALOG.gold_storage.capacityBonus??0)*building.level,0);
  const goldSpace=Math.max(0,goldCap-gold);
  const totalCrops=Object.values(crops).reduce((sum,value)=>sum+value,0);
  const totalProducts=Object.values(products).reduce((sum,value)=>sum+value,0);
  const report=(message:string|null)=>setFeedback(message??'Action completed and saved.');
  const cropLines=(order:typeof VILLAGE_ORDERS[OrderId])=>Object.entries(order.cropRequirements).map(([id,amount])=>({label:CROPS[id as CropId].name,have:crops[id as CropId],need:amount??0}));
  const productLines=(order:typeof VILLAGE_ORDERS[OrderId])=>Object.entries(order.productRequirements).map(([id,amount])=>({label:PROCESSING_RECIPES[id as ProcessedGoodId].name,have:products[id as ProcessedGoodId],need:amount??0}));
  return <div className="learning-overlay economy-overlay" role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="learning-dialog economy-dialog" role="dialog" aria-modal="true" aria-labelledby="economy-title">
      <header className="learning-heading"><div><span className="dock-kicker">GREENFIELD ECONOMY</span><h2 id="economy-title">Farm, workshop &amp; orders</h2><p>Grow reusable crops, turn them into products, and trade village goods for repeatable progression rewards.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close farm and orders"><X size={19}/></button></header>
      <nav className="economy-tabs" aria-label="Village economy sections">
        <button type="button" className={tab==='farm'?'active':''} onClick={()=>{setTab('farm');setFeedback('');}}>Farm</button>
        <button type="button" className={tab==='workshop'?'active':''} onClick={()=>{setTab('workshop');setFeedback('');}}>Processing workshop</button>
        <button type="button" className={tab==='orders'?'active':''} onClick={()=>{setTab('orders');setFeedback('');}}>Order board</button>
      </nav>
      <main className="economy-scroll">
        {tab==='farm'&&<>
          {!farm?<div className="economy-gate"><h3>Build the Crop Farm</h3><p>The starter farm is available for 0 BuildPower after the Git Base is online. It includes three plots and reusable starter seeds.</p><button type="button" className="primary-action" onClick={onOpenBuildings}>Open building catalogue<ArrowRight size={15}/></button></div>:farm.status==='constructing'?<div className="economy-gate"><h3>Crop Farm construction</h3><p>Your three plots become available when the farm finishes building.</p></div>:<>
            <div className="economy-summary"><strong>Crop inventory</strong><span>{totalCrops} / {FARM_RULES.cropCapacity}</span>{Object.entries(CROPS).map(([id,crop])=><span key={id}>{crop.name}: {crops[id as CropId]} · {seeds[id as CropId]} seeds</span>)}</div>
            <div className="farm-plot-grid">{plots.map((plot,index)=>{
              const crop=plot?CROPS[plot.cropId]:null;
              const progress=plot?Math.min(100,Math.max(0,(now-plot.plantedAt)/(plot.readyAt-plot.plantedAt)*100)):0;
              const ready=Boolean(plot&&now>=plot.readyAt);
              return <article className="farm-plot-card" key={index}>
                <div className="farm-plot-heading"><strong>Plot {index+1}</strong><small>{plot?ready?'Ready to harvest':'Growing':'Empty'}</small></div>
                {plot&&crop?<><h3>{crop.name}</h3><div className="farm-progress"><i style={{width:`${progress}%`}}/></div><small className="farm-details">Yield {crop.yield} · sell for {crop.goldPerUnit} Gold each · {Math.max(0,Math.ceil((plot.readyAt-now)/1000))}s remaining</small><button type="button" className="primary-action" disabled={!ready} onClick={()=>report(harvest(index,now))}>{ready?'Harvest crop':'Growing'}</button></>:<><p>Choose a seed. Harvesting returns one seed for the next cycle.</p><div className="seed-choice-list">{(Object.keys(CROPS) as CropId[]).map((cropId)=><button type="button" key={cropId} disabled={seeds[cropId]<1} onClick={()=>report(plant(index,cropId,now))}><b>{CROPS[cropId].name}</b><small>{CROPS[cropId].yield} crop · {Math.ceil(CROPS[cropId].growthMs/1000)}s · {seeds[cropId]} seeds</small></button>)}</div></>}
              </article>;
            })}</div>
            <div className="economy-inventory-list"><strong>Sell harvested crops</strong>{(Object.keys(CROPS) as CropId[]).map((cropId)=><div key={cropId}><span>{CROPS[cropId].name} · {crops[cropId]} in storage</span><button type="button" disabled={crops[cropId]<1} onClick={()=>report(sellCrop(cropId,crops[cropId],now))}>Sell all</button></div>)}</div>
          </>}
        </>}
        {tab==='workshop'&&<>
          {!workshop?<div className="economy-gate"><h3>Processing Workshop is optional</h3><p>Build it to turn crops into higher-value flour, jam, and herbal tonic. Raw crop orders remain available without it.</p><button type="button" className="primary-action" onClick={onOpenBuildings}>Open building catalogue<ArrowRight size={15}/></button></div>:workshop.status==='constructing'?<div className="economy-gate"><h3>Workshop construction</h3><p>Processing recipes unlock when construction completes.</p></div>:<>
            <div className="economy-summary"><strong>Processed goods</strong><span>{totalProducts} / {FARM_RULES.productCapacity} storage · workshop level {workshop.level}</span>{(Object.keys(PROCESSING_RECIPES) as ProcessedGoodId[]).map((id)=><span key={id}>{PROCESSING_RECIPES[id].name}: {products[id]}</span>)}</div>
            {job&&<section className="processing-job"><div><strong>{PROCESSING_RECIPES[job.recipeId].name} in progress</strong><small>{now>=job.readyAt?'Ready to collect':`${Math.ceil((job.readyAt-now)/1000)} seconds remain`}</small></div><button type="button" className="primary-action" disabled={now<job.readyAt} onClick={()=>report(collectProcessed(now))}>{now>=job.readyAt?'Collect product':'Processing'}</button></section>}
            <div className="recipe-grid">{(Object.keys(PROCESSING_RECIPES) as ProcessedGoodId[]).map((recipeId)=>{const recipe=PROCESSING_RECIPES[recipeId];const enough=crops[recipe.inputCrop]>=recipe.inputAmount;return <article className="recipe-card" key={recipeId}><h3>{recipe.name}</h3><p>{recipe.inputAmount} {CROPS[recipe.inputCrop].name} → {recipe.outputAmount} product · {Math.ceil(recipe.durationMs/workshop.level/1000)}s</p><small>Sell value: {recipe.goldPerUnit} Gold each</small><button type="button" className="primary-action" disabled={Boolean(job)||!enough} onClick={()=>report(startProcessing(recipeId,now))}>{job?'Workshop busy':`Start · ${recipe.inputAmount} ${CROPS[recipe.inputCrop].name}`}</button><small>{!enough?`Need ${recipe.inputAmount-crops[recipe.inputCrop]} more ${CROPS[recipe.inputCrop].name.toLowerCase()}.`:job?'Finish the current batch first.':'Inputs are available.'}</small></article>;})}</div>
            <div className="economy-inventory-list"><strong>Sell processed goods</strong>{(Object.keys(PROCESSING_RECIPES) as ProcessedGoodId[]).map((goodId)=><div key={goodId}><span>{PROCESSING_RECIPES[goodId].name} · {products[goodId]} in storage</span><button type="button" disabled={products[goodId]<1} onClick={()=>report(sellProduct(goodId,products[goodId],now))}>Sell all</button></div>)}</div>
          </>}
        </>}
        {tab==='orders'&&<div className="order-grid">{(Object.keys(VILLAGE_ORDERS) as OrderId[]).map((orderId)=>{const order=VILLAGE_ORDERS[orderId];const requirements=[...cropLines(order),...productLines(order)];const ready=requirements.every((line)=>line.have>=line.need);const canPayGold=goldSpace>=order.reward.gold;return <article className="order-card" key={orderId}><div className="order-heading"><div><small>REPEATABLE VILLAGE ORDER</small><h3>{order.name}</h3></div><span>× {fulfilled[orderId]}</span></div><p>{order.description}</p><ul>{requirements.map((line)=><li key={line.label} className={line.have>=line.need?'met':''}>{line.label}: {line.have} / {line.need}</li>)}</ul><div className="order-reward">Reward · {order.reward.buildPower} BP · {order.reward.gold} Gold · {order.reward.xp} XP</div><button type="button" className="primary-action" disabled={!ready||!canPayGold} onClick={()=>report(fulfillOrder(orderId,now))}>{!ready?'Gather listed goods':canPayGold?'Fulfil order':'Free Gold storage first'}</button>{!ready&&<small>Harvest crops or complete the matching workshop recipe first.</small>}{ready&&!canPayGold&&<small>Free {order.reward.gold-goldSpace} Gold of storage; your goods will remain safe until delivery.</small>}</article>;})}</div>}
        {feedback&&<div className="learning-feedback" role="status">{feedback}</div>}
      </main>
    </section>
  </div>;
}

function TechPanel({onOpenLearning,onShowInspection}:{onOpenLearning:OpenLearning;onShowInspection:()=>void}) {
  const selectedId = useGame((s) => s.selectedId);
  const buildings = useGame((s) => s.buildings);
  const chapterProgress = useGame((s) => s.chapterProgress);
  const gitClaimed = useGame((s) => s.missionGitClaimed);
  const cicdClaimed = useGame((s) => s.missionCicdClaimed);
  const git = buildings.find((building) => building.type === 'git_base');
  const workshop = buildings.find((building) => building.type === 'pipeline_workshop');
  const dockerYard = buildings.find((building) => building.type === 'docker_yard');
  const hq = headquartersLevel(buildings);
  const activeChapter: ChapterId = hq >= 3 ? 'docker' : hq >= 2 ? 'cicd' : 'git';
  const gitStatus = !git ? 'Build Git Base' : git.status === 'queued' ? 'Waiting for a builder' : git.status === 'constructing' ? 'Under construction' : !gitClaimed ? 'Claim First Sprint reward' : chapterProgress.git.rewardClaimed ? 'Chapter complete' : 'Learning chapter';
  const cicdStatus = hq < 2 ? 'Requires HQ 2' : !workshop ? 'Build Pipeline Workshop' : workshop.status === 'queued' ? 'Waiting for a builder' : workshop.status === 'constructing' ? 'Under construction' : !cicdClaimed ? 'Claim CI/CD milestone' : chapterProgress.cicd.rewardClaimed ? 'Chapter complete' : 'Learning chapter';
  const dockerStatus = hq < 3 ? 'Requires HQ 3' : !dockerYard ? 'Build Docker Yard' : dockerYard.status === 'queued' ? 'Waiting for a builder' : dockerYard.status === 'constructing' ? 'Under construction' : chapterProgress.docker.rewardClaimed ? 'Chapter complete' : 'Learning chapter';
  return <aside className="tech-card"><div className="tech-title"><Workflow size={16}/><span>DEVOPS ROADMAP</span></div>
    <button type="button" className={cn('tech-step',gitClaimed&&chapterProgress.git.rewardClaimed?'done':'ready')} onClick={() => onOpenLearning('lesson','git')}><span className="tech-dot"><GitBranch size={14}/></span><span><b>Git Fundamentals</b><small>{gitStatus}</small></span>{chapterProgress.git.rewardClaimed&&<CheckCircle2 size={15}/>}</button>
    <button type="button" className={cn('tech-step',hq>=2?'ready':'locked')} onClick={() => onOpenLearning('lesson','cicd')}><span className="tech-dot">{hq>=2?<Workflow size={14}/>:<Lock size={13}/>}</span><span><b>CI / CD · Jenkins</b><small>{cicdStatus}</small></span>{chapterProgress.cicd.rewardClaimed&&<CheckCircle2 size={15}/>}</button>
    <button type="button" className={cn('tech-step',hq>=3?'ready':'locked')} onClick={() => onOpenLearning('lesson','docker')}><span className="tech-dot">{hq>=3?<Box size={14}/>:<Lock size={13}/>}</span><span><b>Docker / containers</b><small>{dockerStatus}</small></span>{chapterProgress.docker.rewardClaimed&&<CheckCircle2 size={15}/>}</button>
    <div className="tech-step locked"><span className="tech-dot"><Lock size={13}/></span><span><b>Cloud / deployment</b><small>Preview only · not playable yet</small></span></div>
     <button className="roadmap-button" onClick={() => onOpenLearning('lesson',activeChapter)}><BookOpen size={13}/> Open current lesson</button>
     {selectedId&&<button type="button" className="roadmap-button" onClick={onShowInspection}>Return to building inspection</button>}
  </aside>;
}

function FocusButton() { const focus=useGame((s)=>s.requestFocus);return <button className="focus-button" title="Focus headquarters" onClick={focus}><Crosshair size={18}/><span>FOCUS HQ</span></button>; }

function ArmyModal({onClose,onOpenBuildings}:{onClose:()=>void;onOpenBuildings:()=>void}) {
  const buildings = useGame((s) => s.buildings);
  const elixir = useGame((s) => s.elixir);
  const army = useGame((s) => s.army);
  const trainingQueue = useGame((s) => s.trainingQueue);
  const trainTroop = useGame((s) => s.trainTroop);
  const cancelTraining = useGame((s) => s.cancelTraining);
  const [now, setNow] = React.useState(() => Date.now());
  const [feedback, setFeedback] = React.useState('');
  React.useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(timer); }, []);
  React.useEffect(() => { const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', closeOnEscape); return () => window.removeEventListener('keydown', closeOnEscape); }, [onClose]);
  const prevQueueLength = React.useRef(trainingQueue.length);
  React.useEffect(() => {
    if (prevQueueLength.current > 0 && trainingQueue.length === 0 && feedback.startsWith('Training started')) {
      setFeedback('Training complete — your troops joined the army.');
    }
    prevQueueLength.current = trainingQueue.length;
  }, [trainingQueue.length, feedback]);
  const barracks = buildings.find((building) => building.type === 'barracks');
  const barracksOnline = barracks?.status === 'active';
  const capacity = armyCapacity(buildings);
  const used = armyHousing(army) + queuedHousing(trainingQueue);
  const armyCount = Object.values(army).reduce((total, count) => total + (count ?? 0), 0);
  const hq = headquartersLevel(buildings);
  const snapshot = useGame.getState();
  const report = (message: string | null) => setFeedback(message ?? 'Training started — watch the queue.');
  return <div className="learning-overlay economy-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="learning-dialog economy-dialog" role="dialog" aria-modal="true" aria-labelledby="army-title">
      <header className="learning-heading"><div><span className="dock-kicker">DEVOPS ARMY</span><h2 id="army-title">Army &amp; training</h2><p>Train DevOps troops in the Barracks. Finished troops join your army and will fight in battles.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close army and training"><X size={19}/></button></header>
      <main className="economy-scroll">
        {!barracks ? <div className="economy-gate"><h3>Build the Barracks</h3><p>Troops train in the Barracks — 100 BuildPower, available once the Git Base is online. Your army starts with 20 housing at Barracks level 1.</p><button type="button" className="primary-action" onClick={onOpenBuildings}>Open building catalogue<ArrowRight size={15}/></button></div>
        : !barracksOnline ? <div className="economy-gate"><h3>Barracks construction</h3><p>Troop training unlocks when the Barracks finishes building.</p></div>
        : <>
          <div className="economy-summary"><strong>Army</strong><span>{armyCount} troops · {used} / {capacity} housing</span><span>Elixir: {Math.floor(elixir)}</span></div>
          <div className="farm-progress" aria-label="Army housing"><i style={{ width: `${capacity > 0 ? Math.min(100, (used / capacity) * 100) : 0}%` }} /></div>
          {trainingQueue.length > 0 && <div className="economy-inventory-list"><strong>Training queue</strong>{trainingQueue.map((item, index) => {
            const troop = TROOP_CATALOG[item.troopId];
            const startedAt = item.finishesAt - troop.trainingMs;
            const progress = Math.min(100, Math.max(0, ((now - startedAt) / troop.trainingMs) * 100));
            const remaining = Math.max(0, Math.ceil((item.finishesAt - now) / 1000));
            return <div key={`${item.troopId}-${item.finishesAt}`}><span>{troop.name} · {remaining}s left</span><div className="farm-progress" style={{ flex: 1 }}><i style={{ width: `${progress}%` }} /></div><button type="button" onClick={() => report(cancelTraining(index))}>Cancel</button></div>;
          })}</div>}
          <div className="farm-plot-grid">{(Object.keys(TROOP_CATALOG) as TroopId[]).map((troopId) => {
            const troop = TROOP_CATALOG[troopId];
            const locked = hq < troop.unlockHeadquartersLevel;
            const err1 = troopTrainingError(snapshot, troopId, 1);
            const err5 = troopTrainingError(snapshot, troopId, 5);
            const inArmy = army[troopId] ?? 0;
            return <article className="farm-plot-card" key={troopId}>
              <div className="farm-plot-heading"><strong>{troop.name}</strong><small>{locked ? `Town Hall ${troop.unlockHeadquartersLevel}` : `${inArmy} in army`}</small></div>
              <p>{troop.description}</p>
              <small className="farm-details">HP {troop.hp} · {troop.dps} dmg/s · speed {troop.speed} · range {troop.range} · {troop.housing} housing · prefers {troop.preferredTarget === 'any' ? 'any target' : troop.preferredTarget}</small>
              <small className="farm-details">{troop.trainingCostElixir} Elixir · {Math.ceil(troop.trainingMs / 1000)}s each</small>
              <div className="seed-choice-list">
                <button type="button" disabled={locked || Boolean(err1)} onClick={() => report(trainTroop(troopId, 1))}><b>Train 1</b><small>{troop.trainingCostElixir} Elixir</small></button>
                <button type="button" disabled={locked || Boolean(err5)} onClick={() => report(trainTroop(troopId, 5))}><b>Train 5</b><small>{troop.trainingCostElixir * 5} Elixir</small></button>
              </div>
              {err1 && !locked && <small className="mission-locked">{err1}</small>}
            </article>;
          })}</div>
          {feedback && <div className="build-feedback" role="status">{feedback}</div>}
        </>}
      </main>
    </section>
  </div>;
}

const OPPONENT_MARKER_LABEL: Record<string, string> = {
  townhall: 'TH', gold_storage: 'GS', elixir_storage: 'ES', gold_mine: 'GM',
  elixir_collector: 'EC', barracks: 'BA', firewall_tower: 'FW', watchtower: 'WT',
};

const OPPONENT_MARKER_COLOR: Record<string, string> = {
  townhall: '#7a5c2e', gold_storage: '#d8a844', elixir_storage: '#9775bd', gold_mine: '#b9814d',
  elixir_collector: '#8f78b5', barracks: '#b0503c', firewall_tower: '#a33d2e', watchtower: '#8c2f2f',
};

function OpponentsModal({onClose,onOpenBattle}:{onClose:()=>void;onOpenBattle:()=>void}) {
  const buildings = useGame((s) => s.buildings);
  const trophies = useGame((s) => s.infiltrationTrophies);
  const army = useGame((s) => s.army);
  const startBattle = useGame((s) => s.startBattle);
  const markOpponentSearched = useGame((s) => s.markOpponentSearched);
  const [query, setQuery] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [battleFeedback, setBattleFeedback] = React.useState('');
  React.useEffect(() => { const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', closeOnEscape); return () => window.removeEventListener('keydown', closeOnEscape); }, [onClose]);
  const hq = headquartersLevel(buildings);
  const results = query.trim() ? searchDemoPlayers(query) : recommendedOpponents(hq, trophies);
  const selected = selectedId ? DEMO_PLAYERS.find((player) => player.id === selectedId) ?? null : null;
  const loot = selected ? opponentLoot(selected) : null;
  const armyCount = Object.values(army).reduce((total, count) => total + (count ?? 0), 0);
  return <div className="learning-overlay economy-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="learning-dialog economy-dialog" role="dialog" aria-modal="true" aria-labelledby="opponents-title">
      <header className="learning-heading"><div><span className="dock-kicker">RIVALS · DEMO OPPONENTS</span><h2 id="opponents-title">Find opponents</h2><p>Search demo players by their unique ID or name, inspect their village, and plan your attack. These are demo profiles, not real online players.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close opponent search"><X size={19}/></button></header>
      <main className="economy-scroll">
        {!selected ? <>
          <div className="economy-summary"><strong>{query.trim() ? 'Search results' : 'Recommended for you'}</strong><span>Your Town Hall {hq} · {trophies} trophies</span></div>
          <input className="opponent-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by ID (CDT-1001) or name…" aria-label="Search opponents by ID or name" />
          {results.length === 0 ? <div className="economy-gate"><h3>No rival found</h3><p>Try a different ID or name. Demo IDs run from CDT-1001 to CDT-1006.</p></div>
          : <div className="economy-inventory-list"><strong>{results.length} rival{results.length === 1 ? '' : 's'}</strong>{results.map((player) => {
            const playerLoot = opponentLoot(player);
            return <div key={player.id}><span><b>{player.name}</b> · {player.id} · LV {player.level} · TH {player.townhallLevel} · {player.trophies} trophies · {opponentDefenses(player)} defenses · loot {playerLoot.gold} Gold / {playerLoot.elixir} Elixir</span><button type="button" onClick={() => { setSelectedId(player.id); markOpponentSearched(); }}>Inspect</button></div>;
          })}</div>}
        </>
        : <>
          <button type="button" className="secondary-action" onClick={() => setSelectedId(null)}>← Back to rivals</button>
          <div className="economy-summary"><strong>{selected.name}</strong><span>{selected.id} · LV {selected.level} · TH {selected.townhallLevel} · {selected.trophies} trophies</span><span>Loot available: {loot?.gold} Gold / {loot?.elixir} Elixir · {opponentDefenses(selected)} defenses</span></div>
          <div className="opponent-grid" aria-label={`${selected.name}'s village layout`}>
            {selected.buildings.map((item, index) => <span key={index} className="opponent-marker" style={{ left: `${((item.gridX + 0.5) / 17) * 100}%`, top: `${((item.gridY + 0.5) / 17) * 100}%`, background: OPPONENT_MARKER_COLOR[item.type] }} title={`${item.type} LV ${item.level} · ${item.hp} HP`}>{OPPONENT_MARKER_LABEL[item.type]}</span>)}
          </div>
          <div className="economy-inventory-list"><strong>Buildings ({selected.buildings.length})</strong>{selected.buildings.map((item, index) => <div key={index}><span>{item.type.replace(/_/g, ' ')} · LV {item.level} · {item.hp} HP{item.isDefense ? ` · defense ${item.dps} dmg/s, range ${item.range}` : ''}{item.lootGold > 0 ? ` · holds ${item.lootGold} Gold` : ''}{item.lootElixir > 0 ? ` · holds ${item.lootElixir} Elixir` : ''}</span></div>)}</div>
          <button type="button" className="primary-action" disabled={armyCount === 0} onClick={() => { const error = startBattle(selected.id); if (error) setBattleFeedback(error); else onOpenBattle(); }}>Attack {selected.name}<Swords size={15}/></button>
          {armyCount === 0 && <small className="mission-locked">Your army is empty — train troops in the Barracks first.</small>}
          {battleFeedback && <div className="build-feedback" role="status">{battleFeedback}</div>}
        </>}
      </main>
    </section>
  </div>;
}

function BattleScreen({onClose}:{onClose:()=>void}) {
  const battle = useGame((s) => s.battle);
  const advanceBattle = useGame((s) => s.advanceBattle);
  const deployBattleTroop = useGame((s) => s.deployBattleTroop);
  const endBattleEarly = useGame((s) => s.endBattleEarly);
  const finishBattle = useGame((s) => s.finishBattle);
  const [selectedTroop, setSelectedTroop] = React.useState<TroopId | null>(null);
  const [reward, setReward] = React.useState<BattleReward | null>(null);
  const [battleOver, setBattleOver] = React.useState(false);
  const [deployFeedback, setDeployFeedback] = React.useState('');
  const status = battle?.status;
  // Wall-clock steps: a throttled tab must not slow the game clock down.
  React.useEffect(() => {
    if (status !== 'fighting') return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const dt = Math.min(1, Math.max(0, (now - last) / 1000));
      last = now;
      advanceBattle(dt);
    }, 100);
    return () => window.clearInterval(timer);
  }, [status, advanceBattle]);
  const ended = status === 'won' || status === 'lost';
  React.useEffect(() => {
    if (!ended || reward) return;
    // Remember the battle is over BEFORE finishBattle clears it from the store,
    // or the results modal would never render.
    setBattleOver(true);
    const result = finishBattle();
    if (result) setReward(result);
  }, [ended, reward, finishBattle]);
  const handleDeploy = (gridX: number, gridY: number) => {
    if (!selectedTroop) { setDeployFeedback('Select a troop below, then tap the battlefield to deploy.'); return; }
    const error = deployBattleTroop(selectedTroop, gridX, gridY);
    if (error) { setDeployFeedback(error); return; }
    setDeployFeedback('');
    const remaining = troopsLeftToDeploy(useGame.getState().battle!, selectedTroop);
    if (remaining <= 0) setSelectedTroop(null);
  };
  const stars = battle ? battleStars(battle) : reward?.stars ?? 0;
  const destroyed = battle ? battle.buildings.filter((item) => item.destroyed).length : reward?.destroyed ?? 0;
  const total = battle ? battle.buildings.length : reward?.total ?? 0;
  const minutes = battle ? Math.floor(battle.timeLeft / 60) : 0;
  const seconds = battle ? Math.floor(battle.timeLeft % 60) : 0;
  return <div className="battle-screen" role="dialog" aria-modal="true" aria-label={battle ? `Battle against ${battle.opponent.name}` : 'Battle results'}>
    {battle && <div className="battle-canvas"><BattleCanvas selectedTroop={selectedTroop} onDeploy={handleDeploy} /></div>}
    {battle && <div className="battle-hud">
      <div className="battle-topbar">
        <strong>{battle.opponent.name}</strong>
        <span>★ {stars}/3 · {destroyed}/{total} destroyed</span>
        <span>⏱ {minutes}:{seconds.toString().padStart(2, '0')}</span>
        <span>🪙 {battle.lootGold} Gold · 💧 {battle.lootElixir} Elixir</span>
        {!battleOver && <button type="button" className="secondary-action" onClick={endBattleEarly}>End battle</button>}
      </div>
      {deployFeedback && <div className="build-feedback battle-feedback" role="status">{deployFeedback}</div>}
      {!battleOver && <div className="battle-army-bar">
        {(Object.keys(battle.army) as TroopId[]).filter((troopId) => (battle.army[troopId] ?? 0) > 0).map((troopId) => {
          const left = troopsLeftToDeploy(battle, troopId);
          const troop = TROOP_CATALOG[troopId];
          return <button key={troopId} type="button" className={selectedTroop === troopId ? 'battle-troop selected' : 'battle-troop'} disabled={left <= 0} onClick={() => setSelectedTroop(selectedTroop === troopId ? null : troopId)}><b>{troop.name}</b><small>{left} left</small></button>;
        })}
        {selectedTroop && <span className="battle-hint">Tap the battlefield to deploy {TROOP_CATALOG[selectedTroop].name}.</span>}
        {!selectedTroop && <span className="battle-hint">Select a troop, then tap the battlefield to deploy.</span>}
      </div>}
    </div>}
    {battleOver && reward && <div className="learning-overlay economy-overlay" role="presentation">
      <section className="learning-dialog economy-dialog" role="dialog" aria-modal="true" aria-labelledby="battle-result-title">
        <header className="learning-heading"><div><span className="dock-kicker">BATTLE {reward.stars >= 1 ? 'WON' : 'LOST'}</span><h2 id="battle-result-title">{'★'.repeat(reward.stars)}{'☆'.repeat(3 - reward.stars)} {reward.stars >= 1 ? 'Victory!' : 'Defeat'}</h2><p>{reward.opponentName} · {reward.destroyed}/{reward.total} buildings destroyed</p></div></header>
        <main className="economy-scroll">
          <div className="economy-summary"><strong>Loot banked</strong><span>{reward.goldBanked} Gold · {reward.elixirBanked} Elixir</span>{(reward.goldLost > 0 || reward.elixirLost > 0) && <span>Storage full — {reward.goldLost} Gold and {reward.elixirLost} Elixir could not fit.</span>}<span>+{reward.xpGained} XP{reward.trophiesGained > 0 ? ` · +${reward.trophiesGained} trophies` : ''}</span></div>
          <button type="button" className="primary-action" onClick={onClose}>Return to village<ArrowRight size={15}/></button>
        </main>
      </section>
    </div>}
    {!battle && !battleOver && <div className="learning-overlay economy-overlay"><section className="learning-dialog economy-dialog"><header className="learning-heading"><div><span className="dock-kicker">BATTLE</span><h2>No battle running</h2><p>The battle ended or never started.</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close battle"><X size={19}/></button></header></section></div>}
  </div>;
}

function LearningModal({initialTab,initialChapter,onClose}:{initialTab:LearningTab;initialChapter:ChapterId;onClose:()=>void}) {
  const buildings=useGame((s)=>s.buildings);
  const missionGitClaimed=useGame((s)=>s.missionGitClaimed);
  const missionCicdClaimed=useGame((s)=>s.missionCicdClaimed);
  const chapterProgress=useGame((s)=>s.chapterProgress);
  const [chapter,setChapter]=React.useState<ChapterId>(initialChapter);
  const [tab,setTab]=React.useState<LearningTab>(initialTab);
  const [feedback,setFeedback]=React.useState('');
  const [quizResult,setQuizResult]=React.useState<QuizResult|null>(null);
  const progress=useGame((s)=>s.chapterProgress[chapter]);
  const markLesson=useGame((s)=>s.markLessonSection);
  const completeChallenge=useGame((s)=>s.completeChallengeStep);
  const answerQuiz=useGame((s)=>s.answerQuiz);
  const submitQuiz=useGame((s)=>s.submitQuiz);
  const definition=CHAPTERS[chapter];
  const activeSection=definition.lessonSections.find((section)=>!progress.lessonSections.includes(section.id));
  const challenge=definition.challengeSteps[progress.challengeStep];
  const challengeUnlocked=progress.lessonCompleted;
  const quizUnlocked=progress.challengeCompleted;
  const accessState={buildings,missionGitClaimed,missionCicdClaimed,chapterProgress};
  const chapterGate=chapterAccessRequirement(accessState,chapter);
  const lessonStatus=chapterGate?'Locked':progress.lessonCompleted?'Completed':progress.lessonSections.length?'In progress':'Not started';
  const challengeStatus=chapterGate||!challengeUnlocked?'Locked':progress.challengeCompleted?'Completed':progress.challengeStep?'In progress':'Not started';
  const quizStatus=chapterGate||!quizUnlocked?'Locked':progress.quizPassed?'Completed':progress.quizAttempts?'In progress':'Not started';
  React.useEffect(()=>{setTab(initialTab);},[initialTab]);
  React.useEffect(()=>{setChapter(initialChapter);},[initialChapter]);
  React.useEffect(()=>{
    const onKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};
    window.addEventListener('keydown',onKeyDown);
    return ()=>window.removeEventListener('keydown',onKeyDown);
  },[onClose]);
  const setActiveTab=(next:LearningTab)=>{setFeedback('');setQuizResult(null);setTab(next);};
  const handleChoice=(choiceId:string)=>{
    if(!challenge)return;
    const message=completeChallenge(chapter,choiceId);
    setFeedback(message);
  };
  const handleQuizSubmit=()=>{
    const result=submitQuiz(chapter);
    setQuizResult(result);
    setFeedback(result.missing?`Answer all ${result.total} questions before submitting.`:result.passed?`Passed: ${result.score}/${result.total}. The quiz reward was recorded once.`:`${result.score}/${result.total} correct. Review each explanation, change your answers, and retry.`);
  };

  const answeredCount=definition.quiz.filter((question)=>Boolean(progress.quizAnswers[question.id])).length;
  return <div className="learning-overlay" role="presentation"><section className="learning-dialog" role="dialog" aria-modal="true" aria-labelledby="learning-title">
    <header className="learning-heading"><div><span className="dock-kicker">CLASHING DEVTOOLS · CHAPTER {definition.headquartersLevel} · {definition.topic.toUpperCase()}</span><h2 id="learning-title">{definition.title}</h2><p>{definition.summary}</p></div><button type="button" className="modal-close" onClick={onClose} aria-label="Close learning hub"><X size={19}/></button></header>
    <div className="chapter-switcher" aria-label="Chapter roadmap">{(['git','cicd','docker'] as ChapterId[]).map((chapterId)=>{const reason=chapterAccessRequirement(accessState,chapterId);return <button type="button" key={chapterId} className={cn(chapter===chapterId&&'active',reason&&'chapter-locked')} aria-current={chapter===chapterId?'page':undefined} onClick={()=>{setChapter(chapterId);setFeedback('');setQuizResult(null);}}>{`Chapter ${CHAPTERS[chapterId].headquartersLevel} · ${CHAPTERS[chapterId].title}`}{reason&&<Lock size={12} aria-label="Locked"/>}</button>;})}</div>
    {!chapterGate&&<div className="learning-objectives"><strong>Learning objectives</strong><ul>{definition.objectives.map((objective)=><li key={objective}>{objective}</li>)}</ul></div>}
    <nav className="learning-tabs" aria-label="Chapter activities">
      <button type="button" className={cn(tab==='lesson'&&'active')} aria-pressed={tab==='lesson'} onClick={()=>setActiveTab('lesson')}><BookOpen size={14}/><span className="learning-tab-copy">Lesson<small>{lessonStatus}</small></span>{progress.lessonCompleted&&<CheckCircle2 size={13}/>}</button>
      <button type="button" className={cn(tab==='challenge'&&'active')} aria-pressed={tab==='challenge'} onClick={()=>setActiveTab('challenge')}><Hammer size={14}/><span className="learning-tab-copy">Practical<small>{challengeStatus}</small></span>{progress.challengeCompleted&&<CheckCircle2 size={13}/>}</button>
      <button type="button" className={cn(tab==='quiz'&&'active')} aria-pressed={tab==='quiz'} onClick={()=>setActiveTab('quiz')}><GraduationCap size={14}/><span className="learning-tab-copy">Quiz<small>{quizStatus}</small></span>{progress.quizPassed&&<CheckCircle2 size={13}/>}</button>
    </nav>
    <main className="learning-scroll" key={`${chapter}:${tab}`}>
      {chapterGate ? <div className="learning-locked" role="status"><Lock size={19}/><div><b>{definition.title} is locked</b><p>{chapterGate}</p><p>Completed village chapters remain saved. Meet this requirement to open the learning material.</p></div></div> : <>
        {tab==='lesson'&&<div className="learning-content">
          {activeSection ? <><div className="content-progress">SECTION {progress.lessonSections.length+1} OF {definition.lessonSections.length} · {definition.xpRewards.lesson} XP ON COMPLETION</div><h3>{activeSection.title}</h3><p>{activeSection.body}</p><div className="objective-tag">Objective · {activeSection.objective}</div><div className="lesson-detail-grid"><section><small>CONCRETE EXAMPLE</small><p>{activeSection.example}</p></section><section><small>WHY IT MATTERS</small><p>{activeSection.whyItMatters}</p></section></div><MentorTeachingNote title="Connect it to the workflow">Once you understand this idea, record the section to move through the lesson. The practical activity will ask you to apply the same concept.</MentorTeachingNote><button type="button" className="primary-action" onClick={()=>{const ok=markLesson(chapter,activeSection.id);setFeedback(ok?'Section recorded in your chapter progress.':'This lesson is not available yet.');}}>{progress.lessonSections.length+1===definition.lessonSections.length?'Finish lesson':'Mark read & continue'}<ArrowRight size={15}/></button></> : <div className="activity-complete"><CheckCircle2 size={24}/><h3>Lesson complete</h3><p>{definition.xpRewards.lesson} XP recorded. Continue to the practical challenge.</p><button type="button" className="primary-action" onClick={()=>setActiveTab('challenge')}>Open practical activity<ArrowRight size={15}/></button></div>}
        </div>}
        {tab==='challenge'&&<div className="learning-content">
          {!challengeUnlocked ? <div className="learning-locked"><Lock size={18}/><div><b>Practical task locked</b><p>Complete every lesson section before starting this activity.</p><button type="button" className="secondary-action" onClick={()=>setActiveTab('lesson')}>Open lesson</button></div></div> : challenge ? <><div className="content-progress">PRACTICAL ACTIVITY · ACTION {progress.challengeStep+1} OF {definition.challengeSteps.length}</div><h3>{definition.challengeTitle}</h3><p>{challenge.prompt}</p><div className="objective-tag">Concept practiced · {challenge.objective}</div><p className="activity-criteria"><b>Completion criteria:</b> choose the safe action for each stage. Your selected decisions are validated and saved as chapter progress; this is a game simulation and does not run an external DevOps tool.</p><details className="activity-hint"><summary>Ask Patch for a hint</summary><p>{challenge.hint}</p></details><div className="activity-choices">{challenge.choices.map((choice)=><button type="button" key={choice.id} onClick={()=>handleChoice(choice.id)}>{choice.label}<ArrowRight size={14}/></button>)}</div></> : <div className="activity-complete"><CheckCircle2 size={24}/><h3>Practical task complete</h3><p>{definition.xpRewards.challenge} XP recorded. Your choices were validated and saved with chapter progress.</p><button type="button" className="primary-action" onClick={()=>setActiveTab('quiz')}>Continue to quiz<ArrowRight size={15}/></button></div>}
        </div>}
        {tab==='quiz'&&<div className="learning-content quiz-content">
          {!quizUnlocked ? <div className="learning-locked"><Lock size={18}/><div><b>Quiz locked</b><p>Complete the practical challenge before taking this quiz.</p><button type="button" className="secondary-action" onClick={()=>setActiveTab('challenge')}>Open practical task</button></div></div> : <>
            {progress.quizPassed ? <><div className="activity-complete quiz-summary" role="status"><CheckCircle2 size={24}/><h3>Quiz passed · {definition.quiz.length}/{definition.quiz.length}</h3><p>All answers were correct. {definition.xpRewards.quiz} XP was recorded through the validated quiz reward path.</p><button type="button" className="secondary-action" onClick={()=>setActiveTab('lesson')}>Review lesson</button></div><div className="quiz-review-answers" aria-label="Quiz answer explanations">{definition.quiz.map((question,index)=><section key={question.id}><strong>{index+1}. {question.prompt}</strong><p>{question.explanation}</p><small>Correct answer: {question.answers.find((answer)=>answer.id===question.correctAnswerId)?.text}</small></section>)}</div></> : <>
              <div className="content-progress">QUIZ · {answeredCount} OF {definition.quiz.length} ANSWERED · ALL {definition.quiz.length} MUST BE CORRECT TO PASS · ATTEMPTS {progress.quizAttempts}</div>
              {definition.quiz.map((question,index)=><fieldset className="quiz-question" key={question.id}><legend>{index+1}. {question.prompt}</legend>{question.answers.map((answer)=><label key={answer.id} className={cn('quiz-answer',progress.quizAnswers[question.id]===answer.id&&'selected')}><input type="radio" name={question.id} checked={progress.quizAnswers[question.id]===answer.id} onChange={()=>{answerQuiz(chapter,question.id,answer.id);setQuizResult(null);setFeedback('');}}/><span>{answer.text}</span></label>)}
                {quizResult&&quizResult.missing===0&&<p className={progress.quizAnswers[question.id]===question.correctAnswerId?'answer-explanation correct':'answer-explanation'}>{progress.quizAnswers[question.id]===question.correctAnswerId?'Correct. ':'Review. '}{question.explanation}{progress.quizAnswers[question.id]!==question.correctAnswerId&&` Correct answer: ${question.answers.find((answer)=>answer.id===question.correctAnswerId)?.text}`}</p>}
              </fieldset>)}
              <button type="button" className="primary-action" onClick={handleQuizSubmit} disabled={answeredCount<definition.quiz.length}>{answeredCount<definition.quiz.length?`Answer all ${definition.quiz.length} questions`:quizResult?.passed?'Passed':quizResult?'Try quiz again':'Submit answers'}<ArrowRight size={15}/></button>
              {quizResult&&!quizResult.passed&&quizResult.missing===0&&<button type="button" className="secondary-action" onClick={()=>{setQuizResult(null);setFeedback('Review your selected answers, then submit another attempt.');}}>Try again</button>}
              {quizResult&&!quizResult.passed&&quizResult.missing===0&&<button type="button" className="secondary-action" onClick={()=>setActiveTab('lesson')}>Review the lesson</button>}
            </>}
          </>}
        </div>}
      </>}
      {feedback&&<div className={cn('learning-feedback',quizResult&&!quizResult.passed&&quizResult.missing===0&&'feedback-error')} role="status">{feedback}</div>}
    </main>
  </section></div>;
}

function BuildingCatalogModal({onClose}:{onClose:()=>void}) {
  const begin=useGame((s)=>s.beginPlacingBuilding);
  const selectBuilding=useGame((s)=>s.select);
  const buildings=useGame((s)=>s.buildings);
  const bp=useGame((s)=>s.buildPower);
  const missionGitClaimed=useGame((s)=>s.missionGitClaimed);
  const chapterProgress=useGame((s)=>s.chapterProgress);
  const hq=headquartersLevel(buildings);
  const [feedback,setFeedback]=React.useState('');
  const handleBuild=(type:BuildingId)=>{
    const existing=buildings.find((item)=>item.type===type);
    if(existing){selectBuilding(existing.id);onClose();return;}
    const message=begin(type);
    if(message){setFeedback(message);return;}
    onClose();
  };
  const definitions=Object.entries(BUILDING_CATALOG) as [BuildingId,BuildingDefinition][];
  return <div className="learning-overlay" role="presentation"><section className="learning-dialog building-catalog-dialog" role="dialog" aria-modal="true" aria-labelledby="catalog-title">
    <header className="learning-heading"><div><span className="dock-kicker">VILLAGE CONSTRUCTION</span><h2 id="catalog-title">Building catalogue</h2><p>Select a structure to place it. Locked selections explain the exact prerequisite.</p></div><button className="modal-close" onClick={onClose} aria-label="Close catalogue"><X size={19}/></button></header>
    {feedback&&<div className="build-feedback" role="status">{feedback}</div>}
    <div className="catalog-grid">{definitions.map(([buildingType,definition])=>{
      const building=buildings.find((item)=>item.type===buildingType);
      const lockedReason=hq<definition.headquartersLevel?`Requires Town Hall ${definition.headquartersLevel}`:buildingType==='pipeline_workshop'&&!missionGitClaimed?'Requires claimed First Sprint reward':buildingType==='docker_yard'&&!chapterProgress.cicd.rewardClaimed?'Requires completed and claimed CI/CD chapter':buildingType!=='git_base'&&!buildings.some((item)=>item.type==='git_base'&&item.status==='active')?'Requires active Git Base':bp<definition.buildPowerCost?`Need ${definition.buildPowerCost} BuildPower`:null;
      return <article className={cn('catalog-building',lockedReason&&!building&&'catalog-locked')} key={buildingType}>
        <div className="catalog-building-icon">{definition.chapter==='git'?<GitBranch size={18}/>:definition.chapter==='docker'?<Box size={18}/>:<Workflow size={18}/>}</div>
        <div className="catalog-building-copy"><h3>{definition.name}</h3><p>{definition.purpose}</p><small>{definition.buildPowerCost} BP · {definition.constructionMs/1000}s{definition.produces?` · +${definition.productionPerSecond}/s ${definition.produces}`:''}{definition.capacityBonus?` · +${definition.capacityBonus} capacity`:''}</small>
          {building&&<small className="building-state">{building.status==='active'?'Online':building.status==='queued'?'Waiting in builder queue':building.pendingUpgradeLevel?`Upgrade to level ${building.pendingUpgradeLevel} in progress`:'Construction in progress'}</small>}
          {lockedReason&&!building&&<small className="prerequisite-text"><Lock size={11}/>{lockedReason}</small>}
        </div>
        <button className="catalog-action" onClick={()=>handleBuild(buildingType)}>{building?'Inspect':lockedReason?'Why locked?':'Place'}</button>
      </article>;
    })}</div>
  </section></div>;
}

function BuildingInspector({onOpenLearning,onOpenEconomy,onOpenOrchestration,onOpenDocker,onOpenArmy,onShowRoadmap}:{onOpenLearning:OpenLearning;onOpenEconomy:()=>void;onOpenOrchestration:()=>void;onOpenDocker:()=>void;onOpenArmy:()=>void;onShowRoadmap:()=>void}) {
  const selectedId=useGame((s)=>s.selectedId);
  const buildings=useGame((s)=>s.buildings);
  const upgrade=useGame((s)=>s.upgradeHeadquarters);
  const upgradeBuilding=useGame((s)=>s.upgradeBuilding);
  const chapterProgress=useGame((s)=>s.chapterProgress);
  const missionGitClaimed=useGame((s)=>s.missionGitClaimed);
  const missionCicdClaimed=useGame((s)=>s.missionCicdClaimed);
  const [feedback,setFeedback]=React.useState('');
  const building=buildings.find((item)=>item.id===selectedId);
  if(!building)return null;
  const hq=building.type==='townhall';
  const definition:BuildingDefinition|null=hq?null:BUILDING_CATALOG[building.type as BuildingId];
  const nextChapter:ChapterId=building.level===1?'git':building.level===2?'cicd':'docker';
  const upgradeCost=hq&&building.level<=2?CHAPTERS[nextChapter]?.headquartersUpgrade:undefined;
  const chapterStatus=upgradeCost?chapterRequirements({buildings,chapterProgress,missionGitClaimed,missionCicdClaimed},nextChapter):[];
  const goldRate=buildings.filter((b)=>b.type==='gold_mine'&&b.status==='active').reduce((total,item)=>total+item.level,0);
  const elixirRate=buildings.filter((b)=>b.type==='elixir_collector'&&b.status==='active').reduce((total,item)=>total+item.level,0);
  const buildingUpgradeCost=building.level<BUILDING_UPGRADE_RULES.maxLevel?{buildPower:BUILDING_UPGRADE_RULES.buildPowerPerLevel*building.level,gold:BUILDING_UPGRADE_RULES.goldPerLevel*building.level}:null;
  return <aside className="inspector-card">
    <div className="inspector-heading"><div><small>BUILDING INSPECTION</small><strong>{hq?'Main Repository · Headquarters':definition?.name}</strong></div></div>
    <p>{hq?'Permanent village headquarters and chapter progression authority.':definition?.purpose}</p>
    <div className="inspector-status">{hq?`Headquarters level ${building.level}`:building.status==='queued'?`In builder queue${building.pendingUpgradeLevel?` - Upgrade to level ${building.pendingUpgradeLevel}`:''}`:building.status==='constructing'?building.pendingUpgradeLevel?`Upgrading to level ${building.pendingUpgradeLevel}`:'Under construction':`Online · Level ${building.level}`}</div>
    {!hq&&definition?.produces&&<small className="inspector-stat">Produces +{(definition.productionPerSecond??0)*building.level}/second at this level. Current village rate: +{definition.produces==='gold'?goldRate:elixirRate}/second.</small>}
    {!hq&&definition?.capacityBonus&&<small className="inspector-stat">Adds {definition.capacityBonus*building.level} resource capacity at this level.</small>}
    {!hq&&(building.type==='crop_farm'||building.type==='processing_workshop')&&<button className="secondary-action inspector-action" onClick={onOpenEconomy}>Open farm, workshop &amp; orders</button>}
    {!hq&&building.type==='barracks'&&<button className="primary-action inspector-action" disabled={building.status!=='active'} onClick={onOpenArmy}>{building.status==='active'?'Train troops':'Finish construction to train troops'}</button>}
    {!hq&&buildingUpgradeCost&&<>
      <small className="inspector-stat">Next level improves this buildingâ€™s production, storage, crop growth, or processing speed.</small>
      <button className="secondary-action inspector-action" disabled={building.status!=='active'} onClick={()=>setFeedback(upgradeBuilding(building.id)??`Upgrade started for ${definition?.name}.`)}>Upgrade · {buildingUpgradeCost.buildPower} BP · {buildingUpgradeCost.gold} Gold</button>
    </>}
    {!hq&&!buildingUpgradeCost&&<small className="inspector-stat">Maximum building level reached.</small>}
    {!hq&&building.type==='git_base'&&<button className="secondary-action inspector-action" onClick={()=>onOpenLearning('lesson','git')}>Open Git chapter</button>}
    {!hq&&building.type==='pipeline_workshop'&&headquartersLevel(buildings)>=2&&<button className="secondary-action inspector-action" onClick={()=>onOpenLearning('lesson','cicd')}>Open CI/CD chapter</button>}
    {!hq&&building.type==='pipeline_workshop'&&<button className="primary-action inspector-action" disabled={building.status!=='active'} onClick={onOpenOrchestration}>{building.status==='active'?'Open release orchestration':'Finish construction to run a pipeline'}</button>}
    {!hq&&building.type==='docker_yard'&&<button className="primary-action inspector-action" disabled={building.status!=='active'} onClick={onOpenDocker}>{building.status==='active'?'Open image & container lifecycle':'Finish construction to run the Docker exercise'}</button>}
    {!hq&&building.type==='docker_yard'&&headquartersLevel(buildings)>=3&&<button className="secondary-action inspector-action" onClick={()=>onOpenLearning('lesson','docker')}>Open Docker chapter</button>}
    {hq&&upgradeCost&&<>
      <div className="upgrade-cost">Next level: {upgradeCost.buildPower} BP · {upgradeCost.gold} Gold · {upgradeCost.elixir} Elixir · {upgradeCost.xp} XP</div>
      {chapterStatus.length>0&&<small className="mission-locked">{chapterStatus[0]}</small>}
      {feedback&&<small className="build-feedback" role="status">{feedback}</small>}
      <button className="secondary-action inspector-action" onClick={async()=>{const message=await upgrade();setFeedback(message??'Headquarters upgraded. New chapter content is available.');}}>Upgrade headquarters</button>
    </>}
    {hq&&!upgradeCost&&<small className="inspector-stat">The next curriculum stage is a preview and is not playable yet.</small>}
    <button type="button" className="roadmap-button" onClick={onShowRoadmap}>Open DevOps roadmap</button>
  </aside>;
}

interface GameUIProps { overlay: GameOverlay; onOverlayChange: (next: GameOverlay) => void }

export function GameUI({overlay,onOverlayChange}:GameUIProps) {
  const chapterProgress=useGame((s)=>s.chapterProgress);
  const buildings=useGame((s)=>s.buildings);
  const selectedId=useGame((s)=>s.selectedId);
  const clearSelection=useGame((s)=>s.select);
  const hq=headquartersLevel(buildings);
  // Docked side panel: the roadmap, missions and building inspection used
  // to be permanently on screen and cover the village. Now they open on
  // demand beside the village (desktop) or as a bottom sheet (mobile),
  // and the village stays visible the whole time.
  const [panel,setPanel]=React.useState<'none'|'roadmap'|'missions'|'inspection'|'settings'>('none');
  React.useEffect(()=>{ if(selectedId) setPanel('inspection'); else setPanel((current)=> current==='inspection' ? 'none' : current); },[selectedId]);
  const dailyMissionDay=useGame((s)=>s.dailyMissionDay);
  const dailyMissionProgress=useGame((s)=>s.dailyMissionProgress);
  const dailyMissionClaimed=useGame((s)=>s.dailyMissionClaimed);
  const unclaimedMissions=(Object.keys(DAILY_MISSIONS) as DailyMissionId[]).filter((id)=>dailyMissionDay===utcDayKey(Date.now())&&dailyMissionProgress[id]>=DAILY_MISSIONS[id].target&&!dailyMissionClaimed.includes(id)).length;
  const closePanel=React.useCallback(()=>{ if(panel==='inspection') clearSelection(null); setPanel('none'); },[panel,clearSelection]);
  const activeChapter:ChapterId=hq>=3?'docker':hq>=2?'cicd':'git';
  const closeOverlay=React.useCallback(()=>onOverlayChange(null),[onOverlayChange]);
  React.useEffect(()=>{
    if(!overlay)return;
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')closeOverlay();};
    window.addEventListener('keydown',closeOnEscape);
    return()=>window.removeEventListener('keydown',closeOnEscape);
  },[overlay,closeOverlay]);
  const closeOnBackdrop=(event:React.MouseEvent<HTMLDivElement>)=>{
    const target=event.target;
    if(target instanceof HTMLElement&&(target.classList.contains('learning-overlay')||target.classList.contains('modal-backdrop')))closeOverlay();
  };
  const openLearning:OpenLearning=React.useCallback((tab,chapter=activeChapter)=>onOverlayChange({type:'learning',tab,chapter}),[activeChapter,onOverlayChange]);
  const openBuildings=React.useCallback(()=>onOverlayChange({type:'buildings'}),[onOverlayChange]);
  const openArmy=React.useCallback(()=>onOverlayChange({type:'army'}),[onOverlayChange]);
  const openOpponents=React.useCallback(()=>onOverlayChange({type:'opponents'}),[onOverlayChange]);
  const openBattle=React.useCallback(()=>onOverlayChange({type:'battle'}),[onOverlayChange]);
  const openExpedition=React.useCallback(()=>onOverlayChange({type:'expedition'}),[onOverlayChange]);
  const openEconomy=React.useCallback(()=>onOverlayChange({type:'economy'}),[onOverlayChange]);
  const openOrchestration=React.useCallback(()=>onOverlayChange({type:'orchestration'}),[onOverlayChange]);
  const openRepositories=React.useCallback(()=>onOverlayChange({type:'repository-network'}),[onOverlayChange]);
  const openDocker=React.useCallback(()=>onOverlayChange({type:'docker-yard'}),[onOverlayChange]);
  const openClan=React.useCallback(()=>onOverlayChange({type:'clan-demo'}),[onOverlayChange]);
  return <div className="village-ui" onMouseDown={closeOnBackdrop}><ResourceBar/>
    <RotateHint/>
    <div className="left-rail"><div className="season-badge"><span>✦</span><b>SEASON 01</b><small>GREENFIELD</small></div><div className="world-note"><Trees size={15}/> Meadow biome</div><div className="world-note"><Zap size={14}/> {chapterProgress[activeChapter].lessonCompleted?'Lesson learned':`Chapter ${CHAPTERS[activeChapter].headquartersLevel} active`}</div></div>
    <div className="right-rail">
      <button type="button" className={cn('rail-button',panel==='roadmap'&&'active')} onClick={()=>setPanel(panel==='roadmap'?'none':'roadmap')} aria-label="DevOps roadmap" title="DevOps roadmap"><Workflow size={18}/></button>
      <button type="button" className={cn('rail-button',panel==='missions'&&'active')} onClick={()=>setPanel(panel==='missions'?'none':'missions')} aria-label="Missions and builders" title="Missions and builders"><Gift size={18}/>{unclaimedMissions>0&&<i className="rail-badge">{unclaimedMissions}</i>}</button>
      <button type="button" className={cn('rail-button',panel==='settings'&&'active')} onClick={()=>setPanel(panel==='settings'?'none':'settings')} aria-label="Settings and save" title="Settings and save"><Settings2 size={18}/></button>
      <FocusButton/>
    </div>
    <RailHint panel={panel}/>
    {panel!=='none'&&<aside className="side-panel" aria-label="Village panel">
      <button type="button" className="side-panel-close" onClick={closePanel} aria-label="Close panel"><X size={16}/></button>
      {panel==='roadmap'&&<TechPanel onOpenLearning={openLearning} onShowInspection={()=>setPanel('inspection')}/>}
      {panel==='missions'&&<MissionPanel onOpenLearning={openLearning} onOpenBuildings={openBuildings} onOpenExpedition={openExpedition} onOpenRepositories={openRepositories} onOpenDocker={openDocker} onOpenClan={openClan}/>}
      {panel==='inspection'&&selectedId&&<BuildingInspector onOpenLearning={openLearning} onOpenEconomy={openEconomy} onOpenOrchestration={openOrchestration} onOpenDocker={openDocker} onOpenArmy={openArmy} onShowRoadmap={()=>setPanel('roadmap')}/>}
      {panel==='settings'&&<SettingsPanel/>}
    </aside>}
    <div className="bottom-ui"><BuildMenu onOpenBuildings={openBuildings} onOpenLearning={openLearning} onOpenEconomy={openEconomy} onOpenClan={openClan} onOpenArmy={openArmy} onOpenOpponents={openOpponents}/></div>
    <div className="mentor-slot"><MentorSystem overlay={overlay} onOverlayChange={onOverlayChange} onOpenLearning={openLearning} onOpenBuildings={openBuildings} onOpenEconomy={openEconomy} onOpenExpedition={openExpedition} onOpenArmy={openArmy} onOpenOpponents={openOpponents}/></div>
    <div className="terrain-caption">OUTPOST 01 <span>•</span> {CHAPTERS[activeChapter].title.toUpperCase()}</div>
    {overlay?.type==='learning'&&<LearningModal initialTab={overlay.tab} initialChapter={overlay.chapter} onClose={closeOverlay}/>}
    {overlay?.type==='buildings'&&<BuildingCatalogModal onClose={closeOverlay}/>}
    {overlay?.type==='army'&&<ArmyModal onClose={closeOverlay} onOpenBuildings={openBuildings}/>}
    {overlay?.type==='opponents'&&<OpponentsModal onClose={closeOverlay} onOpenBattle={openBattle}/>}
    {overlay?.type==='battle'&&<BattleScreen onClose={closeOverlay}/>}
    {overlay?.type==='expedition'&&<ExpeditionModal onClose={closeOverlay} onOpenBuildings={openBuildings}/>}
    {overlay?.type==='economy'&&<EconomyModal onClose={closeOverlay} onOpenBuildings={openBuildings}/>}
    {overlay?.type==='orchestration'&&<OrchestrationModal onClose={closeOverlay}/>}
    {overlay?.type==='repository-network'&&<RepositoryNetworkModal onClose={closeOverlay}/>}
    {overlay?.type==='docker-yard'&&<DockerYardModal onClose={closeOverlay}/>}
    {overlay?.type==='clan-demo'&&<ClanDemoModal onClose={closeOverlay} onOpenRepositories={openRepositories}/>}
  </div>;
}
