import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Layers,
  Mic,
  Play,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { getActiveEmotionTheme } from "../lib/emotionTheme";
import { getHayatMoodAccent } from "../lib/hayatEmotionEngine";
import { buildHayatCompanionRig, type HayatCompanionRig } from "../lib/three/hayatCompanionModel";
import {
  type CompanionFinishId,
  detectSoftwareWebGL,
  FINISH_PRESETS,
} from "../lib/three/studioMaterials";
import type { AndroidDeviceState, EmotionCue, HayatInternalMood } from "../types/hayat";

export type CameraPresetId = "studio" | "portrait" | "orbital" | "hardware";

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: "studio", label: "3/4 Studio", position: [2.2, 1.55, 2.75], target: [0.1, 0.95, 0] },
  { id: "portrait", label: "Portrait", position: [0, 1.32, 2.2], target: [0, 1.15, 0] },
  { id: "orbital", label: "Orbital", position: [-2.4, 2.35, 2.5], target: [0, 0.95, 0] },
  { id: "hardware", label: "Phone Dock", position: [1.85, 0.95, 2.0], target: [0.65, 0.55, 0.35] },
];

interface Hayat3DStageProps {
  assistantName: string;
  phase: "idle" | "listening" | "thinking" | "speaking";
  emotion: EmotionCue;
  hayatMood: HayatInternalMood;
  pyaarBhariMode: boolean;
  isCreator: boolean;
  device: AndroidDeviceState;
  onTriggerDemoVoice?: () => void;
}

