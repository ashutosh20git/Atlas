"use client";
// 3D view of a practice bench (guide 8.2). It only draws the state from src/lib/sim/pege/bench.ts
// for the experiment's setup (benches.ts): all rules live there, so this view and the 2D drawing
// cannot disagree. Loaded only when the Practice lab tab is opened and WebGL works.
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { BenchItem, BenchSetup, BenchState, ItemKind } from "@/lib/sim/pege/bench";
import { cableStates, meterTexts, scopeTrace, type CableState } from "@/lib/sim/pege/bench-view";

// Design tokens (globals.css). No colour per item; the accent marks what is wired or on.
const INK = "#1c2227";
const MUTED = "#56616b";
const LINE = "#d6dade";
const CONTROL = "#8a949d";
const SIDE = "#f6f7f8";
const ACCENT = "#1b4b8f";
const PAGE = "#ffffff";

type V3 = [number, number, number];

const SIZE: Record<ItemKind, V3> = {
  "ac-supply": [1.6, 1.0, 1.1],
  "dc-supply": [1.6, 1.0, 1.1],
  kit: [2.0, 0.25, 1.3],
  load: [1.8, 0.3, 0.9],
  meter: [1.1, 0.75, 0.7],
  cro: [1.9, 1.6, 1.2],
  control: [1.5, 0.7, 1.0],
  panel: [2.0, 1.0, 1.3],
  lamp: [0.8, 1.5, 0.8],
};
/** Height of the terminals on top of each kind of item. */
const TOP: Record<ItemKind, number> = { "ac-supply": 1.0, "dc-supply": 1.0, kit: 0.3, load: 0.32, meter: 0.77, cro: 1.62, control: 0.72, panel: 0.25, lamp: 0.2 };

function canvasTexture(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 192) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function labelTexture(text: string, sub?: string) {
  return canvasTexture((g, w, h) => {
    g.fillStyle = PAGE;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = INK;
    g.font = "600 54px 'Source Sans 3', system-ui, sans-serif";
    g.fillText(text, w / 2, sub ? h * 0.36 : h / 2);
    if (sub) {
      g.fillStyle = MUTED;
      g.font = "400 44px 'Source Sans 3', system-ui, sans-serif";
      g.fillText(sub, w / 2, h * 0.72);
    }
  });
}

