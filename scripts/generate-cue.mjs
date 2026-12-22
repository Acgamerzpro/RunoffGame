// Generates the faint proximity cue used by the Runner screens.
// A short, soft two-tone sine so it reads as a hint, not an alarm.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'assets', 'proximity-cue.wav');

const sampleRate = 22_050;
const duration = 1.1;
const samples = Math.floor(sampleRate * duration);
const data = new Int16Array(samples);

for (let i = 0; i < samples; i += 1) {
  const t = i / sampleRate;
  // Two soft pulses of 520 Hz, faded in and out.
  const gate = t < 0.32 ? 1 : t < 0.5 ? 0 : 1;
  const envelope = Math.sin(Math.min(1, t / 0.06) * Math.PI * 0.5) * Math.exp(-((t % 0.5) * 2.4));
  const wave = Math.sin(2 * Math.PI * 520 * t) * 0.55 + Math.sin(2 * Math.PI * 390 * t) * 0.25;
  data[i] = Math.max(-1, Math.min(1, wave * gate * envelope)) * 0.28 * 32767;
}

const buffer = Buffer.alloc(44 + data.length * 2);
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + data.length * 2, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(1, 22);
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(sampleRate * 2, 28);
buffer.writeUInt16LE(2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(data.length * 2, 40);
for (let i = 0; i < data.length; i += 1) {
  buffer.writeInt16LE(data[i], 44 + i * 2);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, buffer);
console.log(`Wrote ${out} (${buffer.length} bytes)`);
