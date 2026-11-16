import * as React from 'react';
import { Canvas } from '@react-three/fiber';
import { Billboard, OrbitControls } from '@react-three/drei';
import { gridToWorld } from '@/src/game/scene/worldCoordinates';
import { TROOP_CATALOG, type TroopId } from '@/src/game/content/definitions';
import { useGame } from '@/src/game/state/slice';
import { WORLD_TILE_SIZE } from '@/src/game/state/slice';

const BUILDING_COLORS: Record<string, string> = {
  townhall: '#7a5c2e', gold_storage: '#d8a844', elixir_storage: '#9775bd', gold_mine: '#b9814d',
  elixir_collector: '#8f78b5', barracks: '#b0503c', firewall_tower: '#a33d2e', watchtower: '#8c2f2f',
};

const TROOP_COLORS: Record<TroopId, string> = {
  docker_runner: '#4a90d9', jenkins_bot: '#e08a3c', k8s_pod: '#7b5fc7',
  cicd_deployer: '#2e9e8f', monitor_sentry: '#d9b93c', firewall_guard: '#a33d2e',
};

function HealthBar({ hp, maxHp, y }: { hp: number; maxHp: number; y: number }) {
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const color = ratio > 0.5 ? '#5da24a' : ratio > 0.25 ? '#d8a844' : '#c0392b';
  return <Billboard position={[0, y, 0]}>
    <mesh><boxGeometry args={[3.2, 0.32, 0.05]} /><meshStandardMaterial color="#222222" /></mesh>
    <mesh position={[-(3.2 * (1 - ratio)) / 2, 0, 0.04]}><boxGeometry args={[3.2 * ratio, 0.22, 0.05]} /><meshStandardMaterial color={color} /></mesh>
  </Billboard>;
}

function BattleScene({ selectedTroop, onDeploy }: { selectedTroop: TroopId | null; onDeploy: (gridX: number, gridY: number) => void }) {
  const battle = useGame((s) => s.battle);
  const downPos = React.useRef<{ x: number; y: number } | null>(null);
  if (!battle) return null;
  const groundSize = 17 * WORLD_TILE_SIZE;
  return <>
    <ambientLight intensity={0.9} />
    <directionalLight position={[30, 40, 20]} intensity={1.2} />
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0, 0]}
      onPointerDown={(event) => { downPos.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY }; }}
      onClick={(event) => {
        if (!selectedTroop || !downPos.current) return;
        const moved = Math.hypot(event.nativeEvent.clientX - downPos.current.x, event.nativeEvent.clientY - downPos.current.y);
        if (moved > 6) return;
        const gridX = Math.floor(event.point.x / WORLD_TILE_SIZE + 8.5);
        const gridY = Math.floor(event.point.z / WORLD_TILE_SIZE + 8.5);
        onDeploy(gridX, gridY);
      }}
    >
      <planeGeometry args={[groundSize, groundSize]} />
      <meshStandardMaterial color="#7d9a5c" />
    </mesh>
    {battle.buildings.map((building) => {
      const [x, , z] = gridToWorld(building.x, building.y);
      const height = building.destroyed ? 0.3 : 1.6 + 0.5 * building.level;
      const color = building.destroyed ? '#3a3a3a' : (BUILDING_COLORS[building.type] ?? '#888888');
      return <group key={building.id} position={[x, 0, z]}>
        <mesh position={[0, height / 2, 0]}>
          <boxGeometry args={[3, height, 3]} />
          <meshStandardMaterial color={color} />
        </mesh>
        {building.isDefense && !building.destroyed && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
            <ringGeometry args={[(building.range + 0.6) * WORLD_TILE_SIZE - 0.4, (building.range + 0.6) * WORLD_TILE_SIZE, 40]} />
            <meshBasicMaterial color="#c0392b" transparent opacity={0.18} side={2} />
          </mesh>
        )}
        {!building.destroyed && <HealthBar hp={building.hp} maxHp={building.maxHp} y={height + 1.2} />}
      </group>;
    })}
    {battle.troops.map((troop) => {
      const [x, , z] = gridToWorld(troop.x, troop.y);
      const definition = TROOP_CATALOG[troop.troopId];
      return <group key={troop.id} position={[x, 0, z]}>
        <mesh position={[0, 0.7, 0]}>
          <cylinderGeometry args={[0.7, 0.85, 1.4, 10]} />
          <meshStandardMaterial color={TROOP_COLORS[troop.troopId]} />
        </mesh>
        <mesh position={[0, 1.7, 0]}>
          <sphereGeometry args={[0.55, 12, 10]} />
          <meshStandardMaterial color={TROOP_COLORS[troop.troopId]} />
        </mesh>
        <HealthBar hp={troop.hp} maxHp={definition.hp} y={2.7} />
      </group>;
    })}
  </>;
}

export function BattleCanvas({ selectedTroop, onDeploy }: { selectedTroop: TroopId | null; onDeploy: (gridX: number, gridY: number) => void }) {
  return <Canvas shadows dpr={[1, 1.35]} camera={{ position: [36, 48, 36], fov: 42, near: 0.1, far: 320 }}>
    <BattleScene selectedTroop={selectedTroop} onDeploy={onDeploy} />
    <OrbitControls makeDefault target={[0, 0, 0]} enablePan enableDamping dampingFactor={0.08} minDistance={24} maxDistance={110} minPolarAngle={0.38} maxPolarAngle={Math.PI / 2.25} />
  </Canvas>;
}
