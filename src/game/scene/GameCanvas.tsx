import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls';
import { Html } from '@react-three/drei/web/Html';
import * as THREE from 'three';
import { useGame, GRID_SIZE, WORLD_TILE_SIZE, SliceBuilding, isPlacementValid } from '@/src/game/state/slice';
import { BUILDING_CATALOG, CROPS, type BuildingId, type CropId } from '@/src/game/content/definitions';

const TILE = WORLD_TILE_SIZE;
const OFFSET = (GRID_SIZE - 1) / 2;
const gridToWorld = (gx: number, gy: number): [number, number, number] => [(gx - OFFSET) * TILE, 0, (gy - OFFSET) * TILE];
export const SUGGESTED_GIT = { x: 8, y: 11 };
const SUGGESTED_CICD = { x: 10, y: 8 };
const SUGGESTED_BUILDINGS: Partial<Record<BuildingId, { x: number; y: number }>> = {
  gold_mine: { x: 5, y: 8 }, gold_storage: { x: 11, y: 5 }, elixir_collector: { x: 5, y: 5 }, elixir_storage: { x: 11, y: 11 }, docker_yard: { x: 8, y: 4 }, automation_guild: { x: 5, y: 11 }, crop_farm: { x: 13, y: 8 }, processing_workshop: { x: 2, y: 11 },
};
const HOME_TARGET = new THREE.Vector3(...gridToWorld(Math.floor(GRID_SIZE / 2), Math.floor(GRID_SIZE / 2)));
const FOCUS_TARGET = HOME_TARGET.clone();

function Terrain() {
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#78bd55', roughness: 1 }), []);
  const tileLine = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d8efaa', transparent: true, opacity: 0.32 }), []);
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.3, 0]} receiveShadow><planeGeometry args={[240, 240]} /><meshStandardMaterial color="#b9d8ec" roughness={1} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow><circleGeometry args={[52, 64]} /><primitive object={grass} attach="material" /></mesh>
    <mesh position={[0, -0.58, 0]}><cylinderGeometry args={[52, 54, 0.8, 64]} /><meshStandardMaterial color="#9b7048" roughness={1} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}><planeGeometry args={[GRID_SIZE * TILE, GRID_SIZE * TILE]} /><meshBasicMaterial color="#8dc967" transparent opacity={0.2} /></mesh>
    {Array.from({ length: GRID_SIZE + 1 }, (_, i) => {
      const p = -GRID_SIZE * TILE / 2 + i * TILE;
      return <React.Fragment key={i}>
        <mesh position={[p, 0.025, 0]}><boxGeometry args={[0.035, 0.012, GRID_SIZE * TILE]} /><primitive object={tileLine} attach="material" /></mesh>
        <mesh position={[0, 0.025, p]}><boxGeometry args={[GRID_SIZE * TILE, 0.012, 0.035]} /><primitive object={tileLine} attach="material" /></mesh>
      </React.Fragment>;
    })}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}><ringGeometry args={[52.1, 52.5, 64]} /><meshStandardMaterial color="#e6c47c" roughness={1} side={THREE.DoubleSide} /></mesh>
    <group position={[0, 0, -39]}><mesh position={[0, 1.1, 0]}><boxGeometry args={[18, 2.2, 3]} /><meshStandardMaterial color="#d7f0ff" roughness={1} /></mesh>{Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[-8 + i * 2.25, 2.5 + (i % 2) * 0.5, 0]}><coneGeometry args={[1.7, 2.5, 6]} /><meshStandardMaterial color={i % 2 ? '#6bb5d6' : '#86c9e3'} roughness={1} /></mesh>)}</group>
  </group>;
}

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return <group position={position} scale={scale}>
    <mesh position={[0, 0.8, 0]} castShadow><cylinderGeometry args={[0.22, 0.34, 1.6, 6]} /><meshStandardMaterial color="#8d5a37" roughness={1} /></mesh>
    <mesh position={[0, 2.05, 0]} castShadow><icosahedronGeometry args={[1.35, 1]} /><meshStandardMaterial color="#4d9b50" roughness={1} flatShading /></mesh>
    <mesh position={[0.55, 2.15, 0.1]} castShadow><icosahedronGeometry args={[0.9, 1]} /><meshStandardMaterial color="#70b957" roughness={1} flatShading /></mesh>
    <mesh position={[-0.48, 2.35, -0.1]} castShadow><icosahedronGeometry args={[0.86, 1]} /><meshStandardMaterial color="#398748" roughness={1} flatShading /></mesh>
  </group>;
}

