import React from 'react';
import { ArrowRight, BadgeCheck, Compass, Crown, GitBranch, HandCoins, Shield, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { REPOSITORY_NETWORK } from '@/src/game/content/definitions';
import { DEMO_CLANS, clanDisplayName, type CustomClan } from '@/src/game/content/demoClans';
import { DEMO_CLAN_NPCS, type ClanDemoNpcId } from '@/src/game/state/clanDemo';
import { playerLevelForXp } from '@/src/game/content/definitions';
import { useGame } from '@/src/game/state/slice';
import { cn } from '@/src/lib/utils';

type ClanTab = 'members' | 'contribute' | 'invitations' | 'activity' | 'discover';

export function ClanDemoModal({ onClose, onOpenRepositories }: { onClose: () => void; onOpenRepositories: () => void }) {
  const localMode = useGame((state) => state.localMode);
  const xp = useGame((state) => state.xp);
  const buildPower = useGame((state) => state.buildPower);
  const data = useGame((state) => state.data);
  const containers = useGame((state) => state.containers);
  const infiltrationTrophies = useGame((state) => state.infiltrationTrophies);
  const clanId = useGame((state) => state.clanId);
  const customClans = useGame((state) => state.customClans);
  const roster = useGame((state) => state.clanDemoRoster);
  const officers = useGame((state) => state.clanDemoOfficers);
  const invites = useGame((state) => state.clanDemoInvites);
  const contributions = useGame((state) => state.clanDemoContributions);
  const reputation = useGame((state) => state.clanDemoReputation);
  const activity = useGame((state) => state.clanDemoActivityLog);
  const forkedRepositories = useGame((state) => state.forkedRepositories);
  const joinClan = useGame((state) => state.joinClan);
  const leaveClan = useGame((state) => state.leaveClan);
  const createClan = useGame((state) => state.createClan);
  const inviteNpc = useGame((state) => state.inviteDemoClanNpc);
  const respondToInvite = useGame((state) => state.respondToDemoClanInvite);
  const setNpcOfficer = useGame((state) => state.setDemoClanNpcOfficer);
  const removeNpc = useGame((state) => state.removeDemoClanNpc);
  const contribute = useGame((state) => state.contributeToDemoClan);
  const [tab, setTab] = React.useState<ClanTab>('members');
  const [feedback, setFeedback] = React.useState('');
  const [createName, setCreateName] = React.useState('');
  const [expandedMember, setExpandedMember] = React.useState<ClanDemoNpcId | null>(null);

  // The modal shows the clan the player belongs to, or ID Hunters as the
  // default clan to browse when they belong to none.
  const viewedClanId = clanId ?? 'id-hunters';
  const clanName = clanDisplayName(viewedClanId, customClans);
  const joined = clanId !== null;

  const totalNpcReputation = roster.reduce((total, npcId) => total + DEMO_CLAN_NPCS[npcId].reputation, 0);
  const totalClanReputation = totalNpcReputation + reputation;
  const collectiveContributions = roster.reduce((total, npcId) => ({
    buildPower: total.buildPower + DEMO_CLAN_NPCS[npcId].contributions.buildPower,
    data: total.data + DEMO_CLAN_NPCS[npcId].contributions.data,
    containers: total.containers + DEMO_CLAN_NPCS[npcId].contributions.containers,
  }), contributions);
  const pendingInvites = Object.entries(invites).filter(([, status]) => status === 'pending').length;
  const invoke = (action: () => string) => setFeedback(action());
  const discoverable: Array<{ id: string; name: string; tagline: string; focus: string; trophies: number; requiredTrophies: number; members: number }> = [
    ...DEMO_CLANS.map((clan) => ({ id: clan.id, name: clan.name, tagline: clan.tagline, focus: clan.focus, trophies: clan.trophies, requiredTrophies: clan.requiredTrophies, members: clan.defaultRoster.length })),
    ...customClans.map((clan: CustomClan) => ({ id: clan.id, name: clan.name, tagline: 'A local clan you created.', focus: 'Custom', trophies: 0, requiredTrophies: 0, members: 0 })),
  ];

  return <div className="modal-backdrop repository-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="repository-dialog clan-demo-dialog" role="dialog" aria-modal="true" aria-labelledby="clan-demo-title">
      <header className="learning-heading">
        <div><span className="dock-kicker">CLAN NETWORK · LOCAL DEMO</span><h2 id="clan-demo-title">{clanName}</h2><p>{localMode ? 'A private single-player clan example saved with this local village.' : 'Cloud clan membership and live multiplayer are not configured.'}</p></div>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close clan panel"><X size={19}/></button>
      </header>

      {!localMode ? <div className="clan-cloud-notice"><Shield size={18}/><div><b>No live clan service is connected</b><p>This cloud save has no shared clan records, invitations, or online rankings. NPC demo members are shown only in local demo mode.</p></div></div> : <>
        <div className="repository-simulation-note"><Users size={14}/> Every sample member is marked NPC · demo. Invitations and role changes affect this save only; no other player is contacted.</div>
        <div className="clan-demo-summary">
          <div><small>LEADER</small><b>{joined ? 'You · local player' : 'Join to lead this demo clan'}</b></div>
          <div><small>MEMBERS</small><b>{roster.length + (joined ? 1 : 0)} · {roster.length} NPC demo</b></div>
          <div><small>LOCAL REPUTATION</small><b>{totalClanReputation.toLocaleString()}</b></div>
          <div><small>RANKING</small><b>Local save only</b></div>
        </div>
        <nav className="clan-demo-tabs" aria-label="Clan sections">
          {([
            ['members', `Members (${roster.length + (joined ? 1 : 0)})`],
            ['contribute', 'Contribute'],
            ['invitations', `Invitations (${pendingInvites})`],
            ['activity', 'Activity & forks'],
            ['discover', 'Discover'],
          ] as const).map(([id, label]) => <button key={id} type="button" className={cn(tab === id && 'selected')} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        </nav>

        <div className="clan-demo-content">
          {tab === 'members' && <>
            <div className="clan-demo-standing"><Crown size={16}/><div><b>{clanName} reputation: {totalClanReputation.toLocaleString()}</b><small>No global ranking is available in the local demo.</small></div></div>
            {joined && <article className="clan-demo-member player-member"><span className="clan-demo-avatar"><Crown size={16}/></span><div className="clan-demo-member-main"><b>You <i>LOCAL PLAYER</i></b><small>Level {playerLevelForXp(xp)} · Leader · {contributions.buildPower} BP, {contributions.data} Data, {contributions.containers} container credits contributed</small></div><span className="clan-demo-score">{reputation} rep</span></article>}
            {roster.map((npcId) => {
              const npc = DEMO_CLAN_NPCS[npcId];
              const officer = officers.includes(npcId);
              const expanded = expandedMember === npcId;
              return <article className="clan-demo-member" key={npcId}>
                <span className="clan-demo-avatar"><Users size={16}/></span>
                <div className="clan-demo-member-main">
                  <button type="button" className="clan-demo-member-name" onClick={() => setExpandedMember(expanded ? null : npcId)} aria-expanded={expanded}><b>{npc.name} <i>NPC · DEMO</i></b><small>Level {npc.level} · {officer ? 'Officer' : 'Member'} · Sample reputation {npc.reputation} · {expanded ? 'Tap to hide profile' : 'Tap for profile'}</small></button>
                  {expanded && <div className="clan-demo-profile">
                    <span>Level <b>{npc.level}</b></span>
                    <span>Reputation <b>{npc.reputation}</b></span>
                    <span>Role <b>{officer ? 'Officer' : 'Member'}</b></span>
                    <span>Contributed <b>{npc.contributions.buildPower} BP · {npc.contributions.data} Data · {npc.contributions.containers} container credits</b></span>
                  </div>}
                </div>
                {joined && <div className="clan-demo-member-actions"><button type="button" onClick={() => invoke(() => setNpcOfficer(npcId, !officer))} title={officer ? 'Set NPC role to Member' : 'Promote NPC to Officer'}><BadgeCheck size={14}/>{officer ? 'Member' : 'Promote'}</button><button type="button" onClick={() => invoke(() => removeNpc(npcId))} title="Remove NPC demo member"><UserMinus size={14}/></button></div>}
              </article>;
            })}
            {!roster.length && <p className="clan-demo-empty">No NPC demo members yet. Invite one in the Invitations tab.</p>}
            {!joined ? <button type="button" className="primary-action clan-demo-join" onClick={() => invoke(() => joinClan(viewedClanId))}>Join {clanName} as local leader</button> : <button type="button" className="secondary-action clan-demo-leave" onClick={() => invoke(leaveClan)}>Leave local demo clan</button>}
          </>}

          {tab === 'contribute' && <>
            <div className="clan-demo-standing"><HandCoins size={16}/><div><b>Contributions spend village resources</b><small>They add local reputation and are tied to a real saved balance.</small></div></div>
            <div className="clan-demo-wallet"><span>BuildPower <b>{Math.floor(buildPower)}</b></span><span>Data <b>{data}</b></span><span>Containers <b>{containers}</b></span></div>
            <div className="clan-demo-standing"><HandCoins size={16}/><div><b>Collective demo contributions</b><small>{collectiveContributions.buildPower} BP · {collectiveContributions.data} Data · {collectiveContributions.containers} container credits</small></div></div>
            <div className="clan-demo-contribution-grid">
              <article><b>BuildPower</b><small>Donated {contributions.buildPower} · +1 rep per 10</small><button type="button" disabled={!joined||buildPower<100} onClick={() => invoke(() => contribute('buildPower', 100))}>Contribute 100 BuildPower</button></article>
              <article><b>Data</b><small>Donated {contributions.data} · +2 rep per Data</small><button type="button" disabled={!joined||data<10} onClick={() => invoke(() => contribute('data', 10))}>Contribute 10 Data</button></article>
              <article><b>Containers</b><small>Donated {contributions.containers} · +20 rep per credit</small><button type="button" disabled={!joined||containers<1} onClick={() => invoke(() => contribute('containers', 1))}>Contribute 1 credit</button></article>
            </div>
            {!joined && <p className="clan-demo-empty">Join {clanName} in the Members tab to contribute.</p>}
            <div className="clan-demo-npc-note">NPC sample contributions · {roster.map((id) => DEMO_CLAN_NPCS[id].name).join(', ') || 'none'}</div>
          </>}

          {tab === 'invitations' && <>
            <p className="clan-demo-help">Invite one of the fixed NPC examples. The response is simulated locally and does not send a message.</p>
            {(Object.keys(DEMO_CLAN_NPCS) as ClanDemoNpcId[]).filter((npcId) => !roster.includes(npcId)).map((npcId) => {
              const npc = DEMO_CLAN_NPCS[npcId];
              const status = invites[npcId];
              return <article className="clan-demo-invite" key={npcId}><div><b>{npc.name} <i>NPC · DEMO</i></b><small>{status ? `Invite status · ${status}` : 'No invitation sent'}</small></div>{status === 'pending' ? <div><button type="button" disabled={!joined} onClick={() => invoke(() => respondToInvite(npcId, true))}>Simulate accept</button><button type="button" disabled={!joined} onClick={() => invoke(() => respondToInvite(npcId, false))}>Decline</button></div> : <button type="button" disabled={!joined} onClick={() => invoke(() => inviteNpc(npcId))}><UserPlus size={14}/>{status === 'declined' ? 'Invite again' : 'Send demo invite'}</button>}</article>;
            })}
            {!joined && <p className="clan-demo-empty">Join {clanName} as its local leader before inviting NPC demo members.</p>}
          </>}

          {tab === 'activity' && <>
            <div className="clan-demo-standing"><GitBranch size={16}/><div><b>Repository activity</b><small>Fork completion comes from the saved educational game action.</small></div><button type="button" onClick={onOpenRepositories}>Open Repository Network <ArrowRight size={13}/></button></div>
            {forkedRepositories.length ? <ul className="clan-demo-forks">{forkedRepositories.map((id) => <li key={id}>{REPOSITORY_NETWORK[id].name}<span>Fork complete · demo simulation</span></li>)}</ul> : <p className="clan-demo-empty">No repository forks are saved in this village yet.</p>}
            <div className="clan-demo-activity"><b>Saved clan actions</b>{activity.length ? activity.slice(-8).reverse().map((entry, index) => <small key={`${entry}-${index}`}>{entry}</small>) : <p>No clan actions recorded in this local save.</p>}</div>
          </>}

          {tab === 'discover' && <>
            <p className="clan-demo-help"><Compass size={14}/> Four demo clans to discover — all local demo data, no real players. Joining a new clan starts you fresh there; your contributions stay with the clan you leave.</p>
            {discoverable.map((clan) => {
              const isCurrent = clanId === clan.id;
              const locked = infiltrationTrophies < clan.requiredTrophies;
              return <article className="clan-demo-invite" key={clan.id}>
                <div><b>{clan.name} <i>{clan.focus} · DEMO</i></b><small>{clan.tagline} {clan.trophies.toLocaleString()} trophies · {clan.members + (isCurrent ? 1 : 0)} members{clan.requiredTrophies > 0 ? ` · needs ${clan.requiredTrophies} trophies` : ''}</small></div>
                {isCurrent ? <b className="clan-demo-current">Current clan</b> : <button type="button" disabled={locked} onClick={() => invoke(() => joinClan(clan.id))}>{locked ? `Needs ${clan.requiredTrophies} trophies` : 'Join clan'}</button>}
              </article>;
            })}
            <div className="clan-demo-create">
              <b>Create your own local clan</b>
              <small>Named clans are saved locally and appear in this list. You lead the clan you create.</small>
              <div className="clan-demo-create-row">
                <input type="text" value={createName} maxLength={20} placeholder="Clan name (3–20 characters)" aria-label="New clan name" onChange={(event) => setCreateName(event.target.value)} />
                <button type="button" onClick={() => { const message = createClan(createName); setFeedback(message); if (message.startsWith('Created')) setCreateName(''); }}>Create clan</button>
              </div>
            </div>
          </>}
        </div>
        {feedback && <small className="clan-demo-feedback" role="status">{feedback}</small>}
      </>}
    </section>
  </div>;
}
