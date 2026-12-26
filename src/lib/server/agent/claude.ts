/** Runs Claude through the Claude Agent SDK, which starts Claude Code as a child process. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	query,
	type McpSdkServerConfigWithInstance,
	type SDKAssistantMessageError,
	type SDKMessage
} from '@anthropic-ai/claude-agent-sdk';
import { ANTHROPIC_API_KEY, CLAUDE_CODE_OAUTH_TOKEN } from '$app/env/private';
import type { Effort } from '#lib/models.js';
import type { RunStep } from '#lib/runs.js';

/** Guards against a review that never comes to an end. */
const TIMEOUT_MS = 45 * 60_000;
const MAX_TURNS = 250;
const MAX_COST_USD = 20;

/** A review that failed with a message for the owner. */
export class ClaudeError extends Error {
	constructor(
		message: string,
		/** Whether another attempt can succeed. */
		readonly retry: boolean,
		/** When the limit that stopped the review ends, if it is known. */
		readonly retryAt: Date | null = null,
		public costUsd = 0
	) {
		super(message);
	}
}

/** The sign-in Claude uses: a token of the owner's Claude plan, or an API key. */
function credential(): Record<string, string> | null {
	if (CLAUDE_CODE_OAUTH_TOKEN) return { CLAUDE_CODE_OAUTH_TOKEN };
	if (ANTHROPIC_API_KEY) return { ANTHROPIC_API_KEY };
	return null;
}

export function claudeConnection(): 'plan' | 'api' | null {
	if (CLAUDE_CODE_OAUTH_TOKEN) return 'plan';
	return ANTHROPIC_API_KEY ? 'api' : null;
}

const ERRORS: Record<SDKAssistantMessageError, { message: string; retry: boolean }> = {
	authentication_failed: { message: 'Claude did not accept the token or API key.', retry: false },
	oauth_org_not_allowed: { message: 'The Claude account may not use this token.', retry: false },
	account_on_hold: { message: 'The Claude account is on hold.', retry: false },
	verification_required: { message: 'The Claude account has to be verified first.', retry: false },
	billing_error: { message: 'The Claude account has no credit left.', retry: true },
	rate_limit: { message: 'The usage limit of the Claude account is reached.', retry: true },
	overloaded: { message: 'Claude is overloaded.', retry: true },
	server_error: { message: 'Claude had a server error.', retry: true },
	unknown: { message: 'Claude could not be reached.', retry: true },
	invalid_request: { message: 'Claude rejected the request.', retry: false },
	model_not_found: { message: 'The Claude account cannot use this model.', retry: false },
	max_output_tokens: { message: 'An answer of Claude became too long.', retry: true },
	cloud_credential_error: { message: 'Claude did not accept the sign-in.', retry: false }
};

/** Comes as a rate limit, but no waiting helps: the plan does not cover the model at all. */
const CREDITS_REQUIRED = {
	message:
		'The Claude plan does not cover this model. Choose another one in the settings, or turn on usage credits on claude.ai.',
	retry: false
};

export interface ClaudeTask {
	model: string;
	effort: Effort;
	system: string;
	prompt: string;
	/** The app's own tools. */
	server: McpSdkServerConfigWithInstance;
	describe(tool: string, input: Record<string, unknown>): Pick<RunStep, 'kind' | 'text'>;
	/** Called with all steps so far whenever they change. */
	onSteps(steps: RunStep[]): Promise<void>;
	signal: AbortSignal;
}