function Rock({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return <mesh position={position} scale={scale} rotation={[0.1, 0.4, 0]} castShadow><dodecahedronGeometry args={[0.85, 0]} /><meshStandardMaterial color="#a9a38b" roughness={1} flatShading /></mesh>;
}

function Props() {
  return <group>
    {[[ -58, -20, 1.1],[-53, 34, 0.9],[-42, 54, 1.15],[-10, -58, 0.9],[18, -60, 1.05],[52, -28, 1.2],[57, 8, 0.95],[44, 46, 1.1],[0, 59, 0.95],[-60, 5, 1.1],[32, 58, 0.8]].map(([x,z,s],i) => <group key={i}><Tree position={[x, 0, z]} scale={s} /></group>)}
    {[[ -44, -42],[-20, 57],[45, 42],[61, -12],[-62, 21],[24, -60]].map(([x,z],i) => <group key={i}><Rock position={[x, 0.2, z]} scale={0.8 + (i % 3) * 0.2} /></group>)}
    <group position={[-53, 0, -2]}><mesh position={[0, 0.55, 0]}><cylinderGeometry args={[0.65,0.75,1.1,8]} /><meshStandardMaterial color="#d89b45" /></mesh><mesh position={[0,1.2,0]}><cylinderGeometry args={[0.68,0.68,0.12,8]} /><meshStandardMaterial color="#f2d078" /></mesh><mesh position={[0,1.3,0]}><cylinderGeometry args={[0.45,0.45,0.06,8]} /><meshStandardMaterial color="#b9e3e8" /></mesh></group>
    <group position={[54,0,-2]}><mesh position={[0,0.5,0]}><boxGeometry args={[1.6,1,1.6]} /><meshStandardMaterial color="#bd824b" /></mesh><mesh position={[0,1.1,0]}><coneGeometry args={[1.35,1.1,4]} /><meshStandardMaterial color="#c95845" /></mesh></group>
    <group position={[-1,0,-57]}><mesh position={[0,1.35,0]} castShadow><cylinderGeometry args={[0.1,0.12,2.7,8]} /><meshStandardMaterial color="#9e663b" /></mesh><mesh position={[0,2.85,0]}><coneGeometry args={[0.58,0.6,8]} /><meshStandardMaterial color="#f3d678" /></mesh><mesh position={[0,3.35,0]}><coneGeometry args={[0.34,0.5,8]} /><meshStandardMaterial color="#fff0b2" /></mesh></group>
  </group>;
}

function SelectionRing({ radius, color }: { radius: number; color: string }) {
  return <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.08,0]}><ringGeometry args={[radius, radius + 0.15, 40]} /><meshBasicMaterial color={color} transparent opacity={0.7} side={THREE.DoubleSide} /></mesh>;
}

function BuildingAnnotation({ position, visible, progress = false, children }: { position: [number, number, number]; visible: boolean; progress?: boolean; children: React.ReactNode }) {
  if (!visible) return null;
  return <Html position={position} center distanceFactor={30} pointerEvents="none" zIndexRange={[4, 0]}>
    <div className={progress ? 'village-progress' : 'village-label'}>{children}</div>
  </Html>;
}