function Label({ text, sub, at, width = 1.4, rotX = 0 }: { text: string; sub?: string; at: V3; width?: number; rotX?: number }) {
  const tex = useMemo(() => labelTexture(text, sub), [text, sub]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={at} rotation={[rotX, 0, 0]}>
      <planeGeometry args={[width, width * (192 / 512)]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function displayTexture(text: string) {
  return canvasTexture(
    (g, w, h) => {
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
      g.fillStyle = PAGE;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = "600 96px 'Source Code Pro', ui-monospace, monospace";
      g.fillText(text, w / 2, h / 2);
    },
    512,
    200,
  );
}

function Display({ text, at, size }: { text: string; at: V3; size: [number, number] }) {
  const tex = useMemo(() => displayTexture(text), [text]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={at}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function cellsTexture() {
  return canvasTexture(
    (g, w, h) => {
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = MUTED;
      g.lineWidth = 3;
      // 36 cells: 9 across, 4 down.
      for (let i = 1; i < 9; i++) {
        g.beginPath();
        g.moveTo((i * w) / 9, 0);
        g.lineTo((i * w) / 9, h);
        g.stroke();
      }
      for (let i = 1; i < 4; i++) {
        g.beginPath();
        g.moveTo(0, (i * h) / 4);
        g.lineTo(w, (i * h) / 4);
        g.stroke();
      }
      g.strokeStyle = LINE;
      g.lineWidth = 10;
      g.strokeRect(0, 0, w, h);
    },
    512,
    320,
  );
}

function PanelFace({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  const tex = useMemo(() => cellsTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[x, 0.6, z]} rotation={[0.75, 0, 0]}>
      <mesh castShadow>
        <boxGeometry args={[w, 0.06, d]} />
        <meshStandardMaterial color={INK} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={tex} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Body({ x, z, size, color = LINE }: { x: number; z: number; size: V3; color?: string }) {
  return (
    <mesh position={[x, size[1] / 2, z]} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
}

function PilotLamp({ on, at }: { on: boolean; at: V3 }) {
  return (
    <mesh position={at}>
      <sphereGeometry args={[0.09, 16, 16]} />
      <meshStandardMaterial color={on ? ACCENT : CONTROL} emissive={on ? ACCENT : "#000000"} emissiveIntensity={on ? 0.9 : 0} />
    </mesh>
  );
}

function scopeTexture(trace: number[], min: number, max: number) {
  return canvasTexture(
    (g, w, h) => {
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = MUTED;
      g.lineWidth = 1;
      for (let i = 1; i < 10; i++) {
        g.beginPath();
        g.moveTo((i * w) / 10, 0);
        g.lineTo((i * w) / 10, h);
        g.stroke();
      }
      for (let i = 1; i < 8; i++) {
        g.beginPath();
        g.moveTo(0, (i * h) / 8);
        g.lineTo(w, (i * h) / 8);
        g.stroke();
      }
      const y = (v: number) => h * 0.92 - ((v - min) / (max - min)) * h * 0.84;
      g.strokeStyle = CONTROL;
      g.beginPath();
      g.moveTo(0, y(0));
      g.lineTo(w, y(0));
      g.stroke();
      g.strokeStyle = PAGE;
      g.lineWidth = 4;
      g.beginPath();
      trace.forEach((v, i) => {
        const px = (i / (trace.length - 1)) * w;
        if (i === 0) g.moveTo(px, y(v));
        else g.lineTo(px, y(v));
      });
      g.stroke();
    },
    512,
    320,
  );
}

function Scope({ trace, min, max, at }: { trace: number[]; min: number; max: number; at: V3 }) {
  const tex = useMemo(() => scopeTexture(trace, min, max), [trace, min, max]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={at}>
      <planeGeometry args={[1.4, 0.88]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function Item({ item, on, meter, trace, scope }: { item: BenchItem; on: boolean; meter: string | null; trace: number[]; scope?: BenchSetup["scope"] }) {
  const [x, z] = item.at;
  const s = SIZE[item.kind];
  const front = z + s[2] / 2 + 0.01;
  switch (item.kind) {
    case "ac-supply":
    case "dc-supply":
      return (
        <group>
          <Body x={x} z={z} size={s} />
          <Label text={item.label} sub={`${item.sub}, ${on ? "on" : "off"}`} at={[x, 0.5, front]} width={1.45} />
          <PilotLamp on={on} at={[x + 0.55, s[1] + 0.06, z + 0.3]} />
        </group>
      );
    case "kit": {
      const n = item.devices ?? 1;
      const cols = Math.min(n, 2);
      return (
        <group>
          <Body x={x} z={z} size={s} />
          {Array.from({ length: n }, (_, i) => {
            const cx = cols === 1 ? 0 : i % 2 === 0 ? -0.5 : 0.5;
            const cz = n <= 2 ? 0 : i < 2 ? -0.3 : 0.3;
            return (
              <mesh key={i} position={[x + cx, s[1] + 0.12, z + cz]} castShadow>
                <cylinderGeometry args={[0.13, 0.13, 0.24, 20]} />
                <meshStandardMaterial color={CONTROL} metalness={0.4} roughness={0.5} />
              </mesh>
            );
          })}
          <Label text={item.label} sub={item.sub} at={[x, 0.95, z - s[2] / 2 + 0.1]} width={1.8} />
        </group>
      );
    }
    case "load":
      return (
        <group>
          <Body x={x} z={z} size={s} />
          <mesh position={[x, s[1] + 0.2, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 1.3, 24]} />
            <meshStandardMaterial color={CONTROL} roughness={0.6} />
          </mesh>
          <Label text={item.label} sub={item.sub} at={[x - 0.1, 0.95, z - 0.3]} width={1.5} />
        </group>
      );
    case "meter":
      return (
        <group>
          <Body x={x} z={z} size={s} />
          <Display text={meter ?? "– – –"} at={[x, 0.38, front]} size={[0.9, 0.35]} />
          <Label text={item.label} sub={item.sub} at={[x, s[1] + 0.3, z]} width={1.1} />
        </group>
      );
    case "cro":
      return (
        <group>
          <Body x={x} z={z} size={s} />
          <Scope trace={trace} min={scope?.min ?? 0} max={scope?.max ?? 1} at={[x - 0.15, 0.62, front]} />
          <Label text={item.label} sub={item.sub} at={[x - 0.15, 1.33, front]} width={1.1} />
        </group>
      );
    case "control":
      return (
        <group>
          <Body x={x} z={z} size={s} />
          <mesh position={[x + 0.45, s[1] / 2, front + 0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.12, 20]} />
            <meshStandardMaterial color={INK} />
          </mesh>
          <Label text={item.label} sub={item.sub} at={[x - 0.15, s[1] / 2, front]} width={1.15} />
        </group>
      );
    case "panel":
      return (
        <group>
          {/* Module tilted up towards the student and the lamp, on a stand. */}
          <PanelFace x={x} z={z} w={s[0]} d={s[2]} />
          <mesh position={[x, 0.25, z - 0.35]}>
            <boxGeometry args={[0.1, 0.5, 0.1]} />
            <meshStandardMaterial color={CONTROL} />
          </mesh>
          <Label text={item.label} sub={item.sub} at={[x, 0.2, z + 0.75]} width={1.3} rotX={-0.5} />
        </group>
      );
    case "lamp":
      return (
        <group>
          <mesh position={[x, 0.05, z]}>
            <cylinderGeometry args={[0.35, 0.35, 0.1, 24]} />
            <meshStandardMaterial color={CONTROL} />
          </mesh>
          <mesh position={[x, 0.7, z]}>
            <cylinderGeometry args={[0.05, 0.05, 1.3, 12]} />
            <meshStandardMaterial color={CONTROL} />
          </mesh>
          <mesh position={[x + 0.15, 1.4, z]} rotation={[0, 0, -0.9]}>
            <coneGeometry args={[0.35, 0.45, 24, 1, true]} />
            <meshStandardMaterial color={LINE} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[x + 0.28, 1.32, z]}>
            <sphereGeometry args={[0.14, 20, 20]} />
            <meshStandardMaterial color={on ? PAGE : CONTROL} emissive={on ? "#fff4d6" : "#000000"} emissiveIntensity={on ? 1.2 : 0} />
          </mesh>
          {on ? <pointLight position={[x + 0.4, 1.3, z]} intensity={4} distance={5} color="#fff4d6" /> : null}
          <Label text={item.label} sub={on ? "On" : "Off"} at={[x, 0.45, z + 0.45]} width={1.2} />
        </group>
      );
  }
}

/** Cable end points: on top of each item, nudged towards the other end, spread when an item has several. */
function cableEnds(b: BenchSetup) {
  const byId = Object.fromEntries(b.items.map((i) => [i.id, i]));
  const count: Record<string, number> = {};
  const seen: Record<string, number> = {};
  for (const l of b.links) for (const id of [l.from, l.to]) count[id] = (count[id] ?? 0) + 1;
  const end = (id: string, other: string): V3 => {
    const a = byId[id];
    const o = byId[other];
    const s = SIZE[a.kind];
    const dx = o.at[0] - a.at[0];
    const dz = o.at[1] - a.at[1];
    const len = Math.hypot(dx, dz) || 1;
    const k = seen[id] ?? 0;
    seen[id] = k + 1;
    const spread = (k - ((count[id] ?? 1) - 1) / 2) * 0.22;
    const ux = dx / len;
    const uz = dz / len;
    const reach = Math.min(s[0], s[2]) * 0.38;
    return [a.at[0] + ux * reach - uz * spread, TOP[a.kind], a.at[1] + uz * reach + ux * spread];
  };
  return Object.fromEntries(b.links.map((l) => [l.id, [end(l.from, l.to), end(l.to, l.from)] as [V3, V3]]));
}

function Terminal({ at }: { at: V3 }) {
  return (
    <mesh position={at}>
      <cylinderGeometry args={[0.07, 0.07, 0.12, 16]} />
      <meshStandardMaterial color={INK} metalness={0.5} roughness={0.4} />
    </mesh>
  );
}

function Cable({ ends, state, onClick }: { ends: [V3, V3]; state: CableState; onClick: () => void }) {
  const geo = useMemo(() => {
    const [a, b] = ends;
    const dist = Math.hypot(a[0] - b[0], a[2] - b[2]);
    const mid: V3 = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.4 + dist * 0.12, (a[2] + b[2]) / 2];
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b)]);
    return new THREE.TubeGeometry(curve, 40, state === "connected" ? 0.05 : 0.035, 10, false);
  }, [ends, state]);
  useEffect(() => () => geo.dispose(), [geo]);
  const [hover, setHover] = useState(false);
  if (state === "waiting") return null;
  const next = state === "next";
  const over = (e: ThreeEvent<PointerEvent>, v: boolean) => {
    e.stopPropagation();
    setHover(v);
    document.body.style.cursor = v ? "pointer" : "";
  };
  return (
    <mesh
      geometry={geo}
      onClick={
        next
          ? (e) => {
              e.stopPropagation();
              document.body.style.cursor = "";
              onClick();
            }
          : undefined
      }
      onPointerOver={next ? (e) => over(e, true) : undefined}
      onPointerOut={next ? (e) => over(e, false) : undefined}
    >
      {/* The next cable is drawn faint until it is connected; connected cables are solid accent. */}
      <meshStandardMaterial color={next ? (hover ? ACCENT : CONTROL) : ACCENT} transparent={next} opacity={next ? (hover ? 0.9 : 0.55) : 1} roughness={0.5} />
    </mesh>
  );
}

const TARGET = new THREE.Vector3(0.1, 0.3, 0.3);
const VIEW_FROM = new THREE.Vector3(0.1, 4.6, 6.6); // direction from the target to the camera
const WIDE = 1.9; // aspect ratio the base distance was framed for

function Controls() {
  const { camera, gl, invalidate, size } = useThree();
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    // Pull the camera back on narrow screens (phones) so the whole bench stays in view.
    const aspect = size.width / Math.max(1, size.height);
    const dist = VIEW_FROM.length() * Math.max(1, WIDE / aspect);
    c.object.position.copy(TARGET).add(VIEW_FROM.clone().setLength(dist));
    c.target.copy(TARGET);
    c.enablePan = false;
    c.minDistance = dist * 0.7;
    c.maxDistance = dist * 1.5;
    c.minPolarAngle = 0.35;
    c.maxPolarAngle = 1.25;
    c.minAzimuthAngle = -0.9;
    c.maxAzimuthAngle = 0.9;
    c.update();
    // Sideways drags turn the bench; vertical swipes still scroll the page on phones.
    if (c.domElement) c.domElement.style.touchAction = "pan-y";
    const redraw = () => invalidate();
    c.addEventListener("change", redraw);
    invalidate();
    return () => {
      c.removeEventListener("change", redraw);
      c.dispose();
    };
  }, [camera, gl, invalidate, size.width, size.height]);
  return null;
}

export default function Bench3D({ setup, state, onConnect }: { setup: BenchSetup; state: BenchState; onConnect: (link: string) => void }) {
  const cables = cableStates(setup, state);
  const ends = useMemo(() => cableEnds(setup), [setup]);
  const trace = useMemo(() => scopeTrace(setup, state, 600), [setup, state]);
  const meters = meterTexts(setup, state);
  return (
    <Canvas frameloop="demand" shadows dpr={[1, 2]} camera={{ position: [0.2, 4.9, 6.9], fov: 40 }} gl={{ antialias: true, powerPreference: "low-power" }} aria-hidden="true" style={{ background: SIDE }}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 8, 5]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.35]} receiveShadow>
        <planeGeometry args={[10, 5.6]} />
        <meshStandardMaterial color={PAGE} roughness={0.95} />
      </mesh>
      {setup.items.map((i) => (
        <Item key={i.id} item={i} on={state.powered && setup.supplies.includes(i.id)} meter={meters[i.id] ?? null} trace={trace} scope={setup.scope} />
      ))}
      {setup.links.map((l) => (
        <group key={l.id}>
          <Terminal at={ends[l.id][0]} />
          <Terminal at={ends[l.id][1]} />
          <Cable ends={ends[l.id]} state={cables[l.id]} onClick={() => onConnect(l.id)} />
        </group>
      ))}
      <Controls />
    </Canvas>
  );
}
