// Emberline GP hands its game in: the program copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library. Node 22,
// standard library only. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/** A short, plain list of everything that would keep buildDossier from writing. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const entries = (path: string): string[] => {
    try {
      return readdirSync(path);
    } catch {
      return [];
    }
  };

  // game/: every file and directory, counted the way the gate counts them.
  let files = 0;
  let bytes = 0;
  let indexBytes = -1;
  const walk = (path: string): void => {
    for (const name of entries(path)) {
      const full = join(path, name);
      let st;
      try {
        st = lstatSync(full);
      } catch {
        found.push(`dossier: game/${name} cannot be read`);
        continue;
      }
      files += 1;
      if (st.isDirectory()) walk(full);
      else if (st.isFile()) {
        bytes += st.size;
        if (full === join(gameDir, 'index.html')) indexBytes = st.size;
        if (Buffer.byteLength(full.slice(gameDir.length + 1)) > GAME_PATH_MAX_BYTES) {
          found.push(`dossier cap: game/${name} has a path over ${n(GAME_PATH_MAX_BYTES)} bytes`);
        }
      } else found.push(`dossier: game/${name} is a symbolic link or special file`);
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing or not a directory');
  else {
    walk(gameDir);
    if (files > caps.game_max_files!) found.push(`dossier cap: game/ has ${n(files)} files and directories (max ${n(caps.game_max_files!)})`);
    if (bytes > caps.game_max_bytes!) found.push(`dossier cap: game/'s files come to ${n(bytes)} bytes (max ${n(caps.game_max_bytes!)})`);
    if (indexBytes === -1) found.push('dossier: game/index.html is missing');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(indexBytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: plain PNG or JPEG files, in name order.
  if (!existsSync(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory');
  else {
    const shots = entries(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > DOSSIER_MAX_IMAGES) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(DOSSIER_MAX_IMAGES)})`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > DOSSIER_MAX_BYTES) found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max ${n(DOSSIER_MAX_BYTES)})`);
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