function Headquarters({ b, selected, onSelect, suppressAnnotations }: { b: SliceBuilding; selected: boolean; onSelect: () => void; suppressAnnotations: boolean }) {
  const placing = useGame((state) => state.placing);
  const [x,,z] = gridToWorld(6,6);
  return <group position={[x,0,z]} onClick={(e) => {e.stopPropagation();if(!placing)onSelect();}}>
    <mesh position={[0,0.22,0]} castShadow receiveShadow><cylinderGeometry args={[4.2,4.5,0.45,8]} /><meshStandardMaterial color="#dfc579" roughness={1} /></mesh>
    <mesh position={[0,0.5,0]} castShadow><boxGeometry args={[5.2,0.32,5.2]} /><meshStandardMaterial color="#b77a4d" roughness={1} /></mesh>
    <mesh position={[0,2.1,0]} castShadow><boxGeometry args={[4.4,3,4.2]} /><meshStandardMaterial color="#f2dfb4" roughness={0.95} /></mesh>
    <mesh position={[0,3.8,0]} castShadow><coneGeometry args={[3.5,2.2,4]} /><meshStandardMaterial color="#bd5441" roughness={1} flatShading /></mesh>
    <mesh position={[0,1.15,2.11]}><boxGeometry args={[1.15,1.8,0.12]} /><meshStandardMaterial color="#845c3d" roughness={1} /></mesh>
    {[-1.35,1.35].map((wx)=>[-1.25,1.25].map((wz)=><mesh key={`${wx}-${wz}`} position={[wx,1.45,wz]}><boxGeometry args={[0.72,0.88,0.74]} /><meshStandardMaterial color="#b6d6dc" roughness={0.6} /></mesh>))}
    <mesh position={[0,5.05,0]}><cylinderGeometry args={[0.08,0.08,1.7,6]} /><meshStandardMaterial color="#8f6239" /></mesh><mesh position={[0.38,5.4,0]}><planeGeometry args={[0.9,0.5]} /><meshStandardMaterial color="#75a8d7" side={THREE.DoubleSide} /></mesh>
    {selected && !suppressAnnotations && <SelectionRing radius={4.8} color="#f6c84a" />}
    <BuildingAnnotation position={[0,6.25,0]} visible={!suppressAnnotations}>CLASHING DEVTOOLS <b>HQ · LV {b.level}</b></BuildingAnnotation>
  </group>;
}

function GitBase({ b, selected, onSelect, suppressAnnotations }: { b: SliceBuilding; selected: boolean; onSelect: () => void; suppressAnnotations: boolean }) {
  const [x,,z] = gridToWorld(b.gridX,b.gridY);
  const placing = useGame((state) => state.placing);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (b.status !== 'constructing') return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [b.status]);
  const progress = b.constructionDuration && b.underConstructionUntil ? Math.min(1, Math.max(0, 1 - (b.underConstructionUntil - now) / b.constructionDuration)) : 1;
  return <group position={[x,0,z]} onClick={(e)=>{e.stopPropagation();if(!placing)onSelect();}}>
    <mesh position={[0,0.25,0]} castShadow><cylinderGeometry args={[2.1,2.3,0.5,8]} /><meshStandardMaterial color="#d8bd78" /></mesh>
    <mesh position={[0,1.4,0]} castShadow><boxGeometry args={[2.6,2.3,2.6]} /><meshStandardMaterial color={b.status === 'active' ? '#e8d9b8' : '#b8b6a9'} /></mesh>
    <mesh position={[0,2.75,0]} castShadow><coneGeometry args={[2,1.5,4]} /><meshStandardMaterial color="#5e9b70" flatShading /></mesh>
    <mesh position={[0,1.55,1.32]}><boxGeometry args={[0.6,0.8,0.08]} /><meshStandardMaterial color="#8b623f" /></mesh>
    {selected && !suppressAnnotations && <SelectionRing radius={2.7} color="#5da96a" />}
    <BuildingAnnotation position={[0,b.status === 'constructing' ? 4 : 3.7,0]} visible={!suppressAnnotations && (selected || b.status !== 'active')} progress={b.status === 'constructing'}>{b.status === 'queued' ? 'QUEUED' : b.status === 'constructing' ? b.pendingUpgradeLevel ? `UPGRADE LV ${b.pendingUpgradeLevel} · ${Math.round(progress*100)}%` : `BUILDING ${Math.round(progress*100)}%` : 'GIT BASE'}</BuildingAnnotation>
  </group>;
}

