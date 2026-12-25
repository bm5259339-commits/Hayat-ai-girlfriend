import * as THREE from "three";
import {
  type CompanionFinishId,
  createContactShadowTexture,
  createPedestalDialTexture,
  drawDeviceScreenCanvas,
  type DeviceScreenState,
  FINISH_PRESETS,
  type FinishPreset,
} from "./studioMaterials";

// Pre-allocated math helpers for zero-GC animation ticks
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

export interface Hayat3DRuntimeState {
  phase: "idle" | "listening" | "thinking" | "speaking";
  accentHex: string;
  breathingSeconds: number;
  explodeAmount: number; // 0..1
  pointerNdcX: number; // -1..1
  pointerNdcY: number; // -1..1
  isBlinking: boolean;
  lipSyncOpen: number; // 0..1
}

export interface HayatCompanionRig {
  root: THREE.Group;
  pedestalGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  haloGroup: THREE.Group;
  phoneGroup: THREE.Group | null;
  applyFinish: (finishId: CompanionFinishId) => void;
  setAccentColor: (hex: string) => void;
  updatePhoneScreen: (screenState: DeviceScreenState) => void;
  updateAnimation: (elapsed: number, delta: number, state: Hayat3DRuntimeState) => void;
  dispose: () => void;
}

interface ExplodeTarget {
  group: THREE.Group;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function createDiamondCrestShape(width: number, height: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0, height / 2);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, -height / 2);
  shape.lineTo(-width / 2, 0);
  shape.closePath();
  return shape;
}

