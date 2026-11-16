import assert from 'node:assert/strict';
import test from 'node:test';
import type { BuildingId } from '../content/definitions';
import { createBattle } from './battle';
import { normalizeSave, useGame } from './slice';
import { DEMO_PLAYERS } from '../content/demoPlayers';

const active = (type: BuildingId, id: string, gridX: number, gridY: number, level = 1) => ({
  id, type, gridX, gridY, level, status: 'active' as const, underConstructionUntil: null, constructionDuration: null,
});

function freshState(army: Record<string, number> = { docker_runner: 5 }) {
  const initial = normalizeSave(undefined);
  useGame.setState({
    ...initial,
    userId: null,
    localMode: true,
    loaded: true,
    gold: 0,
    elixir: 0,
    buildPower: 500,
    buildings: [
      initial.buildings[0],
      active('git_base', 't-git', 6, 9),
      active('barracks', 't-barracks', 10, 10),
    ],
    army,
    battle: null,
  });
}

test('startBattle needs troops and a known opponent', () => {
  freshState({});
  assert.match(useGame.getState().startBattle('CDT-1001') ?? '', /army is empty/);
  assert.equal(useGame.getState().battle, null);
  freshState();
  assert.match(useGame.getState().startBattle('CDT-9999') ?? '', /could not be found/);
  assert.equal(useGame.getState().startBattle('CDT-1001'), null);
  assert.equal(useGame.getState().battle?.opponent.id, 'CDT-1001');
  assert.equal(useGame.getState().battle?.status, 'deploying');
  assert.match(useGame.getState().startBattle('CDT-1002') ?? '', /Finish the current battle/);
});

test('deployBattleTroop puts troops on the field', () => {
  freshState();
  assert.equal(useGame.getState().startBattle('CDT-1001'), null);
  assert.equal(useGame.getState().deployBattleTroop('docker_runner', 1, 1), null);
  const battle = useGame.getState().battle;
  assert.equal(battle?.troops.length, 1);
  assert.equal(battle?.status, 'fighting');
  assert.match(useGame.getState().deployBattleTroop('docker_runner', 99, 1) ?? '', /inside the battlefield/);
});

test('finishBattle banks loot up to storage, spends deployed troops, and awards XP and trophies', () => {
  freshState({ docker_runner: 5 });
  const battle = createBattle(DEMO_PLAYERS[0], { docker_runner: 5 });
  const won = {
    ...battle,
    status: 'won' as const,
    lootGold: 720,
    lootElixir: 720,
    deployed: { docker_runner: 3 },
    buildings: battle.buildings.map((item) => ({ ...item, destroyed: true, hp: 0 })),
  };
  useGame.setState({ battle: won });
  const reward = useGame.getState().finishBattle();
  assert.ok(reward);
  assert.equal(reward.stars, 3);
  assert.equal(reward.opponentName, 'Pipeline Priya');
  assert.equal(reward.destroyed, 6);
  assert.equal(reward.total, 6);
  assert.equal(reward.goldBanked, 500); // base storage cap is 500
  assert.equal(reward.goldLost, 220);
  assert.equal(reward.elixirBanked, 500);
  assert.equal(reward.xpGained, 50);
  assert.equal(reward.trophiesGained, 15);
  const state = useGame.getState();
  assert.equal(state.gold, 500);
  assert.equal(state.elixir, 500);
  assert.equal(state.army.docker_runner, 2); // 5 - 3 deployed
  assert.equal(state.battle, null);
});

test('finishBattle returns null while the battle is still running', () => {
  freshState();
  assert.equal(useGame.getState().startBattle('CDT-1001'), null);
  assert.equal(useGame.getState().finishBattle(), null);
  assert.notEqual(useGame.getState().battle, null);
});