function PipelineWorkshop({ b, selected, onSelect, suppressAnnotations }: { b: SliceBuilding; selected: boolean; onSelect: () => void; suppressAnnotations: boolean }) {
  const [x,,z] = gridToWorld(b.gridX,b.gridY);
  const placing = useGame((state) => state.placing);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (b.status !== 'constructing') return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [b.status]);
  const progress = b.constructionDuration && b.underConstructionUntil ? Math.min(1, Math.max(0, 1 - (b.underConstructionUntil - now) / b.constructionDuration)) : 1;
  return <group position={[x,0,z]} onClick={(e)=>{e.stopPropagation();if(!placing)onSelect();}}>
    <mesh position={[0,0.24,0]} castShadow><cylinderGeometry args={[3.1,3.35,0.48,8]} /><meshStandardMaterial color="#d6bf83" /></mesh>
    <mesh position={[0,1.5,0]} castShadow receiveShadow><boxGeometry args={[4.2,2.5,3.5]} /><meshStandardMaterial color={b.status === 'active' ? '#e8dfc3' : '#b8b6a9'} roughness={0.95} /></mesh>
    <mesh position={[0,2.9,0]} castShadow><coneGeometry args={[3,1.3,4]} /><meshStandardMaterial color="#6d94b6" flatShading /></mesh>
    <mesh position={[0,0.85,1.78]}><boxGeometry args={[2.8,0.28,0.12]} /><meshStandardMaterial color="#bf9855" /></mesh>
    <mesh position={[-1.15,1.45,1.82]} castShadow><boxGeometry args={[0.8,1.05,0.22]} /><meshStandardMaterial color="#5c9d78" /></mesh>
    <mesh position={[0,1.45,1.82]} castShadow><boxGeometry args={[0.8,1.05,0.22]} /><meshStandardMaterial color="#6c9fc3" /></mesh>
    <mesh position={[1.15,1.45,1.82]} castShadow><boxGeometry args={[0.8,1.05,0.22]} /><meshStandardMaterial color="#d9aa56" /></mesh>
    <mesh position={[0,1.55,1.96]}><boxGeometry args={[1.9,0.22,0.08]} /><meshStandardMaterial color="#d97756" /></mesh>
    {selected && !suppressAnnotations && <SelectionRing radius={3.8} color="#629bc5" />}
    <BuildingAnnotation position={[0,b.status === 'constructing' ? 4.3 : 4.1,0]} visible={!suppressAnnotations && (selected || b.status !== 'active')} progress={b.status === 'constructing'}>{b.status === 'queued' ? 'QUEUED' : b.status === 'constructing' ? b.pendingUpgradeLevel ? `UPGRADE LV ${b.pendingUpgradeLevel} · ${Math.round(progress*100)}%` : `BUILDING ${Math.round(progress*100)}%` : 'PIPELINE WORKSHOP'}</BuildingAnnotation>
  </group>;
}

