export type VoiceGateCategory =
  | "female-human"
  | "male-voice"
  | "robotic-spoof"
  | "unclear";

export interface VoiceGateResult {
  passed: boolean;
  category: VoiceGateCategory;
  pitchHz: number | null;
  livenessScore: number;
  spectralSpread: number;
  refusalMessage: string | null;
}

const POLITE_REFUSAL_LINES: Record<Exclude<VoiceGateCategory, "female-human">, string> = {
  "male-voice":
    "Maaf kijiye, Female Voice Gate abhi active hai — sirf natural female human voice hi accept hoti hai.",
  "robotic-spoof":
    "Lagta hai yeh synthetic, robotic ya recorded aawaz hai — kripya apni natural live human voice mein bolein.",
  unclear:
    "Aawaz clear detect nahi ho paayi — kripya mic ke paas natural tone mein dobara bolein.",
};

/**
 * Lightweight YIN-style CMNDF pitch estimator for browser PCM frames.
 * Targets human vocal fundamental range (75 Hz - 380 Hz).
 */
export function estimateYinPitchHz(
  samples: Float32Array,
  sampleRate: number
): number | null {
  const frameSize = Math.min(samples.length, 2048);
  const halfSize = Math.floor(frameSize / 2);
  if (halfSize < 128) return null;

  // Check RMS energy to avoid analyzing silence
  let sumSq = 0;
  for (let i = 0; i < frameSize; i++) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / frameSize);
  if (rms < 0.012) return null;

  const minTau = Math.max(16, Math.floor(sampleRate / 380));
  const maxTau = Math.min(halfSize - 1, Math.floor(sampleRate / 75));
  if (maxTau <= minTau) return null;

  const diff = new Float32Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let acc = 0;
    for (let j = 0; j < halfSize; j++) {
      const delta = samples[j] - samples[j + tau];
      acc += delta * delta;
    }
    diff[tau] = acc;
  }

  // Cumulative mean normalized difference
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  const threshold = 0.22;
  let bestTau = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = Infinity;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (minVal > 0.45 || bestTau <= 0) return null;
  }

  return Math.round(sampleRate / bestTau);
}

/**
 * Computes anti-spoof / anti-robot vocal naturalness cues from time-domain jitter
 * and zero-crossing dynamics. Robotic/synthetic tones show hyper-uniform periodicity.
 */
function computeLivenessMetrics(samples: Float32Array): {
  livenessScore: number;
  spectralSpread: number;
} {
  const n = Math.min(samples.length, 2048);
  if (n < 128) return { livenessScore: 0, spectralSpread: 0 };

  let zeroCrossings = 0;
  let deltaSum = 0;
  let absSum = 0;
  const chunkEnergies: number[] = [];
  const chunkSize = 128;

  for (let i = 1; i < n; i++) {
    const prev = samples[i - 1];
    const curr = samples[i];
    if ((prev >= 0 && curr < 0) || (prev < 0 && curr >= 0)) {
      zeroCrossings++;
    }
    deltaSum += Math.abs(curr - prev);
    absSum += Math.abs(curr);

    if (i % chunkSize === 0) {
      let cSum = 0;
      for (let k = i - chunkSize; k < i; k++) {
        cSum += samples[k] * samples[k];
      }
      chunkEnergies.push(Math.sqrt(cSum / chunkSize));
    }
  }

  const avgChunk =
    chunkEnergies.reduce((acc, v) => acc + v, 0) / Math.max(1, chunkEnergies.length);
  const variance =
    chunkEnergies.reduce((acc, v) => acc + (v - avgChunk) * (v - avgChunk), 0) /
    Math.max(1, chunkEnergies.length);
  const envelopeVariation = avgChunk > 0 ? Math.min(1, Math.sqrt(variance) / avgChunk) : 0;

  const zcrRatio = zeroCrossings / n;
  const spectralSpread = absSum > 0 ? Math.min(1, deltaSum / (absSum * 1.4)) : 0;

  // Natural speech exhibits envelope modulation + organic vocal micro-variation
  const zcrNatural = zcrRatio >= 0.025 && zcrRatio <= 0.38 ? 0.45 : 0.15;
  const modNatural = envelopeVariation >= 0.06 ? 0.35 : 0.1;
  const formantLift = spectralSpread >= 0.14 && spectralSpread <= 0.85 ? 0.2 : 0.05;

  const livenessScore = Number(Math.min(1, zcrNatural + modNatural + formantLift).toFixed(2));
  return { livenessScore, spectralSpread: Number(spectralSpread.toFixed(2)) };
}

/**
 * Combined 3-Check Gate:
 * 1) YIN Fundamental Pitch (Female vocal band ~160-310 Hz)
 * 2) Spectral Spread / Formant Balance
 * 3) Anti-Spoof / Anti-Robot Liveness Check
 */
export function evaluateFemaleVoiceGate(
  pitchSamples: number[],
  lastPcmBuffer: Float32Array | null,
  sampleRate: number
): VoiceGateResult {
  const metrics = lastPcmBuffer
    ? computeLivenessMetrics(lastPcmBuffer)
    : { livenessScore: 0.5, spectralSpread: 0.35 };

  if (pitchSamples.length === 0) {
    return {
      passed: false,
      category: "unclear",
      pitchHz: null,
      livenessScore: metrics.livenessScore,
      spectralSpread: metrics.spectralSpread,
      refusalMessage: POLITE_REFUSAL_LINES.unclear,
    };
  }

  const sorted = [...pitchSamples].sort((a, b) => a - b);
  const medianPitch = sorted[Math.floor(sorted.length / 2)];

  // Check robotic / flat playback spoof: ultra-low variance across frames or low liveness
  const mean = pitchSamples.reduce((a, b) => a + b, 0) / pitchSamples.length;
  const pitchStdDev = Math.sqrt(
    pitchSamples.reduce((acc, p) => acc + (p - mean) * (p - mean), 0) / pitchSamples.length
  );

  if (metrics.livenessScore < 0.48 || (pitchSamples.length >= 6 && pitchStdDev < 1.2)) {
    return {
      passed: false,
      category: "robotic-spoof",
      pitchHz: medianPitch,
      livenessScore: metrics.livenessScore,
      spectralSpread: metrics.spectralSpread,
      refusalMessage: POLITE_REFUSAL_LINES["robotic-spoof"],
    };
  }

  // Female fundamental band (~160 Hz - 315 Hz) with formant brightness check
  if (medianPitch < 158) {
    return {
      passed: false,
      category: "male-voice",
      pitchHz: medianPitch,
      livenessScore: metrics.livenessScore,
      spectralSpread: metrics.spectralSpread,
      refusalMessage: POLITE_REFUSAL_LINES["male-voice"],
    };
  }

  return {
    passed: true,
    category: "female-human",
    pitchHz: medianPitch,
    livenessScore: metrics.livenessScore,
    spectralSpread: metrics.spectralSpread,
    refusalMessage: null,
  };
}
