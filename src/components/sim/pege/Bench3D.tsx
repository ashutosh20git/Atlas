"use client";
// 3D view of the Expt 4 bench (guide 8.2). It only draws the state from src/lib/sim/pege/bench.ts:
// all rules live there, so this view and the 2D drawing cannot disagree. Loaded only when the
// student opens the bench and WebGL works.
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LINKS, type BenchState, type LinkId } from "@/lib/sim/pege/bench";
import { cableStates, croTrace } from "@/lib/sim/pege/bench-view";

// Design tokens (globals.css). No colour per item; the accent marks what is wired.
const INK = "#1c2227";
const MUTED = "#56616b";
const LINE = "#d6dade";
const CONTROL = "#8a949d";
const SIDE = "#f6f7f8";
const ACCENT = "#1b4b8f";
const PAGE = "#ffffff";

type V3 = [number, number, number];

// Where each item sits on the table, and the two terminals each cable joins.
const ITEMS = {
  supply: { pos: [-3.3, 0, -0.8] as V3, size: [1.7, 1.1, 1.2] as V3, label: "Isolated supply", sub: "24 V AC" },
  bridge: { pos: [-0.6, 0, -0.8] as V3, size: [2.2, 0.25, 1.5] as V3, label: "SCR bridge kit", sub: "Full converter" },
  load: { pos: [1.8, 0, -0.8] as V3, size: [1.8, 0.3, 0.9] as V3, label: "R load", sub: "Resistor" },
  cro: { pos: [3.2, 0, 0.9] as V3, size: [1.9, 1.6, 1.2] as V3, label: "CRO", sub: "Across the load" },
  gate: { pos: [-0.6, 0, 1.3] as V3, size: [1.6, 0.7, 1.0] as V3, label: "Gate trigger", sub: "Firing circuit" },
} as const;

const CABLES: Record<LinkId, [V3, V3]> = {
  "supply-bridge": [[-2.45, 0.75, -0.8], [-1.6, 0.35, -0.8]],
  "bridge-load": [[0.4, 0.35, -0.8], [0.95, 0.36, -0.8]],
  "cro-load": [[2.45, 1.66, 0.7], [2.65, 0.36, -0.8]],
  "gate-trigger": [[-0.6, 0.75, 0.8], [-0.6, 0.35, -0.05]],
};

