import { spawnSync } from 'node:child_process';
import postgres from 'postgres';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL must be configured before database setup.');

const sql = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
let schemaExists = false;
let publicTableCount = 0;

try {
	const [state] = await sql`
		SELECT to_regclass('public.users') IS NOT NULL AS "schemaExists",
		       (SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname = 'public') AS "publicTableCount"
	`;
	schemaExists = state.schemaExists;
	publicTableCount = Number(state.publicTableCount);
} finally {
	await sql.end();
}

if (schemaExists) {
	console.log('Database schema is present.');
	process.exit(0);
}

if (publicTableCount > 0) {
	throw new Error('Database has tables but is missing public.users; refusing to push schema into a non-empty database.');
}

console.log('Empty database detected; creating the initial schema from Drizzle definitions.');
const result = spawnSync(
	process.execPath,
	['node_modules/drizzle-kit/bin.cjs', 'push'],
	{ stdio: 'inherit', env: process.env }
);

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

console.log('Initial database schema is ready.');
