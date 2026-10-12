import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { useGame, GRID_SIZE, SliceBuilding } from '@/src/game/state/slice';

const TILE = 4;
const OFFSET = (GRID_SIZE - 1) / 2; // center the board on the origin

function gridToWorld(gx: number, gy: number): [number, number, number] {
  return [(gx - OFFSET) * TILE, 0, (gy - OFFSET) * TILE];
}

// Suggested location the guide points the player toward.
export const SUGGESTED_GIT = { x: 6, y: 9 };

// ---- Camera ---------------------------------------------------------------
const HOME_TARGET = new THREE.Vector3(...gridToWorld(6, 6));
const HOME_POS = new THREE.Vector3(HOME_TARGET.x + 20, 22, HOME_TARGET.z + 20);

function CameraRig() {
  const controls = useRef<any>(null);
  const focusRequested = useGame((s) => s.focusRequested);
  const [animating, setAnimating] = useState(false);
  const lastFocus = useRef(focusRequested);

  if (focusRequested !== lastFocus.current) {
    lastFocus.current = focusRequested;
    if (!animating) setAnimating(true);
  }

  useFrame(({ camera }) => {
    if (!animating || !controls.current) return;
    camera.position.lerp(HOME_POS, 0.12);
    controls.current.target.lerp(HOME_TARGET, 0.12);
    controls.current.update();
    if (camera.position.distanceTo(HOME_POS) < 0.2) setAnimating(false);
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={HOME_TARGET}
      enablePan
      enableDamping
      dampingFactor={0.08}
      minDistance={12}
      maxDistance={70}
      minPolarAngle={0.35}
      maxPolarAngle={Math.PI / 2.35}
      maxTargetRadius={GRID_SIZE * TILE * 0.6}
    />
  );
}

// ---- Environment ----------------------------------------------------------
function Terrain() {
  const half = (GRID_SIZE * TILE) / 2;
  return (
    <group>
      {/* Base ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial color="#050914" metalness={0.4} roughness={0.85} />
      </mesh>
      {/* Play platform */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[GRID_SIZE * TILE + 2, GRID_SIZE * TILE + 2]} />
        <meshStandardMaterial color="#0a1428" metalness={0.5} roughness={0.6} />
      </mesh>
      {/* Emissive grid lines */}
      <gridHelper
        args={[GRID_SIZE * TILE, GRID_SIZE, '#1f6feb', '#123a66']}
        position={[0, 0.02, 0]}
      />
      {/* Perimeter glow ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[half + 1.2, half + 2, 64]} />
        <meshStandardMaterial color="#0ea5e9" emissive="#0ea5e9" emissiveIntensity={1.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// ---- Buildings ------------------------------------------------------------
function MainRepository({ selected, onSelect }: { selected: boolean; onSelect: () => void }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ring.current) ring.current.rotation.z += dt * 0.5;
  });
  const [x, , z] = gridToWorld(6, 6);
  return (
    <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      {/* base */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.6, 3, 0.8, 6]} />
        <meshStandardMaterial color="#1a1206" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* tower */}
      <mesh position={[0, 2.6, 0]} castShadow>
        <boxGeometry args={[2.6, 4, 2.6]} />
        <meshStandardMaterial color="#3a2a08" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 5, 0]} castShadow>
        <boxGeometry args={[1.8, 1.4, 1.8]} />
        <meshStandardMaterial color="#5c4210" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* glowing core */}
      <mesh position={[0, 6.1, 0]}>
        <octahedronGeometry args={[0.9, 0]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={2.2} />
      </mesh>
      {/* emissive trim */}
      <mesh position={[0, 2.6, 0]}>
        <boxGeometry args={[2.72, 0.12, 2.72]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.6} />
      </mesh>
      {/* orbit ring */}
      <mesh ref={ring} position={[0, 6.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.6, 0.06, 8, 48]} />
        <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={1.8} />
      </mesh>
      {selected && <SelectionRing radius={3.4} color="#fbbf24" />}
      <Html position={[0, 8, 0]} center distanceFactor={30} pointerEvents="none">
        <div className="px-2 py-0.5 rounded bg-slate-950/70 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-widest whitespace-nowrap">
          Main Repository
        </div>
      </Html>
    </group>
  );
}