function labelTexture(lines: string[], w = 512, h = 192) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = PAGE;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.strokeRect(3, 3, w - 6, h - 6);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = INK;
  g.font = "600 56px 'Source Sans 3', system-ui, sans-serif";
  g.fillText(lines[0], w / 2, h * 0.36);
  if (lines[1]) {
    g.fillStyle = MUTED;
    g.font = "400 44px 'Source Sans 3', system-ui, sans-serif";
    g.fillText(lines[1], w / 2, h * 0.72);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function Label({ text, sub, at, width = 1.5 }: { text: string; sub?: string; at: V3; width?: number }) {
  const tex = useMemo(() => labelTexture(sub ? [text, sub] : [text]), [text, sub]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={at}>
      <planeGeometry args={[width, width * (192 / 512)]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function Box({ pos, size, color = SIDE }: { pos: V3; size: V3; color?: string }) {
  return (
    <mesh position={[pos[0], pos[1] + size[1] / 2, pos[2]]} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
}

function Supply({ on }: { on: boolean }) {
  const { pos, size, label } = ITEMS.supply;
  return (
    <group>
      <Box pos={pos} size={size} color={LINE} />
      <Label text={label} sub={on ? "On" : "Off"} at={[pos[0], pos[1] + 0.55, pos[2] + size[2] / 2 + 0.01]} width={1.6} />
      {/* Pilot lamp: lit when on. The label also says On or Off, so colour is not the only cue. */}
      <mesh position={[pos[0] + 0.6, pos[1] + size[1] + 0.06, pos[2] + 0.3]}>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshStandardMaterial color={on ? ACCENT : CONTROL} emissive={on ? ACCENT : "#000000"} emissiveIntensity={on ? 0.9 : 0} />
      </mesh>
      <Terminal at={CABLES["supply-bridge"][0]} />
    </group>
  );
}

function Bridge() {
  const { pos, size, label, sub } = ITEMS.bridge;
  const scr: V3[] = [
    [-0.55, 0, -0.35],
    [0.55, 0, -0.35],
    [-0.55, 0, 0.35],
    [0.55, 0, 0.35],
  ];
  return (
    <group>
      <Box pos={pos} size={size} color={LINE} />
      {scr.map((p, i) => (
        <mesh key={i} position={[pos[0] + p[0], size[1] + 0.12, pos[2] + p[2]]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.24, 20]} />
          <meshStandardMaterial color={CONTROL} metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
      <Label text={label} sub={sub} at={[pos[0], 0.95, pos[2] - 0.55]} width={1.8} />
      <Terminal at={CABLES["supply-bridge"][1]} />
      <Terminal at={CABLES["bridge-load"][0]} />
      <Terminal at={CABLES["gate-trigger"][1]} />
    </group>
  );
}

function Load() {
  const { pos, size, label, sub } = ITEMS.load;
  return (
    <group>
      <Box pos={pos} size={size} color={LINE} />
      <mesh position={[pos[0], size[1] + 0.2, pos[2]]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 1.3, 24]} />
        <meshStandardMaterial color={CONTROL} roughness={0.6} />
      </mesh>
      <Label text={label} sub={sub} at={[pos[0] - 0.1, 0.95, pos[2] - 0.3]} width={1.5} />
      <Terminal at={CABLES["bridge-load"][1]} />
      <Terminal at={CABLES["cro-load"][1]} />
    </group>
  );
}

function traceTexture(trace: number[]) {
  const w = 512;
  const h = 320;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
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
  // 0 V at the bottom grid line, 40 V full scale (Vm is about 33.9 V).
  const y0 = h * 0.85;
  const scale = (h * 0.75) / 40;
  g.strokeStyle = PAGE;
  g.lineWidth = 4;
  g.beginPath();
  trace.forEach((v, i) => {
    const x = (i / (trace.length - 1)) * w;
    const y = y0 - v * scale;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Cro({ trace }: { trace: number[] }) {
  const { pos, size, label, sub } = ITEMS.cro;
  const tex = useMemo(() => traceTexture(trace), [trace]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group>
      <Box pos={pos} size={size} color={LINE} />
      {/* The screen faces the student (towards +z). */}
      <mesh position={[pos[0] - 0.15, pos[1] + 0.62, pos[2] + size[2] / 2 + 0.01]}>
        <planeGeometry args={[1.4, 0.88]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <Label text={label} sub={sub} at={[pos[0] - 0.15, pos[1] + 1.33, pos[2] + size[2] / 2 + 0.01]} width={1.1} />
      <Terminal at={CABLES["cro-load"][0]} />
    </group>
  );
}

function Gate() {
  const { pos, size, label, sub } = ITEMS.gate;
  return (
    <group>
      <Box pos={pos} size={size} color={LINE} />
      <mesh position={[pos[0] + 0.45, pos[1] + size[1] / 2, pos[2] + size[2] / 2 + 0.06]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.12, 20]} />
        <meshStandardMaterial color={INK} />
      </mesh>
      <Label text={label} sub={sub} at={[pos[0] - 0.15, pos[1] + size[1] / 2, pos[2] + size[2] / 2 + 0.01]} width={1.2} />
      <Terminal at={CABLES["gate-trigger"][0]} />
    </group>
  );
}

function Terminal({ at }: { at: V3 }) {
  return (
    <mesh position={at}>
      <cylinderGeometry args={[0.07, 0.07, 0.12, 16]} />
      <meshStandardMaterial color={INK} metalness={0.5} roughness={0.4} />
    </mesh>
  );
}

function cablePath([a, b]: [V3, V3]) {
  const mid: V3 = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.6, (a[2] + b[2]) / 2];
  return new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b)]);
}

function Cable({ id, state, onConnect }: { id: LinkId; state: "connected" | "next" | "waiting"; onConnect: (id: LinkId) => void }) {
  const geo = useMemo(() => new THREE.TubeGeometry(cablePath(CABLES[id]), 40, state === "connected" ? 0.05 : 0.035, 10, false), [id, state]);
  useEffect(() => () => geo.dispose(), [geo]);
  const [hover, setHover] = useState(false);
  if (state === "waiting") return null;
  const next = state === "next";
  const over = (e: ThreeEvent<PointerEvent>, on: boolean) => {
    e.stopPropagation();
    setHover(on);
    document.body.style.cursor = on ? "pointer" : "";
  };
  return (
    <mesh
      geometry={geo}
      onClick={
        next
          ? (e) => {
              e.stopPropagation();
              document.body.style.cursor = "";
              onConnect(id);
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

const TARGET = new THREE.Vector3(0.4, 0.3, 0.3);
const VIEW_FROM = new THREE.Vector3(0.1, 4.3, 6.3); // direction from the target to the camera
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

export default function Bench3D({ state, onConnect }: { state: BenchState; onConnect: (id: LinkId) => void }) {
  const cables = cableStates(state);
  const trace = useMemo(() => croTrace(state), [state]);
  return (
    <Canvas
      frameloop="demand"
      shadows
      dpr={[1, 2]}
      camera={{ position: [0.5, 4.6, 6.6], fov: 40 }}
      gl={{ antialias: true, powerPreference: "low-power" }}
      aria-hidden="true"
      style={{ background: SIDE }}
    >
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 8, 5]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.4]} receiveShadow>
        <planeGeometry args={[10, 5.6]} />
        <meshStandardMaterial color={PAGE} roughness={0.95} />
      </mesh>
      <Supply on={state.powered} />
      <Bridge />
      <Load />
      <Cro trace={trace} />
      <Gate />
      {LINKS.map((l) => (
        <Cable key={l.id} id={l.id} state={cables[l.id]} onConnect={onConnect} />
      ))}
      <Controls />
    </Canvas>
  );
}