function EconomyBuilding({ b, selected, onSelect, suppressAnnotations }: { b: SliceBuilding; selected: boolean; onSelect: () => void; suppressAnnotations: boolean }) {
  const [x,,z] = gridToWorld(b.gridX,b.gridY);
  const placing = useGame((state) => state.placing);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (b.status !== 'constructing') return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [b.status]);
  const progress = b.constructionDuration && b.underConstructionUntil ? Math.min(1, Math.max(0, 1 - (b.underConstructionUntil - now) / b.constructionDuration)) : 1;
  const color = b.type === 'gold_mine' || b.type === 'gold_storage' ? '#d8a844' : b.type === 'automation_guild' ? '#648da0' : '#9875bd';
  const name = BUILDING_CATALOG[b.type as BuildingId].name;
  const farmPlots = useGame((state) => state.farmPlots);
  return <group position={[x,0,z]} onClick={(e)=>{e.stopPropagation();if(!placing)onSelect();}}>
    <mesh position={[0,0.22,0]} castShadow><cylinderGeometry args={[2,2.3,0.44,8]} /><meshStandardMaterial color="#d8bd78" /></mesh>
    {b.type === 'gold_mine' && <>
      <mesh position={[0,0.95,0]} castShadow><boxGeometry args={[2.8,1.4,2.5]} /><meshStandardMaterial color="#b9814d" /></mesh>
      <mesh position={[0,1.85,0]} castShadow><coneGeometry args={[2,1.1,4]} /><meshStandardMaterial color="#9d6544" flatShading /></mesh>
      <mesh position={[0,0.85,1.28]}><boxGeometry args={[0.7,0.9,0.08]} /><meshStandardMaterial color={color} /></mesh>
      {[-0.8,0.8].map((px)=><mesh key={px} position={[px,0.55,0.1]}><dodecahedronGeometry args={[0.35,0]} /><meshStandardMaterial color="#e8c458" flatShading /></mesh>)}
    </>}
    {b.type === 'gold_storage' && <>
      <mesh position={[0,1.25,0]} castShadow><cylinderGeometry args={[1.45,1.65,2.1,8]} /><meshStandardMaterial color="#dbb755" roughness={0.8} /></mesh>
      <mesh position={[0,2.4,0]} castShadow><coneGeometry args={[1.65,0.65,8]} /><meshStandardMaterial color="#f0d47a" flatShading /></mesh>
      <mesh position={[0,1.2,1.53]}><boxGeometry args={[0.55,0.65,0.08]} /><meshStandardMaterial color="#9b6c37" /></mesh>
    </>}
    {b.type === 'elixir_collector' && <>
      <mesh position={[0,1.05,0]} castShadow><cylinderGeometry args={[0.85,1.05,1.7,8]} /><meshStandardMaterial color="#8f78b5" /></mesh>
      <mesh position={[0,1.95,0]} castShadow><icosahedronGeometry args={[0.8,0]} /><meshStandardMaterial color="#d2b1f0" emissive="#8c62bb" emissiveIntensity={0.28} flatShading /></mesh>
      <mesh position={[0,0.7,0.95]}><boxGeometry args={[0.85,0.35,0.12]} /><meshStandardMaterial color="#cbb4dc" /></mesh>
    </>}
    {b.type === 'elixir_storage' && <>
      <mesh position={[0,1.25,0]} castShadow><cylinderGeometry args={[1.45,1.65,2.1,8]} /><meshStandardMaterial color="#9775bd" roughness={0.8} /></mesh>
      <mesh position={[0,2.4,0]} castShadow><coneGeometry args={[1.65,0.65,8]} /><meshStandardMaterial color="#c3a3dc" flatShading /></mesh>
      <mesh position={[0,1.2,1.53]}><boxGeometry args={[0.55,0.65,0.08]} /><meshStandardMaterial color="#62497d" /></mesh>
    </>}
    {b.type === 'docker_yard' && <>
      <mesh position={[0,0.9,0]} castShadow receiveShadow><boxGeometry args={[3.2,1.45,2.9]} /><meshStandardMaterial color={b.status === 'active' ? '#d8dfd0' : '#b8b6a9'} roughness={0.9} /></mesh>
      <mesh position={[0,1.72,0]} castShadow><boxGeometry args={[3.45,0.25,3.15]} /><meshStandardMaterial color="#617d83" roughness={0.85} /></mesh>
      <mesh position={[0,1.02,1.48]}><boxGeometry args={[1.18,0.8,0.08]} /><meshStandardMaterial color="#82a7a0" /></mesh>
      {[-0.9,0,0.9].map((px)=><group key={px} position={[px,0.58,-1.65]}><mesh castShadow><boxGeometry args={[0.72,0.95,0.72]} /><meshStandardMaterial color={px===0?'#d7a64e':'#6e9bac'} /></mesh><mesh position={[0,0.53,0]}><boxGeometry args={[0.74,0.12,0.74]} /><meshStandardMaterial color="#e4d29c" /></mesh></group>)}
      <mesh position={[0,2.45,0]} castShadow><cylinderGeometry args={[0.72,0.8,0.62,8]} /><meshStandardMaterial color="#8aa18a" /></mesh>
      <mesh position={[0,2.8,0]}><torusGeometry args={[0.48,0.08,6,12]} /><meshStandardMaterial color="#e6c765" /></mesh>
    </>}
    {b.type === 'automation_guild' && <>
      <mesh position={[0,0.95,0]} castShadow receiveShadow><boxGeometry args={[3.1,1.65,2.65]} /><meshStandardMaterial color={b.status === 'active' ? '#dce8da' : '#b8b6a9'} roughness={0.95} /></mesh>
      <mesh position={[0,1.95,0]} castShadow><coneGeometry args={[2.1,0.9,4]} /><meshStandardMaterial color="#547f8d" flatShading /></mesh>
      <mesh position={[0,0.95,1.35]}><boxGeometry args={[1.2,0.95,0.08]} /><meshStandardMaterial color="#c89a51" /></mesh>
      <mesh position={[0,2.45,0]}><cylinderGeometry args={[0.1,0.12,0.75,6]} /><meshStandardMaterial color="#8b6847" /></mesh>
      <mesh position={[0.4,2.65,0]}><planeGeometry args={[0.75,0.42]} /><meshStandardMaterial color="#78aa75" side={THREE.DoubleSide} /></mesh>
    </>}
    {b.type === 'crop_farm' && <>
      <mesh position={[0,0.78,0]} castShadow receiveShadow><boxGeometry args={[2.65,1.25,2.2]} /><meshStandardMaterial color={b.status === 'active' ? '#e8dfb6' : '#b8b6a9'} /></mesh>
      <mesh position={[0,1.48,0]} castShadow><coneGeometry args={[1.9,0.85,4]} /><meshStandardMaterial color="#bb7751" flatShading /></mesh>
      <mesh position={[0,0.65,1.14]}><boxGeometry args={[0.72,0.72,0.08]} /><meshStandardMaterial color="#75a978" /></mesh>
      {farmPlots.map((plot,index)=><group key={index} position={[-1.55+index*1.55,0.12,2.35]}>
        <mesh receiveShadow><boxGeometry args={[1.25,0.16,1.1]} /><meshStandardMaterial color="#8b6848" roughness={1} /></mesh>
        {plot&&Array.from({length:CROPS[plot.cropId].yield},(_,plant)=>{
          const colors:Record<CropId,string>={wheat:'#d9b84c',berries:'#a94f60',herbs:'#5eaa62'};
          return <mesh key={plant} position={[-0.4+(plant%3)*0.4,0.34+Math.floor(plant/3)*0.15,-0.28+Math.floor(plant/3)*0.18]} castShadow><coneGeometry args={[0.13,0.46,5]} /><meshStandardMaterial color={colors[plot.cropId]} flatShading /></mesh>;
        })}
      </group>)}
    </>}
    {b.type === 'processing_workshop' && <>
      <mesh position={[0,0.85,0]} castShadow receiveShadow><boxGeometry args={[2.9,1.45,2.55]} /><meshStandardMaterial color={b.status === 'active' ? '#e5dfc3' : '#b8b6a9'} /></mesh>
      <mesh position={[0,1.7,0]} castShadow><coneGeometry args={[2.05,0.95,4]} /><meshStandardMaterial color="#7b98a6" flatShading /></mesh>
      <mesh position={[0,1.12,1.32]}><boxGeometry args={[0.82,0.92,0.1]} /><meshStandardMaterial color="#e0b85c" /></mesh>
      <mesh position={[0,2.35,0]} castShadow><cylinderGeometry args={[0.34,0.42,0.72,7]} /><meshStandardMaterial color="#8c7960" /></mesh>
    </>}
    {selected && !suppressAnnotations && <SelectionRing radius={2.7} color={color} />}
    <BuildingAnnotation position={[0,b.status === 'constructing' ? 3.5 : 3.1,0]} visible={!suppressAnnotations && (selected || b.status !== 'active')} progress={b.status === 'constructing'}>{b.status === 'queued' ? 'QUEUED' : b.status === 'constructing' ? b.pendingUpgradeLevel ? `UPGRADE LV ${b.pendingUpgradeLevel} · ${Math.round(progress*100)}%` : `BUILDING ${Math.round(progress*100)}%` : name.toUpperCase()}</BuildingAnnotation>
  </group>;
}