function GitBase({ b, selected, onSelect }: { b: SliceBuilding; selected: boolean; onSelect: () => void }) {
  const body = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const [progress, setProgress] = useState(0);
  const [x, , z] = gridToWorld(b.gridX, b.gridY);

  useFrame((_, dt) => {
    if (b.status === 'constructing' && b.underConstructionUntil && b.constructionDuration) {
      const remaining = b.underConstructionUntil - Date.now();
      const p = 1 - Math.max(0, remaining) / b.constructionDuration;
      const clamped = Math.min(1, Math.max(0, p));
      setProgress(clamped);
      if (body.current) body.current.scale.y = 0.08 + clamped * 0.92;
    } else if (body.current && body.current.scale.y !== 1) {
      body.current.scale.y = 1;
    }
    if (ring.current) ring.current.rotation.z += dt * (b.status === 'active' ? 0.8 : 2.2);
  });

  const constructing = b.status === 'constructing';
  const emissiveIntensity = constructing ? 0.6 : 1.6;

  return (
    <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <group ref={body} position={[0, 0, 0]}>
        {/* body */}
        <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.4, 2.4, 2.4]} />
          <meshStandardMaterial
            color={constructing ? '#0f2318' : '#0c3b25'}
            emissive="#10b981"
            emissiveIntensity={emissiveIntensity * 0.25}
            metalness={0.6}
            roughness={0.4}
            transparent={constructing}
            opacity={constructing ? 0.75 : 1}
          />
        </mesh>
        {/* emissive trim */}
        <mesh position={[0, 2.42, 0]}>
          <boxGeometry args={[2.5, 0.14, 2.5]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={emissiveIntensity} />
        </mesh>
        {/* branch node */}
        <mesh position={[0, 3.1, 0]}>
          <icosahedronGeometry args={[0.7, 0]} />
          <meshStandardMaterial color="#34d399" emissive="#34d399" emissiveIntensity={constructing ? 0.4 : 2} />
        </mesh>
      </group>

      {/* construction scaffold ring */}
      <mesh ref={ring} position={[0, constructing ? 0.4 : 3.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[constructing ? 1.9 : 1.2, 0.05, 8, 40]} />
        <meshStandardMaterial
          color={constructing ? '#f59e0b' : '#34d399'}
          emissive={constructing ? '#f59e0b' : '#34d399'}
          emissiveIntensity={1.6}
        />
      </mesh>

      {selected && <SelectionRing radius={2.6} color="#34d399" />}

      {constructing && (
        <Html position={[0, 4.4, 0]} center distanceFactor={26} pointerEvents="none">
          <div className="flex flex-col items-center gap-1">
            <div className="text-[10px] font-black text-amber-300 uppercase tracking-widest">
              Building {Math.round(progress * 100)}%
            </div>
            <div className="w-16 h-1.5 bg-slate-900/80 rounded-full overflow-hidden border border-amber-500/40">
              <div className="h-full bg-amber-400" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        </Html>
      )}
      {!constructing && (
        <Html position={[0, 4, 0]} center distanceFactor={30} pointerEvents="none">
          <div className="px-2 py-0.5 rounded bg-slate-950/70 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase tracking-widest whitespace-nowrap">
            Git Base
          </div>
        </Html>
      )}
    </group>
  );
}

function SelectionRing({ radius, color }: { radius: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * 0.6;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
      <ringGeometry args={[radius, radius + 0.25, 48]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} side={THREE.DoubleSide} transparent opacity={0.8} />
    </mesh>
  );
}