export function Hayat3DStage({
  assistantName,
  phase,
  emotion,
  hayatMood,
  pyaarBhariMode,
  isCreator,
  device,
  onTriggerDemoVoice,
}: Hayat3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HayatCompanionRig | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  const [finishId, setFinishId] = useState<CompanionFinishId>("pearl-ceramic");
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>("studio");
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [testSpeaking, setTestSpeaking] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [snapshotStatus, setSnapshotStatus] = useState<string | null>(null);

  const moodAccent = getHayatMoodAccent(hayatMood);
  const emotionTheme = getActiveEmotionTheme(emotion, pyaarBhariMode);
  const accentHex = isCreator
    ? pyaarBhariMode
      ? emotionTheme.hex
      : moodAccent.hex
    : "#94A3B8";

  const effectivePhase: "idle" | "listening" | "thinking" | "speaking" =
    testSpeaking ? "speaking" : phase;

  // Mutable live state refs so React updates never tear down or reset WebGL
  const runtimeRef = useRef({
    phase: effectivePhase,
    accentHex,
    breathingSeconds: moodAccent.breathingSeconds,
    explodeAmount,
    autoOrbit,
    pointerNdcX: 0,
    pointerNdcY: 0,
    isBlinking: false,
    lipSyncOpen: 0,
  });

  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(2.2, 1.55, 2.75),
    target: new THREE.Vector3(0.1, 0.95, 0),
  });

  useEffect(() => {
    runtimeRef.current.phase = effectivePhase;
    runtimeRef.current.accentHex = accentHex;
    runtimeRef.current.breathingSeconds = moodAccent.breathingSeconds;
    runtimeRef.current.explodeAmount = explodeAmount;
    runtimeRef.current.autoOrbit = autoOrbit;

    if (rigRef.current) {
      rigRef.current.setAccentColor(accentHex);
      rigRef.current.updatePhoneScreen({
        assistantName,
        moodLabel: pyaarBhariMode ? "Pyaar Bhari" : moodAccent.label,
        accentHex,
        wifi: device.wifi,
        bluetooth: device.bluetooth,
        battery: device.battery,
        activeApp: device.activeApp,
        phase: effectivePhase,
      });
    }
  }, [
    effectivePhase,
    accentHex,
    moodAccent.breathingSeconds,
    moodAccent.label,
    explodeAmount,
    autoOrbit,
    assistantName,
    pyaarBhariMode,
    device.wifi,
    device.bluetooth,
    device.battery,
    device.activeApp,
  ]);

  useEffect(() => {
    rigRef.current?.applyFinish(finishId);
  }, [finishId]);

  // Natural eye blinking & test lip-sync cadence timer
  useEffect(() => {
    const blinkInterval = window.setInterval(() => {
      runtimeRef.current.isBlinking = true;
      window.setTimeout(() => {
        runtimeRef.current.isBlinking = false;
      }, 145);
    }, 3400);

    return () => window.clearInterval(blinkInterval);
  }, []);

  useEffect(() => {
    if (!testSpeaking) return;
    const timer = window.setTimeout(() => setTestSpeaking(false), 3200);
    return () => window.clearTimeout(timer);
  }, [testSpeaking]);

  // Keyboard shortcut 'H' to collapse/expand bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key.toLowerCase() === "h") {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Initialize Three.js WebGL scene once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    rendererRef.current = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initWidth = Math.max(320, container.clientWidth);
    const initHeight = Math.max(320, container.clientHeight);
    renderer.setSize(initWidth, initHeight);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x070b12);
    scene.fog = new THREE.FogExp2(0x070b12, 0.055);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, initWidth / initHeight, 0.1, 60);
    camera.position.set(2.2, 1.55, 2.75);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.1, 0.95, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.35;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = !isSoftwareGl && runtimeRef.current.autoOrbit;
    controls.autoRotateSpeed = 0.65;
    controls.update();

    const cancelPresetTransition = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener("start", cancelPresetTransition);

    // Balanced 3-Point Studio Lighting (Warm Key + Cool Sky/Ground Fill + Crisp Rim)
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(3.2, 4.8, 3.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      const d = 2.4;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const hemiFill = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.72);
    scene.add(hemiFill);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    rimLight.position.set(-3.0, 2.6, -3.2);
    scene.add(rimLight);

    // Subtle grounded studio horizon stage floor
    const stageFloorGeo = new THREE.CircleGeometry(9, 64);
    const stageFloorMat = new THREE.MeshStandardMaterial({
      color: 0x080d16,
      roughness: 0.78,
      metalness: 0.18,
    });
    const stageFloor = new THREE.Mesh(stageFloorGeo, stageFloorMat);
    stageFloor.rotation.x = -Math.PI / 2;
    stageFloor.position.y = -0.005;
    stageFloor.receiveShadow = true;
    scene.add(stageFloor);

    // Build Composite 11-Part HAYAT 3D Rig
    const rig = buildHayatCompanionRig({
      isSoftwareGl,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      initialFinish: finishId,
      initialAccentHex: runtimeRef.current.accentHex,
      includePhoneDock: true,
    });
    rigRef.current = rig;
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer tracking for subtle head gaze
    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      runtimeRef.current.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      runtimeRef.current.pointerNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    renderer.domElement.addEventListener("pointermove", handlePointerMove);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(240, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = typeof gl.fenceSync === "function" ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      controls.autoRotate =
        !isSoftwareGl && runtimeRef.current.autoOrbit && !cameraTransitionRef.current.active;

      // Smooth exponential camera preset transition
      if (cameraTransitionRef.current.active) {
        const destPos = cameraTransitionRef.current.pos;
        const destTarget = cameraTransitionRef.current.target;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, destPos.x, 6.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, destPos.y, 6.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, destPos.z, 6.5, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, destTarget.x, 6.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, destTarget.y, 6.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, destTarget.z, 6.5, delta);

        if (
          camera.position.distanceToSquared(destPos) < 0.0004 &&
          controls.target.distanceToSquared(destTarget) < 0.0004
        ) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      rig.updateAnimation(elapsed, delta, runtimeRef.current);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener("start", cancelPresetTransition);
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);

      rig.dispose();
      stageFloorGeo.dispose();
      stageFloorMat.dispose();
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rigRef.current = null;
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  const handleSelectCameraPreset = (preset: CameraPreset) => {
    setActiveCamera(preset.id);
    cameraTransitionRef.current.pos.set(...preset.position);
    cameraTransitionRef.current.target.set(...preset.target);
    cameraTransitionRef.current.active = true;
  };

  const handleCaptureSnapshot = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL("image/png");
    const anchor = document.createElement("a");
    anchor.href = dataUrl;
    anchor.download = `hayat-3d-${finishId}.png`;
    anchor.click();
    setSnapshotStatus("PNG Saved");
    window.setTimeout(() => setSnapshotStatus(null), 2000);
  };

  return (
    <section
      aria-label="HAYAT Interactive 3D Build Studio"
      className="relative w-full h-[640px] lg:h-[700px] rounded-2xl overflow-hidden border border-white/[0.08] bg-[#070B12] select-none"
    >
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* WebGL Unavailable or Context Lost Fallback */}
      {(webglUnavailable || contextLost) && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090D14] text-center px-6">
          <Sparkles className="w-8 h-8 text-cyan-300 mb-3" />
          <p className="text-base font-semibold text-slate-100">
            {contextLost ? "Restoring 3D WebGL Context..." : "3D WebGL Renderer Unavailable"}
          </p>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            Drag-and-orbit 3D hardware mode requires WebGL2 support. Live voice &amp; Android automation remain active.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Spec Title (Clean Static Typography, Zero Pulsing Dots) */}
      <div className="absolute top-4 left-4 z-10 pointer-events-none">
        <h2 className="text-sm font-semibold text-slate-100 tracking-tight font-display">
          {assistantName} 3D Companion Build
        </h2>
        <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
          {pyaarBhariMode ? "Pyaar Bhari" : moodAccent.label} · {FINISH_PRESETS.find((f) => f.id === finishId)?.label} ·{" "}
          {effectivePhase === "speaking" ? "Lip-Sync Active" : "Drag to Orbit · Scroll to Zoom"}
        </p>
      </div>

      {/* Collapsible Unified Bottom Control Dock (Zero Side-Panel Clutter, No backdrop-blur over WebGL) */}
      <div
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(900px,calc(100%-24px))] transition-transform duration-300 ${
          dockCollapsed ? "translate-y-[calc(100%-34px)]" : "translate-y-0"
        }`}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="min-h-[30px] px-3 py-1 rounded-lg bg-[#0D1422] border border-white/[0.12] text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 shadow-lg"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? "Show Controls (H)" : "Hide Controls (H)"}</span>
          </button>
        </div>

        <div className="rounded-xl bg-[#0D1422]/95 border border-white/[0.12] px-4 py-3 shadow-2xl space-y-2.5">
          {/* Row 1: Camera Presets + Exploded View Slider */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400 mr-1">Camera</span>
              {CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectCameraPreset(preset)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeCamera === preset.id
                      ? "bg-cyan-400/20 border-cyan-400/45 text-cyan-100"
                      : "bg-[#131C2E] border-white/[0.08] text-slate-300 hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 min-w-[200px] flex-1 max-w-[280px]">
              <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <label htmlFor="hayat-3d-explode" className="text-[11px] text-slate-300 whitespace-nowrap">
                Exploded
              </label>
              <input
                id="hayat-3d-explode"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeAmount}
                onChange={(e) => setExplodeAmount(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-300 w-9 text-right">
                {Math.round(explodeAmount * 100)}%
              </span>
            </div>
          </div>

          {/* Row 2: Material Finishes + Animation & Export Actions */}
          <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400 mr-1">Finish</span>
              {FINISH_PRESETS.map((preset) => {
                const active = finishId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setFinishId(preset.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-cyan-400/18 border-cyan-400/45 text-slate-100"
                        : "bg-[#131C2E] border-white/[0.08] text-slate-300 hover:text-white"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                      style={{ backgroundColor: preset.swatchHex }}
                      aria-hidden="true"
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setAutoOrbit((o) => !o)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  autoOrbit
                    ? "bg-emerald-400/15 border-emerald-400/35 text-emerald-200"
                    : "bg-[#131C2E] border-white/[0.08] text-slate-300 hover:text-white"
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Auto-Orbit</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTestSpeaking(true);
                  onTriggerDemoVoice?.();
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  testSpeaking
                    ? "bg-pink-500/20 border-pink-400/45 text-pink-200"
                    : "bg-cyan-400/15 border-cyan-400/35 text-cyan-200 hover:bg-cyan-400/25"
                }`}
              >
                {onTriggerDemoVoice ? <Mic className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{testSpeaking ? "3D Speaking..." : "Test 3D Voice"}</span>
              </button>

              <button
                type="button"
                onClick={handleCaptureSnapshot}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#131C2E] border border-white/[0.08] text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{snapshotStatus ?? "Snapshot"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