function PlacementLayer({ suppressAnnotations }: { suppressAnnotations: boolean }) {
  const placing = useGame((s)=>s.placing); const buildings = useGame((s)=>s.buildings); const placeBuilding = useGame((s)=>s.placeBuilding);
  const [ghost,setGhost] = useState<{x:number;y:number}|null>(null);
  useEffect(() => { if (suppressAnnotations) setGhost(null); }, [suppressAnnotations]);
  const validTile=(x:number,y:number)=>isPlacementValid(buildings,x,y,placing ?? 'git_base');
  const toCell=(e:{point:THREE.Vector3})=>{const gx=Math.round(e.point.x/TILE+OFFSET);const gy=Math.round(e.point.z/TILE+OFFSET);return gx>=0&&gy>=0&&gx<GRID_SIZE&&gy<GRID_SIZE?{x:gx,y:gy}:null;};
  const valid=ghost&&validTile(ghost.x,ghost.y);
  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    if (!placing) return;
    const next = toCell(event);
    setGhost((current) => current?.x === next?.x && current?.y === next?.y ? current : next);
  };
  const suggested = placing === 'pipeline_workshop' ? SUGGESTED_CICD : placing && placing !== 'townhall' ? SUGGESTED_BUILDINGS[placing] ?? SUGGESTED_GIT : SUGGESTED_GIT;
  const previewSize = placing === 'pipeline_workshop' ? [3.8,2.4,3.3] as [number,number,number] : [2.8,2,2.8] as [number,number,number];
  return <group>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.06,0]} onPointerMove={handleMove} onPointerOut={()=>setGhost(null)} onClick={(e)=>{if(!placing)return;e.stopPropagation();const cell=toCell(e);if(cell&&validTile(cell.x,cell.y))placeBuilding(cell.x,cell.y);}}><planeGeometry args={[GRID_SIZE*TILE,GRID_SIZE*TILE]} /><meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} side={THREE.DoubleSide} /></mesh>
    {placing&&!suppressAnnotations&&validTile(suggested.x,suggested.y)&&<mesh position={[...gridToWorld(suggested.x,suggested.y).map((v,i)=>i===1?0.1:v) as [number,number,number]]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[1.35,1.7,32]} /><meshBasicMaterial color="#f4cf59" side={THREE.DoubleSide} /></mesh>}
    {placing&&!suppressAnnotations&&ghost&&<mesh position={gridToWorld(ghost.x,ghost.y).map((v,i)=>i===1?1:v) as [number,number,number]}><boxGeometry args={previewSize} /><meshBasicMaterial color={valid?'#69b96a':'#d96150'} transparent opacity={0.38} wireframe /></mesh>}
  </group>;
}

