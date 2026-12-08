"use client";

/**
 * Procedural Web Audio API Sanctuary ambient soundscape:
 * - Soft breeze (low-frequency filtered pink noise modulated by slow LFO)
 * - Gentle lake water trickle (high-band filtered noise with subtle ripples)
 * Zero external MP3 dependencies, seamless looping, automatic ducking during Murottal.
 */

interface AmbientGraph {
  ctx: AudioContext;
  masterGain: GainNode;
  noiseSource: AudioBufferSourceNode;
  lfoWind: OscillatorNode;
  lfoWater: OscillatorNode;
}

let graph: AmbientGraph | null = null;
let isDesiredPlaying = false;
let isDucked = false;

const NORMAL_VOLUME = 0.22;
const DUCKED_VOLUME = 0.045;

function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
      data[i] = pink;
    }

    // Crossfade start & end (1200 samples) for completely seamless loop
    const fadeSamples = Math.min(1200, Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const endIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[endIdx] * (1 - t);
    }
  }

  return buffer;
}

function buildGraph(): AmbientGraph | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  masterGain.connect(ctx.destination);

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = createPinkNoiseBuffer(ctx, 4);
  noiseSource.loop = true;

  // Layer 1: Gentle wind breeze
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 300;
  windFilter.Q.value = 0.65;

  const windGain = ctx.createGain();
  windGain.gain.value = 0.55;

  const lfoWind = ctx.createOscillator();
  lfoWind.type = "sine";
  lfoWind.frequency.value = 0.085; // ~11.7s breeze swell
  const lfoWindDepth = ctx.createGain();
  lfoWindDepth.gain.value = 110;
  lfoWind.connect(lfoWindDepth);
  lfoWindDepth.connect(windFilter.frequency);

  noiseSource.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(masterGain);

  // Layer 2: Calm lake water trickle & soft ripples
  const waterHighpass = ctx.createBiquadFilter();
  waterHighpass.type = "highpass";
  waterHighpass.frequency.value = 520;

  const waterBand = ctx.createBiquadFilter();
  waterBand.type = "bandpass";
  waterBand.frequency.value = 1280;
  waterBand.Q.value = 1.4;

  const waterGain = ctx.createGain();
  waterGain.gain.value = 0.24;

  const lfoWater = ctx.createOscillator();
  lfoWater.type = "sine";
  lfoWater.frequency.value = 0.36;
  const lfoWaterDepth = ctx.createGain();
  lfoWaterDepth.gain.value = 0.08;
  lfoWater.connect(lfoWaterDepth);
  lfoWaterDepth.connect(waterGain.gain);

  noiseSource.connect(waterHighpass);
  waterHighpass.connect(waterBand);
  waterBand.connect(waterGain);
  waterGain.connect(masterGain);

  noiseSource.start();
  lfoWind.start();
  lfoWater.start();

  return { ctx, masterGain, noiseSource, lfoWind, lfoWater };
}

export async function startSanctuaryAmbient(): Promise<boolean> {
  isDesiredPlaying = true;
  if (!graph) {
    graph = buildGraph();
  }
  if (!graph) return false;

  if (graph.ctx.state === "suspended") {
    try {
      await graph.ctx.resume();
    } catch {
      return false;
    }
  }

  if (graph.ctx.state !== "running" || !isDesiredPlaying) {
    return false;
  }

  const targetVol = isDucked ? DUCKED_VOLUME : NORMAL_VOLUME;
  const now = graph.ctx.currentTime;
  graph.masterGain.gain.cancelScheduledValues(now);
  graph.masterGain.gain.setTargetAtTime(targetVol, now, 0.45);
  return true;
}

export function stopSanctuaryAmbient(): void {
  isDesiredPlaying = false;
  if (!graph) return;
  const now = graph.ctx.currentTime;
  graph.masterGain.gain.cancelScheduledValues(now);
  graph.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
}

export function setSanctuaryAmbientDucked(ducked: boolean): void {
  isDucked = ducked;
  if (!graph || !isDesiredPlaying || graph.ctx.state !== "running") return;
  const now = graph.ctx.currentTime;
  graph.masterGain.gain.cancelScheduledValues(now);
  graph.masterGain.gain.setTargetAtTime(
    ducked ? DUCKED_VOLUME : NORMAL_VOLUME,
    now,
    0.35,
  );
}
