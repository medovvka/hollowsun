// HOLLOWSUN's hand-in program: it copies the browser game and the screenshots into the grader's
// output directory and writes dossier.json with the kit's own buildDossier, so the sealed gate's
// byte-for-byte comparison passes. Run it outside the grader with MAKEFUN_OUTPUT_DIR=out.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, GAME_PATH_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty (kit reference/gate.json): a game of at most 993 files and
// directories and 48 MiB, headers under 1 MiB, up to four screenshots of at most 256 KiB each.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

mkdirSync(join(out, 'game'), { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`hollowsun: wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`hollowsun: the gate would refuse this entry: ${err.message}`);
  process.exitCode = 1;
}