export function buildHayatCompanionRig(options: {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  initialFinish?: CompanionFinishId;
  initialAccentHex?: string;
  includePhoneDock?: boolean;
}): HayatCompanionRig {
  const {
    isSoftwareGl,
    maxAnisotropy,
    initialFinish = "pearl-ceramic",
    initialAccentHex = "#22D3EE",
    includePhoneDock = true,
  } = options;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const finish: FinishPreset =
    FINISH_PRESETS.find((f) => f.id === initialFinish) ?? FINISH_PRESETS[0];

  const accentColor = new THREE.Color(initialAccentHex);

  // Calibrated PBR Materials (roughness delta >= 0.25 between adjacent finishes)
  const shellMat = track(
    new THREE.MeshPhysicalMaterial({
      color: finish.shellColor,
      roughness: finish.shellRoughness,
      metalness: finish.shellMetalness,
      clearcoat: finish.shellClearcoat,
      clearcoatRoughness: 0.14,
    })
  );

  const trimMetalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: finish.trimColor,
      roughness: finish.trimRoughness,
      metalness: finish.trimMetalness,
      anisotropy: 0.8,
      anisotropyRotation: Math.PI / 4,
    })
  );

  const plinthMat = track(
    new THREE.MeshStandardMaterial({
      color: finish.plinthColor,
      roughness: 0.62,
      metalness: 0.22,
    })
  );

  const hairMat = track(
    new THREE.MeshPhysicalMaterial({
      color: finish.hairColor,
      roughness: finish.hairRoughness,
      metalness: 0.18,
      clearcoat: 0.3,
      clearcoatRoughness: 0.35,
    })
  );

  const skinPorcelainMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7d8c6,
      roughness: 0.38,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.45,
      sheen: 0.35,
      sheenColor: new THREE.Color(0xfbcfe8),
    })
  );

  const visorGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1322,
      roughness: 0.08,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.92,
      ior: 1.52,
      thickness: 0.28,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );

  const accentEmissiveMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.2,
    })
  );

  const eyeIrisMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      emissive: accentColor,
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  const eyeCatchlightMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    })
  );

  const mouthEmissiveMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbe185d,
      emissive: accentColor,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
    })
  );

  const root = new THREE.Group();
  root.name = "Hayat3DRoot";

  // ---------------------------------------------------------------------------
  // LAYER 0: Grounded Pedestal Base (Bottom-Center Pivot at Y = 0)
  // ---------------------------------------------------------------------------
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(0, 0, 0);
  root.add(pedestalGroup);

  const shadowTex = track(createContactShadowTexture());
  const shadowGeo = track(new THREE.PlaneGeometry(3.8, 3.8));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.004;
  pedestalGroup.add(shadowPlane);

  const plinthProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.18, 0),
    new THREE.Vector2(1.16, 0.06),
    new THREE.Vector2(1.04, 0.12),
    new THREE.Vector2(0.86, 0.15),
    new THREE.Vector2(0.82, 0.18),
    new THREE.Vector2(0, 0.18),
  ];
  const plinthGeo = track(new THREE.LatheGeometry(plinthProfile, 48));
  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
  plinthMesh.castShadow = !isSoftwareGl;
  plinthMesh.receiveShadow = true;
  pedestalGroup.add(plinthMesh);

  const statorProfile = [
    new THREE.Vector2(0.76, 0.18),
    new THREE.Vector2(0.84, 0.18),
    new THREE.Vector2(0.86, 0.23),
    new THREE.Vector2(0.74, 0.25),
    new THREE.Vector2(0.74, 0.18),
  ];
  const statorGeo = track(new THREE.LatheGeometry(statorProfile, 48));
  statorGeo.computeTangents();
  const statorMesh = new THREE.Mesh(statorGeo, trimMetalMat);
  statorMesh.castShadow = !isSoftwareGl;
  statorMesh.receiveShadow = true;
  pedestalGroup.add(statorMesh);

  const dialTex = track(createPedestalDialTexture(maxAnisotropy));
  const dialGeo = track(new THREE.RingGeometry(0.46, 1.02, 64));
  const dialMat = track(
    new THREE.MeshBasicMaterial({
      map: dialTex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const dialMesh = new THREE.Mesh(dialGeo, dialMat);
  dialMesh.rotation.x = -Math.PI / 2;
  dialMesh.position.y = 0.186;
  pedestalGroup.add(dialMesh);

  const baseAccentRingGeo = track(new THREE.TorusGeometry(0.85, 0.016, 12, 64));
  const baseAccentRing = new THREE.Mesh(baseAccentRingGeo, accentEmissiveMat);
  baseAccentRing.rotation.x = Math.PI / 2;
  baseAccentRing.position.y = 0.16;
  pedestalGroup.add(baseAccentRing);

  // ---------------------------------------------------------------------------
  // LAYER 1: Sculpted Bust Mantle, Collar & Chest Crest
  // ---------------------------------------------------------------------------
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.22, 0);
  root.add(torsoGroup);

  const bustProfile = [
    new THREE.Vector2(0.56, 0),
    new THREE.Vector2(0.64, 0.08),
    new THREE.Vector2(0.68, 0.24),
    new THREE.Vector2(0.54, 0.44),
    new THREE.Vector2(0.28, 0.56),
    new THREE.Vector2(0.18, 0.64),
    new THREE.Vector2(0, 0.64),
  ];
  const bustGeo = track(new THREE.LatheGeometry(bustProfile, 40));
  const bustMesh = new THREE.Mesh(bustGeo, shellMat);
  bustMesh.scale.set(1.18, 1.0, 0.78);
  bustMesh.castShadow = !isSoftwareGl;
  bustMesh.receiveShadow = true;
  torsoGroup.add(bustMesh);

  // Sculpted glowing V-collar trim
  const collarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.54, 0.2),
    new THREE.Vector3(-0.18, 0.43, 0.36),
    new THREE.Vector3(0, 0.34, 0.44),
    new THREE.Vector3(0.18, 0.43, 0.36),
    new THREE.Vector3(0.34, 0.54, 0.2),
  ]);
  const collarGeo = track(new THREE.TubeGeometry(collarCurve, 36, 0.02, 10, false));
  const collarMesh = new THREE.Mesh(collarGeo, accentEmissiveMat);
  torsoGroup.add(collarMesh);

  // Extruded chest core crest
  const crestShape = createDiamondCrestShape(0.16, 0.22);
  const crestGeo = track(
    new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    })
  );
  crestGeo.center();
  const crestMesh = new THREE.Mesh(crestGeo, accentEmissiveMat);
  crestMesh.position.set(0, 0.25, 0.49);
  crestMesh.rotation.x = -0.18;
  torsoGroup.add(crestMesh);

  // Articulated neck gimbal column
  const neckGeo = track(new THREE.CylinderGeometry(0.135, 0.16, 0.26, 28));
  const neckMesh = new THREE.Mesh(neckGeo, skinPorcelainMat);
  neckMesh.position.y = 0.72;
  neckMesh.castShadow = !isSoftwareGl;
  torsoGroup.add(neckMesh);

  const neckGimbalGeo = track(new THREE.TorusGeometry(0.175, 0.022, 12, 36));
  const neckGimbal = new THREE.Mesh(neckGimbalGeo, trimMetalMat);
  neckGimbal.rotation.x = Math.PI / 2;
  neckGimbal.position.y = 0.65;
  torsoGroup.add(neckGimbal);

  // ---------------------------------------------------------------------------
  // LAYER 2: Articulated Head, Expressive Eyes, Lip-Sync Mouth & Hair Crown
  // ---------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.18, 0.02);
  root.add(headGroup);

  // Face & cranium sculpted core
  const headGeo = track(new THREE.SphereGeometry(0.38, 36, 32));
  const headMesh = new THREE.Mesh(headGeo, skinPorcelainMat);
  headMesh.scale.set(0.92, 1.06, 0.94);
  headMesh.castShadow = !isSoftwareGl;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Subtle metallic ear-cuff / acoustic transducers
  const earGeo = track(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 24));
  const leftEar = new THREE.Mesh(earGeo, trimMetalMat);
  leftEar.rotation.z = Math.PI / 2;
  leftEar.position.set(-0.365, 0.01, -0.02);
  headGroup.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, trimMetalMat);
  rightEar.rotation.z = Math.PI / 2;
  rightEar.position.set(0.365, 0.01, -0.02);
  headGroup.add(rightEar);

  const earRingGeo = track(new THREE.TorusGeometry(0.062, 0.01, 8, 24));
  const leftEarRing = new THREE.Mesh(earRingGeo, accentEmissiveMat);
  leftEarRing.rotation.y = Math.PI / 2;
  leftEarRing.position.set(-0.4, 0.01, -0.02);
  headGroup.add(leftEarRing);

  const rightEarRing = new THREE.Mesh(earRingGeo, accentEmissiveMat);
  rightEarRing.rotation.y = Math.PI / 2;
  rightEarRing.position.set(0.4, 0.01, -0.02);
  headGroup.add(rightEarRing);

  // Translucent curved temple visor band (for futuristic companion signature)
  const visorBandGeo = track(
    new THREE.CylinderGeometry(0.378, 0.378, 0.14, 32, 1, true, -Math.PI * 0.28, Math.PI * 0.56)
  );
  const visorBand = new THREE.Mesh(visorBandGeo, visorGlassMat);
  visorBand.position.set(0, 0.03, 0.01);
  visorBand.renderOrder = 2;
  headGroup.add(visorBand);

  // Twin expressive eyes (blinkable group)
  const eyeLeftGroup = new THREE.Group();
  eyeLeftGroup.position.set(-0.125, 0.035, 0.325);
  headGroup.add(eyeLeftGroup);

  const eyeRightGroup = new THREE.Group();
  eyeRightGroup.position.set(0.125, 0.035, 0.325);
  headGroup.add(eyeRightGroup);

  const eyeWhiteGeo = track(new THREE.SphereGeometry(0.056, 20, 16));
  const eyeWhiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.02 })
  );
  const irisGeo = track(new THREE.SphereGeometry(0.038, 18, 16));
  const catchlightGeo = track(new THREE.SphereGeometry(0.013, 10, 10));

  for (const [sideSign, eyeGrp] of [
    [-1, eyeLeftGroup],
    [1, eyeRightGroup],
  ] as const) {
    const sclera = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    sclera.scale.set(1.0, 1.12, 0.55);
    eyeGrp.add(sclera);

    const iris = new THREE.Mesh(irisGeo, eyeIrisMat);
    iris.position.set(sideSign * -0.004, 0, 0.02);
    iris.scale.set(0.95, 1.08, 0.52);
    eyeGrp.add(iris);

    const catchlight = new THREE.Mesh(catchlightGeo, eyeCatchlightMat);
    catchlight.position.set(0.014, 0.018, 0.038);
    eyeGrp.add(catchlight);
  }

  // Articulated 3D Lip-Sync Vocal Mouth
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.145, 0.328);
  headGroup.add(mouthGroup);

  const mouthGeo = track(new THREE.CapsuleGeometry(0.018, 0.078, 8, 16));
  const mouthMesh = new THREE.Mesh(mouthGeo, mouthEmissiveMat);
  mouthMesh.rotation.z = Math.PI / 2;
  mouthMesh.scale.set(0.55, 1, 0.6);
  mouthGroup.add(mouthMesh);

  // Sculpted Back Hair Shell + Flowing Side Locks + Glowing Hairpin
  const hairCrownGeo = track(
    new THREE.SphereGeometry(0.415, 36, 28, 0, Math.PI * 2, 0, Math.PI * 0.64)
  );
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.scale.set(0.96, 1.06, 1.02);
  hairCrown.rotation.x = -0.34;
  hairCrown.position.set(0, 0.04, -0.04);
  hairCrown.castShadow = !isSoftwareGl;
  headGroup.add(hairCrown);

  const leftBangCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.37, 0.16),
    new THREE.Vector3(-0.27, 0.21, 0.25),
    new THREE.Vector3(-0.34, -0.12, 0.16),
    new THREE.Vector3(-0.31, -0.4, 0.04),
  ]);
  const leftBangGeo = track(new THREE.TubeGeometry(leftBangCurve, 28, 0.068, 12, false));
  const leftBang = new THREE.Mesh(leftBangGeo, hairMat);
  leftBang.castShadow = !isSoftwareGl;
  headGroup.add(leftBang);

  const rightBangCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.37, 0.16),
    new THREE.Vector3(0.27, 0.21, 0.25),
    new THREE.Vector3(0.34, -0.12, 0.16),
    new THREE.Vector3(0.31, -0.4, 0.04),
  ]);
  const rightBangGeo = track(new THREE.TubeGeometry(rightBangCurve, 28, 0.068, 12, false));
  const rightBang = new THREE.Mesh(rightBangGeo, hairMat);
  rightBang.castShadow = !isSoftwareGl;
  headGroup.add(rightBang);

  // Glowing Hairpin Accent
  const pinShape = createRoundedRectShape(0.14, 0.028, 0.012);
  const pinGeo = track(
    new THREE.ExtrudeGeometry(pinShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    })
  );
  const hairpin = new THREE.Mesh(pinGeo, accentEmissiveMat);
  hairpin.position.set(0.22, 0.23, 0.28);
  hairpin.rotation.set(-0.22, 0.42, -0.4);
  headGroup.add(hairpin);

  // ---------------------------------------------------------------------------
  // LAYER 3: Orbital Gyroscope Halo & Instanced Neural Memory Constellation
  // ---------------------------------------------------------------------------
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 1.2, -0.08);
  root.add(haloGroup);

  const outerGyroGeo = track(new THREE.TorusGeometry(0.74, 0.018, 14, 72));
  const outerGyro = new THREE.Mesh(outerGyroGeo, trimMetalMat);
  outerGyro.rotation.x = Math.PI * 0.14;
  haloGroup.add(outerGyro);

  const innerGyroGeo = track(new THREE.TorusGeometry(0.62, 0.012, 12, 64));
  const innerGyro = new THREE.Mesh(innerGyroGeo, accentEmissiveMat);
  innerGyro.rotation.y = Math.PI * 0.22;
  haloGroup.add(innerGyro);

  // Instanced neural memory shards (32 instances with tint & scale variation)
  const shardCount = 32;
  const shardGeo = track(new THREE.OctahedronGeometry(0.032, 0));
  const shardMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: accentColor,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.65,
    })
  );
  const shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  shardInstanced.frustumCulled = false;

  const shardSeeds: Array<{
    radius: number;
    angle: number;
    speed: number;
    yOffset: number;
    scale: number;
  }> = [];

  for (let i = 0; i < shardCount; i++) {
    const angle = (i / shardCount) * Math.PI * 2;
    const radius = 0.86 + ((i % 5) - 2) * 0.08;
    const speed = (i % 2 === 0 ? 1 : -1) * (0.25 + (i % 4) * 0.08);
    const yOffset = Math.sin(i * 1.3) * 0.34;
    const scale = 0.78 + ((i * 7) % 10) * 0.04; // ±15-20% variation
    shardSeeds.push({ radius, angle, speed, yOffset, scale });

    _vec3.set(Math.cos(angle) * radius, yOffset, Math.sin(angle) * radius);
    _euler.set(i * 0.4, angle, i * 0.2);
    _quat.setFromEuler(_euler);
    _scaleVec.setScalar(scale);
    _mat4.compose(_vec3, _quat, _scaleVec);
    shardInstanced.setMatrixAt(i, _mat4);

    // Subtle cool/warm tint variation per node
    _color.copy(accentColor).offsetHSL(((i % 7) - 3) * 0.02, 0, ((i % 3) - 1) * 0.08);
    shardInstanced.setColorAt(i, _color);
  }
  shardInstanced.instanceMatrix.needsUpdate = true;
  if (shardInstanced.instanceColor) {
    shardInstanced.instanceColor.needsUpdate = true;
  }
  shardInstanced.computeBoundingSphere();
  haloGroup.add(shardInstanced);

  // ---------------------------------------------------------------------------
  // LAYER 4: Spatial Android Companion Phone Dock (Optional for Studio Mode)
  // ---------------------------------------------------------------------------
  let phoneGroup: THREE.Group | null = null;
  let screenCanvas: HTMLCanvasElement | null = null;
  let screenTexture: THREE.CanvasTexture | null = null;
  let lastScreenSig = "";

  if (includePhoneDock) {
    phoneGroup = new THREE.Group();
    phoneGroup.position.set(0.96, 0.44, 0.56);
    phoneGroup.rotation.set(-0.22, -0.45, 0);
    root.add(phoneGroup);

    const phoneShape = createRoundedRectShape(0.38, 0.76, 0.055);
    const phoneBodyGeo = track(
      new THREE.ExtrudeGeometry(phoneShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
      })
    );
    phoneBodyGeo.center();
    const phoneBody = new THREE.Mesh(phoneBodyGeo, trimMetalMat);
    phoneBody.castShadow = !isSoftwareGl;
    phoneGroup.add(phoneBody);

    screenCanvas = document.createElement("canvas");
    screenCanvas.width = 256;
    screenCanvas.height = 512;
    drawDeviceScreenCanvas(screenCanvas, {
      assistantName: "HAYAT",
      moodLabel: "Warm",
      accentHex: initialAccentHex,
      wifi: true,
      bluetooth: true,
      battery: 88,
      activeApp: null,
      phase: "idle",
    });

    screenTexture = track(new THREE.CanvasTexture(screenCanvas));
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.anisotropy = Math.max(1, maxAnisotropy);

    const screenGeo = track(new THREE.PlaneGeometry(0.33, 0.7));
    const screenMat = track(
      new THREE.MeshBasicMaterial({
        map: screenTexture,
      })
    );
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = 0.027;
    phoneGroup.add(screenMesh);
  }

  // Exploded View Layer Definitions
  const explodeTargets: ExplodeTarget[] = [
    { group: pedestalGroup, basePos: pedestalGroup.position.clone(), offset: new THREE.Vector3(0, -0.14, 0) },
    { group: torsoGroup, basePos: torsoGroup.position.clone(), offset: new THREE.Vector3(0, 0.14, 0) },
    { group: headGroup, basePos: headGroup.position.clone(), offset: new THREE.Vector3(0, 0.44, 0) },
    { group: haloGroup, basePos: haloGroup.position.clone(), offset: new THREE.Vector3(0, 0.56, -0.32) },
  ];
  if (phoneGroup) {
    explodeTargets.push({
      group: phoneGroup,
      basePos: phoneGroup.position.clone(),
      offset: new THREE.Vector3(0.45, 0.16, 0.25),
    });
  }

  let currentExplode = 0;

  const applyFinish = (finishId: CompanionFinishId) => {
    const preset = FINISH_PRESETS.find((f) => f.id === finishId);
    if (!preset) return;
    shellMat.color.setHex(preset.shellColor);
    shellMat.roughness = preset.shellRoughness;
    shellMat.metalness = preset.shellMetalness;
    shellMat.clearcoat = preset.shellClearcoat;
    trimMetalMat.color.setHex(preset.trimColor);
    trimMetalMat.roughness = preset.trimRoughness;
    trimMetalMat.metalness = preset.trimMetalness;
    hairMat.color.setHex(preset.hairColor);
    hairMat.roughness = preset.hairRoughness;
    plinthMat.color.setHex(preset.plinthColor);
  };

  const setAccentColor = (hex: string) => {
    accentColor.set(hex);
    accentEmissiveMat.color.copy(accentColor);
    accentEmissiveMat.emissive.copy(accentColor);
    eyeIrisMat.emissive.copy(accentColor);
    mouthEmissiveMat.emissive.copy(accentColor);
    shardMat.emissive.copy(accentColor);

    for (let i = 0; i < shardCount; i++) {
      _color.copy(accentColor).offsetHSL(((i % 7) - 3) * 0.02, 0, ((i % 3) - 1) * 0.08);
      shardInstanced.setColorAt(i, _color);
    }
    if (shardInstanced.instanceColor) {
      shardInstanced.instanceColor.needsUpdate = true;
    }
  };

  const updatePhoneScreen = (screenState: DeviceScreenState) => {
    if (!screenCanvas || !screenTexture) return;
    const sig = JSON.stringify(screenState);
    if (sig === lastScreenSig) return;
    lastScreenSig = sig;
    drawDeviceScreenCanvas(screenCanvas, screenState);
    screenTexture.needsUpdate = true;
  };

  const updateAnimation = (elapsed: number, delta: number, state: Hayat3DRuntimeState) => {
    const dt = Math.min(delta, 0.05);
    const breathSpeed = (Math.PI * 2) / Math.max(1.8, state.breathingSeconds || 4.0);
    const breathWave = Math.sin(elapsed * breathSpeed);

    // Smoothly damp exploded view separation
    currentExplode = THREE.MathUtils.damp(currentExplode, state.explodeAmount, 7.5, dt);
    for (const target of explodeTargets) {
      _vec3.copy(target.basePos).addScaledVector(target.offset, currentExplode);
      target.group.position.copy(_vec3);
    }

    // Subtle living torso breathing
    torsoGroup.position.y += breathWave * 0.012;

    // Head subtle gaze tracking + listening/speaking expressiveness
    const targetHeadYaw = THREE.MathUtils.clamp(state.pointerNdcX * 0.28, -0.35, 0.35);
    const targetHeadPitch =
      THREE.MathUtils.clamp(-state.pointerNdcY * 0.16, -0.2, 0.2) +
      (state.phase === "listening" ? -0.08 : 0) +
      (state.phase === "speaking" ? Math.sin(elapsed * 5.2) * 0.045 : 0);
    const targetHeadRoll =
      state.phase === "listening"
        ? 0.09
        : state.phase === "thinking"
        ? -0.07
        : Math.sin(elapsed * 0.8) * 0.03;

    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadYaw, 5, dt);
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadPitch, 5, dt);
    headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, targetHeadRoll, 5, dt);
    headGroup.position.y += breathWave * 0.016;

    // Eye blinking (smooth fast Y-scale snap)
    const targetEyeScaleY = state.isBlinking ? 0.08 : 1.0;
    eyeLeftGroup.scale.y = THREE.MathUtils.damp(eyeLeftGroup.scale.y, targetEyeScaleY, 26, dt);
    eyeRightGroup.scale.y = THREE.MathUtils.damp(eyeRightGroup.scale.y, targetEyeScaleY, 26, dt);

    // Real-time 3D lip-sync vocal aperture
    const openTarget =
      state.phase === "speaking"
        ? 0.55 + Math.max(state.lipSyncOpen, (Math.sin(elapsed * 18) + 1) * 0.45) * 1.45
        : state.phase === "listening"
        ? 0.68
        : 0.48;
    mouthMesh.scale.x = THREE.MathUtils.damp(mouthMesh.scale.x, openTarget, 18, dt);
    mouthEmissiveMat.emissiveIntensity =
      state.phase === "speaking" ? 1.45 + Math.sin(elapsed * 16) * 0.35 : 0.75;

    // Halo gyroscope counter-rotation
    const haloSpeed =
      state.phase === "speaking" ? 1.15 : state.phase === "thinking" ? 1.6 : 0.42;
    outerGyro.rotation.z += dt * haloSpeed * 0.55;
    outerGyro.rotation.y += dt * haloSpeed * 0.25;
    innerGyro.rotation.x -= dt * haloSpeed * 0.72;
    innerGyro.rotation.z -= dt * haloSpeed * 0.3;

    // Update orbital neural memory shards without GC allocations
    for (let i = 0; i < shardCount; i++) {
      const seed = shardSeeds[i];
      const theta = seed.angle + elapsed * seed.speed * (state.phase === "thinking" ? 2.1 : 1.0);
      const bobY = seed.yOffset + Math.sin(elapsed * 1.6 + i) * 0.05;
      _vec3.set(Math.cos(theta) * seed.radius, bobY, Math.sin(theta) * seed.radius);
      _euler.set(elapsed * 0.8 + i, theta, i * 0.3);
      _quat.setFromEuler(_euler);
      _scaleVec.setScalar(seed.scale * (state.phase === "speaking" ? 1.15 : 1.0));
      _mat4.compose(_vec3, _quat, _scaleVec);
      shardInstanced.setMatrixAt(i, _mat4);
    }
    shardInstanced.instanceMatrix.needsUpdate = true;

    // Phone float gently when docked
    if (phoneGroup) {
      phoneGroup.position.y += Math.sin(elapsed * 1.5) * 0.012;
    }
  };

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    root,
    pedestalGroup,
    torsoGroup,
    headGroup,
    haloGroup,
    phoneGroup,
    applyFinish,
    setAccentColor,
    updatePhoneScreen,
    updateAnimation,
    dispose,
  };
}
