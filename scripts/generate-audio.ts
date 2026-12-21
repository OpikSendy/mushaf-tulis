import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const SAMPLE_RATE = 22050;
const OUT_DIR = path.join(process.cwd(), "public", "audio");

function synthesizeToneWav(
  notes: Array<{ freqHz: number; startSec: number; durationSec: number; gain: number }>,
  totalDurationSec: number,
): Buffer {
  const numSamples = Math.floor(SAMPLE_RATE * totalDurationSec);
  const pcm = new Int16Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    let sample = 0;

    for (const note of notes) {
      if (t >= note.startSec && t <= note.startSec + note.durationSec) {
        const localT = t - note.startSec;
        const attack = Math.min(1, localT / 0.04);
        const release = Math.exp(-3.2 * (localT / note.durationSec));
        const envelope = attack * release;
        // Fundamental + gentle octave harmonic for warm bell-like resonance
        const wave =
          Math.sin(2 * Math.PI * note.freqHz * localT) * 0.78 +
          Math.sin(2 * Math.PI * note.freqHz * 2 * localT) * 0.22;
        sample += wave * envelope * note.gain;
      }
    }

    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    pcm[i] = Math.round(clamped * 32767);
  }

  const dataSize = pcm.length * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, Buffer.from(pcm.buffer)]);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  // Gentle 2-note Sanctuary chime for pre-prayer reminder
  const chime = synthesizeToneWav(
    [
      { freqHz: 523.25, startSec: 0.0, durationSec: 0.9, gain: 0.45 },
      { freqHz: 659.25, startSec: 0.35, durationSec: 1.4, gain: 0.45 },
    ],
    2.0,
  );

  // Calm Hijaz-inspired 4-note Adzan alert cadence
  const adzanRegular = synthesizeToneWav(
    [
      { freqHz: 440.0, startSec: 0.0, durationSec: 1.1, gain: 0.5 },
      { freqHz: 554.37, startSec: 0.75, durationSec: 1.1, gain: 0.5 },
      { freqHz: 587.33, startSec: 1.5, durationSec: 1.2, gain: 0.5 },
      { freqHz: 440.0, startSec: 2.35, durationSec: 1.8, gain: 0.48 },
    ],
    4.3,
  );

  // Soft dawn cadence for Subuh
  const adzanSubuh = synthesizeToneWav(
    [
      { freqHz: 392.0, startSec: 0.0, durationSec: 1.2, gain: 0.45 },
      { freqHz: 493.88, startSec: 0.85, durationSec: 1.2, gain: 0.45 },
      { freqHz: 587.33, startSec: 1.7, durationSec: 1.4, gain: 0.45 },
      { freqHz: 392.0, startSec: 2.7, durationSec: 1.9, gain: 0.42 },
    ],
    4.8,
  );

  await Promise.all([
    writeFile(path.join(OUT_DIR, "reminder-chime.wav"), chime),
    writeFile(path.join(OUT_DIR, "adzan-regular.wav"), adzanRegular),
    writeFile(path.join(OUT_DIR, "adzan-subuh.wav"), adzanSubuh),
  ]);

  console.log("Generated offline Sanctuary reminder & Adzan WAV assets in public/audio/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