/** Works through a task and returns what it cost at API prices. Throws a ClaudeError. */
export async function runClaude(task: ClaudeTask): Promise<number> {
	const signIn = credential();
	if (!signIn) throw new ClaudeError('Claude is not connected.', false);

	const home = await mkdtemp(join(tmpdir(), 'claude-'));
	const abort = new AbortController();
	const stop = () => abort.abort();
	const timer = setTimeout(stop, TIMEOUT_MS);
	task.signal.addEventListener('abort', stop);
	let stderr = '';
	try {
		const messages = query({
			prompt: task.prompt,
			options: {
				model: task.model,
				effort: task.effort,
				systemPrompt: task.system,
				tools: ['WebSearch', 'WebFetch'],
				mcpServers: { [task.server.name]: task.server },
				allowedTools: ['WebSearch', 'WebFetch', `mcp__${task.server.name}__*`],
				permissionMode: 'dontAsk',
				strictMcpConfig: true,
				settingSources: [],
				persistSession: false,
				maxTurns: MAX_TURNS,
				maxBudgetUsd: MAX_COST_USD,
				abortController: abort,
				cwd: home,
				// Replaces the environment: Claude never sees the app's other secrets.
				env: {
					PATH: process.env.PATH,
					HOME: home,
					CLAUDE_CONFIG_DIR: join(home, 'config'),
					CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
					CLAUDE_CODE_STARTUP_FAILURE_RESULTS: '1',
					...signIn
				},
				stderr: (text) => (stderr = (stderr + text).slice(-2000))
			}
		});
		return await follow(messages, task);
	} catch (error) {
		if (error instanceof ClaudeError) throw error;
		if (task.signal.aborted) throw new ClaudeError('Stopped.', false);
		if (abort.signal.aborted) {
			throw new ClaudeError(`No decision within ${TIMEOUT_MS / 60_000} minutes.`, true);
		}
		console.error('[claude] failed:', error, stderr);
		throw new ClaudeError(`Claude could not run: ${(error as Error).message}`, true);
	} finally {
		clearTimeout(timer);
		task.signal.removeEventListener('abort', stop);
		await rm(home, { recursive: true, force: true });
	}
}

/** Records the steps of a run while it goes on and turns a bad end into a ClaudeError. */
async function follow(messages: AsyncIterable<SDKMessage>, task: ClaudeTask): Promise<number> {
	const steps: RunStep[] = [];
	const stepByTool = new Map<string, RunStep>();
	let failure: { code: SDKAssistantMessageError; detail: string } | null = null;
	let resetsAt: Date | null = null;
	let creditsRequired = false;

	for await (const message of messages) {
		if (message.type === 'rate_limit_event') {
			const { status, resetsAt: seconds, errorCode } = message.rate_limit_info;
			resetsAt = status === 'rejected' && seconds ? new Date(seconds * 1000) : null;
			creditsRequired = errorCode === 'credits_required';
		} else if (message.type === 'assistant') {
			const text = message.message.content
				.flatMap((block) => (block.type === 'text' ? [block.text.trim()] : []))
				.filter(Boolean)
				.join('\n\n');
			failure = message.error ? { code: message.error, detail: text } : null;
			if (failure) continue;
			const at = new Date().toISOString();
			if (text) steps.push({ at, kind: 'note', text });
			for (const block of message.message.content) {
				if (block.type !== 'tool_use') continue;
				const step = { at, ...task.describe(block.name, block.input as Record<string, unknown>) };
				steps.push(step);
				stepByTool.set(block.id, step);
			}
			await task.onSteps(steps);
		} else if (message.type === 'user' && Array.isArray(message.message.content)) {
			let changed = false;
			for (const block of message.message.content) {
				if (block.type !== 'tool_result' || !block.is_error) continue;
				const step = stepByTool.get(block.tool_use_id);
				if (!step) continue;
				step.error = resultText(block.content).slice(0, 500) || 'Failed.';
				changed = true;
			}
			if (changed) await task.onSteps(steps);
		} else if (message.type === 'result') {
			const cost = message.total_cost_usd;
			if (failure) {
				const limited = failure.code === 'rate_limit';
				const { message: text, retry } =
					limited && creditsRequired ? CREDITS_REQUIRED : (ERRORS[failure.code] ?? ERRORS.unknown);
				const known = limited ? resetsAt : null;
				console.warn(`[claude] ${failure.code}: ${failure.detail}`);
				throw new ClaudeError(text, retry, known, cost);
			}
			if (message.subtype === 'error_max_turns' || message.subtype === 'error_max_budget_usd') {
				throw new ClaudeError('Claude used up its limit without a decision.', false, null, cost);
			}
			if (message.is_error) {
				const detail = message.subtype === 'success' ? message.result : message.errors.join(' ');
				throw new ClaudeError(`Claude stopped early: ${detail.slice(0, 500)}`, true, null, cost);
			}
			return cost;
		}
	}
	throw new ClaudeError('Claude stopped without a result.', true);
}

function resultText(content: unknown): string {
	if (typeof content === 'string') return content;
	if (!Array.isArray(content)) return '';
	return content.flatMap((part) => (part?.type === 'text' ? [part.text] : [])).join('\n');
}