function BuilderWorker({ building }: { building: SliceBuilding }) {
  const worker = useRef<THREE.Group>(null);
  const [x,,z] = gridToWorld(building.gridX, building.gridY);
  const phase = useMemo(() => [...building.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 628 / 100, [building.id]);
  useFrame(({ clock }) => {
    if (!worker.current) return;
    const angle = clock.elapsedTime * 1.2 + phase;
    worker.current.position.set(x + Math.cos(angle) * 3, 0, z + Math.sin(angle) * 3);
    worker.current.rotation.y = -angle + Math.PI / 2;
  });
  return <group ref={worker}>
    <mesh position={[0,0.65,0]} castShadow><capsuleGeometry args={[0.28,0.55,4,8]} /><meshStandardMaterial color="#477e71" roughness={0.9}/></mesh>
    <mesh position={[0,1.18,0]} castShadow><sphereGeometry args={[0.27,10,8]}/><meshStandardMaterial color="#e8ba8a" roughness={0.9}/></mesh>
    <mesh position={[0,1.42,0]} castShadow><cylinderGeometry args={[0.29,0.31,0.12,8]}/><meshStandardMaterial color="#edc95c" roughness={0.8}/></mesh>
  </group>;
}

function Scene({ suppressAnnotations }: { suppressAnnotations: boolean }) {
  const buildings=useGame((s)=>s.buildings); const selectedId=useGame((s)=>s.selectedId); const select=useGame((s)=>s.select);
  return <>
    <color attach="background" args={['#c8e7f4']} /><fog attach="fog" args={['#c8e7f4',75,145]} />
    <hemisphereLight args={['#effbff','#77934f',2.1]} /><directionalLight position={[-22,32,18]} intensity={2.3} castShadow shadow-mapSize={[1024,1024]} />
    <Terrain/><Props/><PlacementLayer suppressAnnotations={suppressAnnotations}/>
    {buildings.map((b)=><group key={b.id}>{b.type==='townhall'?<Headquarters b={b} selected={selectedId===b.id} onSelect={()=>select(b.id)} suppressAnnotations={suppressAnnotations}/>:b.type==='git_base'?<GitBase b={b} selected={selectedId===b.id} onSelect={()=>select(b.id)} suppressAnnotations={suppressAnnotations}/>:b.type==='pipeline_workshop'?<PipelineWorkshop b={b} selected={selectedId===b.id} onSelect={()=>select(b.id)} suppressAnnotations={suppressAnnotations}/>:<EconomyBuilding b={b} selected={selectedId===b.id} onSelect={()=>select(b.id)} suppressAnnotations={suppressAnnotations}/>}</group>)}
    {buildings.filter((building) => building.status === 'constructing').map((building) => <BuilderWorker key={`builder-${building.id}`} building={building}/>) }
    <CameraRig />
  </>;
}

function CameraRig() {
  const controls = useRef<any>(null);
  const requested = useGame((state) => state.focusRequested);
  const observed = useRef(requested);
  const animating = useRef(false);
  const focusPosition = useMemo(() => new THREE.Vector3(FOCUS_TARGET.x + 25, 31, FOCUS_TARGET.z + 27), []);

  useFrame(({ camera }) => {
    if (requested !== observed.current) {
      observed.current = requested;
      animating.current = true;
    }
    if (!controls.current) return;
    if (!animating.current) {
      controls.current.target.clampLength(0, 62);
      return;
    }
    camera.position.lerp(focusPosition, 0.1);
    controls.current.target.lerp(FOCUS_TARGET, 0.1);
    controls.current.update();
    if (camera.position.distanceToSquared(focusPosition) < 0.04) animating.current = false;
  });

  return <OrbitControls ref={controls} makeDefault target={HOME_TARGET} enablePan enableDamping dampingFactor={0.08} minDistance={30} maxDistance={104} minPolarAngle={0.38} maxPolarAngle={Math.PI/2.25} />;
}

export function GameCanvas({ suppressAnnotations = false }: { suppressAnnotations?: boolean }) {
  return <Canvas shadows dpr={[1,1.35]} camera={{position:[40,54,42],fov:42,near:0.1,far:320}} onPointerMissed={()=>useGame.getState().select(null)}><Scene suppressAnnotations={suppressAnnotations}/></Canvas>;
}