// ---- Placement ------------------------------------------------------------
function PlacementLayer() {
  const placing = useGame((s) => s.placing);
  const buildings = useGame((s) => s.buildings);
  const placeGitBase = useGame((s) => s.placeGitBase);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);

  const occupied = (x: number, y: number) => buildings.some((b) => b.gridX === x && b.gridY === y);

  const toCell = (e: ThreeEvent<PointerEvent>) => {
    const gx = Math.round(e.point.x / TILE + OFFSET);
    const gy = Math.round(e.point.z / TILE + OFFSET);
    if (gx < 0 || gy < 0 || gx >= GRID_SIZE || gy >= GRID_SIZE) return null;
    return { x: gx, y: gy };
  };

  const valid = ghost && !occupied(ghost.x, ghost.y);

  return (
    <group>
      {/* invisible pointer-catching plane over the board */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.03, 0]}
        visible={false}
        onPointerMove={(e) => {
          if (!placing) return;
          setGhost(toCell(e));
        }}
        onPointerOut={() => setGhost(null)}
        onClick={(e) => {
          if (!placing) return;
          e.stopPropagation();
          const cell = toCell(e);
          if (cell && !occupied(cell.x, cell.y)) placeGitBase(cell.x, cell.y);
        }}
      >
        <planeGeometry args={[GRID_SIZE * TILE, GRID_SIZE * TILE]} />
        <meshBasicMaterial />
      </mesh>

      {/* suggested location marker */}
      {placing && !occupied(SUGGESTED_GIT.x, SUGGESTED_GIT.y) && (
        <SuggestedMarker gx={SUGGESTED_GIT.x} gy={SUGGESTED_GIT.y} />
      )}

      {/* ghost preview */}
      {placing && ghost && (
        <group position={gridToWorld(ghost.x, ghost.y)}>
          <mesh position={[0, 1, 0]}>
            <boxGeometry args={[2.4, 2, 2.4]} />
            <meshStandardMaterial
              color={valid ? '#34d399' : '#ef4444'}
              emissive={valid ? '#10b981' : '#ef4444'}
              emissiveIntensity={0.8}
              transparent
              opacity={0.4}
              wireframe
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

function SuggestedMarker({ gx, gy }: { gx: number; gy: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 3) * 0.12;
      ref.current.scale.set(s, 1, s);
    }
  });
  const [x, , z] = gridToWorld(gx, gy);
  return (
    <group position={[x, 0, z]}>
      <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[1.4, 1.8, 40]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.8} side={THREE.DoubleSide} transparent opacity={0.85} />
      </mesh>
      <Html position={[0, 2.6, 0]} center distanceFactor={28} pointerEvents="none">
        <div className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/60 text-sky-200 text-[9px] font-black uppercase tracking-widest whitespace-nowrap animate-pulse">
          Deploy Git Base Here
        </div>
      </Html>
    </group>
  );
}

// ---- Scene ----------------------------------------------------------------
function Scene() {
  const buildings = useGame((s) => s.buildings);
  const selectedId = useGame((s) => s.selectedId);
  const select = useGame((s) => s.select);

  return (
    <>
      <color attach="background" args={['#020617']} />
      <fog attach="fog" args={['#020617', 60, 160]} />

      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#1e3a8a', '#020617', 0.5]} />
      <directionalLight position={[20, 30, 15]} intensity={1.1} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-15, 12, -10]} intensity={120} color="#d946ef" />
      <pointLight position={[15, 10, 12]} intensity={100} color="#0ea5e9" />

      <Terrain />
      <PlacementLayer />

      {buildings.map((b) => (
        <group key={b.id}>
          {b.type === 'townhall' ? (
            <MainRepository selected={selectedId === b.id} onSelect={() => select(b.id)} />
          ) : (
            <GitBase b={b} selected={selectedId === b.id} onSelect={() => select(b.id)} />
          )}
        </group>
      ))}

      <CameraRig />
    </>
  );
}

export function GameCanvas() {
  const home = useMemo(() => HOME_POS.toArray() as [number, number, number], []);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: home, fov: 45, near: 0.1, far: 400 }}
      onPointerMissed={() => useGame.getState().select(null)}
    >
      <Scene />
    </Canvas>
  );
}
