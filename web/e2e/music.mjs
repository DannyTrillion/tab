// Background music for the demo video: an upbeat, bright electronic track at 112 BPM in D major
// (D – A – Bm – G), with four-on-the-floor kick, claps, hats, a pumping bass, a plucked arpeggio
// and a warm side-chained pad. Synthesized from scratch, so there is nothing to license.
//
//   node e2e/music.mjs <seconds> <out.wav>          write the track
//   node e2e/music.mjs mix <in.mp4> <out.mp4>       put it under a video (MUSIC=file.mp3 to use your own track)
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const SR = 44100;
const BPM = 112;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// D, A, Bm, G: roots and triads (MIDI).
const PROG = [
  { root: 38, tri: [62, 66, 69] },
  { root: 33, tri: [61, 64, 69] },
  { root: 35, tri: [62, 66, 71] },
  { root: 31, tri: [62, 67, 71] },
];

export function music(seconds, out) {
  const N = Math.ceil(seconds * SR);
  const bars = Math.ceil(seconds / BAR);
  const buf = () => [new Float32Array(N), new Float32Array(N)];
  const drums = buf();
  const bass = buf();
  const pad = buf();
  const arp = buf();

  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = () => rnd() * 2 - 1;

  // Arrangement by bar: which parts play. The last 4 bars are the outro.
  const outro = bars - 4;
  const sec = (b) => ({
    kick: (b >= 8 && b < 24) || (b >= 28 && b < outro),
    clap: (b >= 8 && b < 24) || (b >= 28 && b < outro),
    hats: b >= 4 && b < outro + 2,
    bass: (b >= 4 && b < 24) || (b >= 28 && b < outro + 2),
    arp: true,
    lift: b >= 36 && b < outro, // second half: the arp jumps an octave on alternate notes
    riser: b === 7 || b === 27,
  });

  const add = (dst, i, v, pan = 0.5) => {
    if (i < 0 || i >= N) return;
    dst[0][i] += v * Math.cos((pan * Math.PI) / 2);
    dst[1][i] += v * Math.sin((pan * Math.PI) / 2);
  };

  // Side-chain envelope: everything melodic ducks under each kick.
  const duck = new Float32Array(N).fill(1);

  for (let b = 0; b < bars; b++) {
    const s = sec(b);
    const ch = PROG[b % 4];
    const t0 = b * BAR;

    for (let beat = 0; beat < 4; beat++) {
      const tb = t0 + beat * BEAT;
      const ib = Math.floor(tb * SR);
      if (s.kick) {
        for (let j = 0; j < 0.45 * SR; j++) {
          const t = j / SR;
          const ph = 2 * Math.PI * (45 * t + (95 / 28) * (1 - Math.exp(-t * 28)));
          const v = Math.sin(ph) * Math.exp(-t * 7) * 0.9 + noise() * Math.exp(-t * 300) * 0.15;
          add(drums, ib + j, v);
        }
        for (let j = 0; j < BEAT * SR; j++) {
          const x = Math.min(1, j / SR / (BEAT * 0.55));
          const g = 1 - 0.62 * (1 - x) ** 2;
          if (ib + j < N) duck[ib + j] = Math.min(duck[ib + j], g);
        }
      }
      if (s.clap && (beat === 1 || beat === 3)) {
        let lp = 0;
        for (let j = 0; j < 0.25 * SR; j++) {
          const t = j / SR;
          const burst = t < 0.03 ? 0.6 + 0.4 * Math.cos(t * 2 * Math.PI * 100) : 1;
          const n = noise();
          lp += 0.5 * (n - lp);
          add(drums, ib + j, (n - lp) * Math.exp(-t * 18) * burst * 0.32, 0.55);
        }
      }
      if (s.hats) {
        // Closed hats on 16ths (quiet), open hat on the off-beat.
        for (let k = 0; k < 4; k++) {
          const ih = Math.floor((tb + (k * BEAT) / 4) * SR);
          const off = k === 2;
          const dec = off ? 9 : 55;
          const amp = off ? 0.13 : k % 2 ? 0.035 : 0.05;
          let prev = 0;
          let soft = 0;
          for (let j = 0; j < (off ? 0.3 : 0.06) * SR; j++) {
            const n = noise();
            soft += 0.55 * (n - prev - soft); // high-pass, then shave the hiss above ~12 kHz
            prev = n;
            add(drums, ih + j, soft * Math.exp((-j / SR) * dec) * amp * 1.2, 0.62);
          }
        }
      }
    }

    // Bass: off-beat 8ths, root, with a short pluck envelope.
    if (s.bass) {
      for (let e = 0; e < 8; e++) {
        if (e % 2 === 0 && s.kick) continue; // leave room for the kick
        const tn = t0 + (e * BEAT) / 2;
        const f = hz(ch.root + 12);
        const ii = Math.floor(tn * SR);
        for (let j = 0; j < (BEAT / 2) * SR * 0.95; j++) {
          const t = j / SR;
          const env = Math.min(1, t / 0.004) * Math.exp(-t * 5);
          const w = 2 * Math.PI * f * t;
          const v = (Math.sin(w) + 0.35 * Math.sin(2 * w) * Math.exp(-t * 12) + 0.12 * Math.sin(3 * w) * Math.exp(-t * 18)) * env * 0.33;
          add(bass, ii + j, v);
        }
      }
    }

    // Pad: bright triad + octave, soft attack over the bar, light detune for width.
    {
      const ii = Math.floor(t0 * SR);
      const len = Math.floor(BAR * SR);
      const notes = [...ch.tri, ch.tri[0] - 12];
      notes.forEach((m, k) => {
        const f = hz(m);
        const pan = [0.3, 0.7, 0.45, 0.55][k];
        for (let j = 0; j < len + 0.2 * SR; j++) {
          const t = j / SR;
          const env = Math.min(1, t / 0.12) * (j > len ? Math.max(0, 1 - (j - len) / (0.2 * SR)) : 1);
          let v = 0;
          for (const d of [-0.004, 0, 0.004]) {
            const w = 2 * Math.PI * f * (1 + d) * t;
            // Soft saw: a few harmonics, rolled off.
            v += Math.sin(w) + 0.45 * Math.sin(2 * w) + 0.22 * Math.sin(3 * w) + 0.1 * Math.sin(4 * w);
          }
          add(pad, ii + j, v * env * 0.028, pan);
        }
      });
    }

    // Arp: 16th plucks over the chord, two octaves of chord tones.
    if (s.arp) {
      const tones = [ch.tri[0], ch.tri[1], ch.tri[2], ch.tri[0] + 12];
      const pattern = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2];
      const amp = b < 4 ? 0.05 + 0.02 * b : 0.13;
      for (let k = 0; k < 16; k++) {
        const m = tones[pattern[k]] + 12 + (s.lift && k % 4 === 3 ? 12 : 0);
        const f = hz(m);
        const ii = Math.floor((t0 + (k * BEAT) / 4) * SR);
        const accent = k % 4 === 0 ? 1 : 0.72;
        for (let j = 0; j < 0.32 * SR; j++) {
          const t = j / SR;
          let v = 0;
          for (let h = 1; h <= 6; h++) v += (Math.sin(2 * Math.PI * f * h * t) / h) * Math.exp(-t * (6 + h * 5));
          v *= Math.min(1, t / 0.002) * amp * accent;
          add(arp, ii + j, v, k % 2 ? 0.38 : 0.62);
        }
      }
    }

    // Riser into the drop: filtered noise swelling over the bar.
    if (s.riser) {
      const ii = Math.floor(t0 * SR);
      let lp = 0;
      for (let j = 0; j < BAR * SR; j++) {
        const x = j / (BAR * SR);
        const a = 0.02 + 0.5 * x * x;
        lp += a * (noise() - lp);
        add(drums, ii + j, lp * x * x * 0.22, 0.5);
      }
    }
  }

  // Stereo dotted-8th delay on the arp.
  const D = Math.floor(BEAT * 0.75 * SR);
  for (let i = D; i < N; i++) {
    arp[0][i] += arp[1][i - D] * 0.32;
    arp[1][i] += arp[0][i - D] * 0.32;
  }

  // Intro: open the arp/pad filter over the first 8 bars.
  const lowpass = (x, cutoffAt) => {
    let y = 0;
    for (let i = 0; i < x.length; i++) {
      const a = cutoffAt(i / SR);
      y += a * (x[i] - y);
      x[i] = y;
    }
  };
  const sweep = (t) => (t < 8 * BAR ? 0.06 + 0.5 * (t / (8 * BAR)) ** 2 : t > (bars - 4) * BAR ? 0.25 : 0.56);
  for (const c of [0, 1]) {
    lowpass(arp[c], sweep);
    lowpass(pad[c], (t) => sweep(t) * 0.45);
  }

  // Short room reverb on pad + arp.
  const room = (x) => {
    const taps = [0.023, 0.031, 0.041, 0.053].map((s) => Math.floor(s * SR));
    const bufs = taps.map((n) => ({ b: new Float32Array(n), i: 0, lp: 0 }));
    for (let n = 0; n < x.length; n++) {
      let s = 0;
      for (const c of bufs) {
        const y = c.b[c.i];
        c.lp += 0.4 * (y - c.lp);
        c.b[c.i] = x[n] + c.lp * 0.7;
        c.i = (c.i + 1) % c.b.length;
        s += y;
      }
      x[n] += (s / bufs.length) * 0.35;
    }
  };

  const L = new Float32Array(N);
  const R = new Float32Array(N);
  for (const c of [0, 1]) {
    const wet = new Float32Array(N);
    for (let i = 0; i < N; i++) wet[i] = pad[c][i] + arp[c][i];
    room(wet);
    const dst = c ? R : L;
    for (let i = 0; i < N; i++) dst[i] = drums[c][i] + (wet[i] + bass[c][i]) * duck[i];
  }

  // Master: fade in/out, gentle saturation, normalize.
  let peak = 1e-9;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const g = Math.min(1, t / 1.5) * Math.min(1, (seconds - t) / 4);
    L[i] = Math.tanh(L[i] * 1.2) * g;
    R[i] = Math.tanh(R[i] * 1.2) * g;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const norm = 0.89 / peak;

  const wav = Buffer.alloc(44 + N * 4);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + N * 4, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SR, 24);
  wav.writeUInt32LE(SR * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    wav.writeInt16LE(Math.round(L[i] * norm * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(R[i] * norm * 32767), 46 + i * 4);
  }
  writeFileSync(out, wav);
}

/** Put the background track under a (silent) video. Uses MUSIC=<file> instead of the synth when set. */
export function mix(input, output, { lufs = -20 } = {}) {
  const secs = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", input]).toString().trim());
  let track = process.env.MUSIC;
  if (!track) {
    track = output.replace(/\.mp4$/, "") + "-music.wav";
    music(secs + 0.5, track);
  }
  const fade = Math.max(0, secs - 4).toFixed(2);
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-i", input, "-stream_loop", "-1", "-i", track, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
      "-af", `atrim=0:${secs.toFixed(2)},afade=t=in:d=1,afade=t=out:st=${fade}:d=4,loudnorm=I=${lufs}:TP=-2:LRA=9`,
      "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", output],
    { stdio: "inherit" },
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [a, b, c] = process.argv.slice(2);
  if (a === "mix" && b && c) {
    mix(b, c);
    console.log(`✅ ${c}`);
  } else if (a && b) {
    music(Number(a), b);
    console.log(`✅ ${b}`);
  } else throw new Error("usage: node e2e/music.mjs <seconds> <out.wav> | mix <in.mp4> <out.mp4>");
}
