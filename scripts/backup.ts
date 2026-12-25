// Saves a copy of everything in the live backend: bun scripts/backup.ts <folder>
// Needs CONVEX_DEPLOY_KEY and nothing else from this project, so that it can run on any computer.
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	renameSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** In days. The privacy page says how long too. */
const KEPT = 30;
const NAME = /^sudokusu-(\d{4}-\d\d-\d\d)\.zip$/;

if (!process.argv[2] || !process.env.CONVEX_DEPLOY_KEY) {
	console.error('Needs a folder, and CONVEX_DEPLOY_KEY.');
	process.exit(1);
}
const folder = resolve(process.argv[2]);
process.umask(0o077);
mkdirSync(folder, { recursive: true });
chmodSync(folder, 0o700);

// The command of Convex only runs in a project
const project = mkdtempSync(join(tmpdir(), 'sudokusu-backup-'));
process.on('exit', () => rmSync(project, { recursive: true }));
writeFileSync(join(project, 'package.json'), '{ "dependencies": { "convex": "1.52.0" } }');

const unfinished = join(folder, 'unfinished.zip');
rmSync(unfinished, { force: true });
run('bunx', '--bun', 'convex@1.52.0', 'export', '--path', unfinished);
// Fails when the file is damaged, or without the players and their sign-ins
run('unzip', '-tq', unfinished, 'players/*', '_components/authGoogle/accounts/*');

const today = new Date().toISOString().slice(0, 10);
renameSync(unfinished, join(folder, `sudokusu-${today}.zip`));

const oldest = new Date(Date.now() - KEPT * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
for (const file of readdirSync(folder)) {
	const day = NAME.exec(file)?.[1];
	if (day && day < oldest) rmSync(join(folder, file));
}
console.log(`Saved the copy of ${today}.`);

function run(...command: string[]) {
	const { exitCode } = Bun.spawnSync(command, {
		cwd: project,
		// unzip takes the way in which Convex packs its files for an attack
		env: { ...process.env, UNZIP_DISABLE_ZIPBOMB_DETECTION: 'TRUE' },
		stdio: ['ignore', 'inherit', 'inherit']
	});
	if (exitCode !== 0) process.exit(exitCode ?? 1);
}
