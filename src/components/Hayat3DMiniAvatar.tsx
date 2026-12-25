import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Sparkles } from "lucide-react";
import { buildHayatCompanionRig, type HayatCompanionRig } from "../lib/three/hayatCompanionModel";
import { detectSoftwareWebGL } from "../lib/three/studioMaterials";

interface Hayat3DMiniAvatarProps {
  phase: "idle" | "listening" | "thinking" | "speaking";
  accentHex: string;
  breathingSeconds: number;
}

export function Hayat3DMiniAvatar({
  phase,
  accentHex,
  breathingSeconds,
}: Hayat3DMiniAvatarProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HayatCompanionRig | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const runtimeRef = useRef({
    phase,
    accentHex,
    breathingSeconds,
    explodeAmount: 0,
    pointerNdcX: 0,
    pointerNdcY: 0,
    isBlinking: false,
    lipSyncOpen: 0,
  });

  useEffect(() => {
    runtimeRef.current.phase = phase;
    runtimeRef.current.accentHex = accentHex;
    runtimeRef.current.breathingSeconds = breathingSeconds;
    rigRef.current?.setAccentColor(accentHex);
  }, [phase, accentHex, breathingSeconds]);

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
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(112, 112);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0, 1.18, 2.05);
    camera.lookAt(0, 1.05, 0);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.1);
    keyLight.position.set(2.2, 3.2, 3.0);
    scene.add(keyLight);

    const hemiFill = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.75);
    scene.add(hemiFill);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rimLight.position.set(-2.5, 2.0, -2.5);
    scene.add(rimLight);

    const rig = buildHayatCompanionRig({
      isSoftwareGl,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      initialFinish: "pearl-ceramic",
      initialAccentHex: runtimeRef.current.accentHex,
      includePhoneDock: false,
    });
    rigRef.current = rig;
    scene.add(rig.root);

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
      rig.root.rotation.y = Math.sin(elapsed * 0.45) * 0.16;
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
      rig.dispose();
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rigRef.current = null;
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-28 h-28 rounded-full bg-[#0E1525] border border-cyan-400/35 flex flex-col items-center justify-center mx-auto">
        <Sparkles className="w-6 h-6 text-cyan-300" />
        <span className="text-[10px] text-slate-300 mt-1">3D Active</span>
      </div>
    );
  }

  return (
    <div className="relative flex items-center justify-center w-32 h-32 mx-auto select-none">
      <div className="w-28 h-28 rounded-full overflow-hidden border border-cyan-400/45 bg-[#090E1A] shadow-lg shadow-cyan-500/15">
        <div ref={mountRef} className="w-full h-full" />
      </div>
    </div>
  );
}
