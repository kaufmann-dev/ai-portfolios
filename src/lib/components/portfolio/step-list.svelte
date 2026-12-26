<script lang="ts">
	import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
	import Check from '@lucide/svelte/icons/check';
	import FileText from '@lucide/svelte/icons/file-text';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import { formatClock } from '#lib/format.js';
	import type { RunStep } from '#lib/runs.js';

	let { steps }: { steps: RunStep[] } = $props();

	const icons = {
		note: MessageSquare,
		search: Search,
		page: FileText,
		data: ChartNoAxesColumn,
		decision: Check
	};
	const labels = {
		note: 'Note',
		search: 'Web search',
		page: 'Web page',
		data: 'Market data',
		decision: 'Decision'
	};
	// Steps are only ever added at the end, so the position identifies one.
	const entries = $derived(steps.map((step, id) => ({ id, ...step })));
</script>

<ol class="flex flex-col gap-2 text-sm">
	{#each entries as step (step.id)}
		{@const Icon = step.error ? X : icons[step.kind]}
		<li class="flex items-start gap-2.5">
			<Icon
				class={[
					'mt-0.5 size-4 shrink-0',
					step.error ? 'text-destructive' : 'text-muted-foreground'
				]}
				aria-label={step.error ? `${labels[step.kind]}, failed` : labels[step.kind]}
			/>
			<div class="min-w-0 flex-1 wrap-anywhere">
				{#if step.kind === 'page'}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- another website -->
					<a
						href={step.text}
						target="_blank"
						rel="noreferrer"
						class="underline-offset-4 hover:underline"
					>
						{step.text.replace(/^https?:\/\/(www\.)?/, '')}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{:else}
					<p class="whitespace-pre-wrap">{step.text}</p>
				{/if}
				{#if step.error}<p class="text-xs text-destructive">{step.error}</p>{/if}
			</div>
			<time datetime={step.at} class="text-xs leading-5 text-muted-foreground tabular-nums">
				{formatClock(new Date(step.at))}
			</time>
		</li>
	{/each}
</ol>
