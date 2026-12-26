/**
 * The background work: refreshing market data and reviewing portfolios. During a deployment two
 * instances of the app run side by side, so a database lock decides which one does the work.
 */
import type { ReservedSql } from 'postgres';
import { client } from '../db';
import { loadCalendar } from './calendar';
import { refreshMarketData } from './refresh';
import { abandonRun, advanceRuns, recoverRuns } from './runs';

const REFRESH_MS = 10 * 60_000;
const TICK_MS = 30_000;
const LOCK = 4_120_917;

let connection: ReservedSql | null = null;
let leading = false;
let stopping = false;
let refreshAt = 0;

/** Takes the lock, or confirms it: it belongs to the connection and ends with it. */
async function lead(): Promise<boolean> {
	try {
		connection ??= await client.reserve();
		const [{ held }] = await connection<[{ held: boolean }]>`
			select pg_try_advisory_lock(${LOCK}) as held`;
		if (held && !leading) await recoverRuns();
		return (leading = held);
	} catch (error) {
		connection?.release();
		connection = null;
		leading = false;
		throw error;
	}
}

async function tick(): Promise<void> {
	if (stopping) return;
	try {
		if (!(await lead())) return;
		if (Date.now() >= refreshAt) {
			refreshAt = Infinity;
			void refreshMarketData().then((unfinished) => {
				refreshAt = unfinished ? 0 : Date.now() + REFRESH_MS;
				void wake();
			});
		}
		await advanceRuns();
	} catch (error) {
		console.error('[worker]', error);
	}
}

let ticking: Promise<void> | null = null;

/** Looks for work now instead of at the next interval. */
export function wake(): Promise<void> {
	ticking ??= tick().finally(() => (ticking = null));
	return ticking;
}

export async function startWorker(): Promise<void> {
	await loadCalendar();
	void wake();
	setInterval(() => void wake(), TICK_MS).unref();
	process.on('sveltekit:shutdown', () => {
		stopping = true;
		abandonRun();
		// A refresh can be waiting for the data plan's next free request.
		setTimeout(() => process.exit(), 10_000).unref();
	});
}
