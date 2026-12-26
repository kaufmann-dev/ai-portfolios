import { formatDay, formatMoment } from './format.js';

/** One thing Claude did during a review, in the order it happened. */
export interface RunStep {
	/** ISO time. */
	at: string;
	kind: 'note' | 'search' | 'page' | 'data' | 'decision';
	text: string;
	/** What went wrong, when the step failed. */
	error?: string;
}

/** What keeps a review that is due or requested from starting. */
export type Wait =
	/** The app has no token or key for Claude. */
	| { kind: 'claude' }
	/** The first load of market data has not finished. */
	| { kind: 'loading' }
	/** The closing prices of `date` are still to come. */
	| { kind: 'prices'; date: string }
	/** The last attempt failed, and the next one follows at `at`. */
	| { kind: 'retry'; at: Date; error: string }
	/** Another portfolio is being reviewed. */
	| { kind: 'turn' };

/** Where a portfolio stands with its reviews. */
export type ReviewState =
	| { kind: 'running'; id: number }
	/** Due or requested. `id` is null until it is queued, and `for` if it starts in a moment. */
	| { kind: 'waiting'; id: number | null; for: Wait | null }
	/** The next review follows after the close of `after`. */
	| { kind: 'scheduled'; after: string }
	| { kind: 'paused' };

function waitText(wait: Wait | null): string {
	switch (wait?.kind) {
		case 'claude':
			return 'Waits until Claude is connected';
		case 'loading':
			return 'Waits until the market data has loaded';
		case 'prices':
			return `Waits for the closing prices of ${formatDay(wait.date)}`;
		case 'retry':
			return `Next attempt ${formatMoment(wait.at)}`;
		case 'turn':
			return 'Waits for another review to finish';
		default:
			return 'Review starts in a moment';
	}
}

/** A portfolio's place in the schedule, in a few words. */
export function describeReviewState(state: ReviewState): string {
	switch (state.kind) {
		case 'running':
			return 'Claude is reviewing it now';
		case 'waiting':
			return waitText(state.for);
		case 'scheduled':
			return `Next review after the close on ${formatDay(state.after)}`;
		case 'paused':
			return 'Reviews are paused';
	}
}
