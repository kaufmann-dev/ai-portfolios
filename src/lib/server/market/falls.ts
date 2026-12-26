/** Pure screen for companies whose shares fell further than the rest of their industry. */
import { stdev } from './history';

/** Sessions over which a fall is measured. */
export const FALL_SESSIONS = 5;
/** Sessions before the fall that show how far a share usually strays from its industry. */
export const USUAL_SESSIONS = 60;
/** Fewest of those sessions a share needs. */
const MIN_USUAL_SESSIONS = 20;
/** With fewer other companies in its industry, a share is compared with all companies. */
const MIN_PEERS = 5;
/** Larger daily changes count as this much, so that a single one does not distort an average. */
const MAX_CHANGE = 0.25;

export interface Share {
	ticker: string;
	industry: string;
	/** Split-adjusted closes, oldest first, the same sessions for every share. */
	closes: (number | null)[];
}

export interface Fall<T extends Share> {
	share: T;
	/** Price change over the latest `FALL_SESSIONS` sessions. */
	change: number;
	/** Average change of the other companies in the industry over the same sessions. */
	industryChange: number;
	/** The difference of the daily changes, in standard deviations of the usual difference. */
	sigma: number;
	/** The session that fell furthest behind the industry: its position in `closes`, and its change. */
	worst: { index: number; change: number };
}

const limited = (change: number) => Math.max(-MAX_CHANGE, Math.min(MAX_CHANGE, change));

/** Sum and number of the shares' changes in one session, to average them without one of them. */
class Changes {
	#sum = 0;
	#count = 0;

	add(change: number | null): void {
		if (change === null) return;
		this.#sum += limited(change);
		this.#count++;
	}

	averageWithout(change: number | null): number | null {
		const count = this.#count - (change === null ? 0 : 1);
		return count >= MIN_PEERS
			? (this.#sum - (change === null ? 0 : limited(change))) / count
			: null;
	}

	get average(): number {
		return this.#count ? this.#sum / this.#count : 0;
	}
}

/**
 * Measures how far each share moved against the other companies of its industry. `mixedGroup` names
 * a group whose companies have nothing in common; they are compared with all companies.
 */
export function measureFalls<T extends Share>(shares: T[], mixedGroup: string): Fall<T>[] {
	const changes = shares.map(({ closes }) =>
		closes.map((close, i) => {
			const before = i > 0 ? closes[i - 1] : null;
			return close !== null && before !== null ? close / before - 1 : null;
		})
	);
	const sessions = shares[0]?.closes.length ?? 0;
	const all = Array.from({ length: sessions }, () => new Changes());
	const byIndustry = new Map<string, Changes[]>();
	shares.forEach(({ industry }, s) => {
		let own = byIndustry.get(industry);
		if (!own) byIndustry.set(industry, (own = all.map(() => new Changes())));
		changes[s].forEach((change, i) => {
			all[i].add(change);
			own[i].add(change);
		});
	});

	const start = sessions - FALL_SESSIONS;
	return shares.flatMap((share, s) => {
		const recent = changes[s].slice(start);
		if (start < 1 || recent.includes(null)) return [];
		const industry = all.map((market, i) => {
			const peers =
				share.industry === mixedGroup
					? null
					: byIndustry.get(share.industry)![i].averageWithout(changes[s][i]);
			return peers ?? market.average;
		});
		const differences = changes[s].map((change, i) =>
			change === null ? null : change - industry[i]
		);
		const usual = differences
			.slice(Math.max(1, start - USUAL_SESSIONS), start)
			.filter((d): d is number => d !== null)
			.map(limited);
		const deviation = usual.length >= MIN_USUAL_SESSIONS ? stdev(usual) : null;
		if (!deviation) return [];
		const latest = differences.slice(start) as number[];
		const worst = latest.indexOf(Math.min(...latest));
		const compound = (values: (number | null)[]) =>
			values.reduce<number>((total, v) => total * (1 + v!), 1) - 1;
		return [
			{
				share,
				change: compound(recent),
				industryChange: compound(industry.slice(start)),
				sigma: latest.reduce((sum, d) => sum + d, 0) / (deviation * Math.sqrt(FALL_SESSIONS)),
				worst: { index: start + worst, change: recent[worst]! }
			}
		];
	});
}
