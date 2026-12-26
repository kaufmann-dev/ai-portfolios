<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import BackLink from '#lib/components/back-link.svelte';
	import LiveRefresh from '#lib/components/live-refresh.svelte';
	import OrdersTable from '#lib/components/portfolio/orders-table.svelte';
	import StepList from '#lib/components/portfolio/step-list.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Collapsible from '#lib/components/ui/collapsible/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { formatDateTime, formatDay, formatDuration, formatMoney } from '#lib/format.js';
	import { describeReviewState } from '#lib/runs.js';

	let { data } = $props();
	const { portfolio, run, strategy, trade } = $derived(data);
	const open = $derived(run.status === 'queued' || run.status === 'running');
	const at = $derived(formatDateTime(run.startedAt ?? run.createdAt));

	const outcome = $derived.by(() => {
		if (trade?.filled) return `Traded at the close on ${formatDay(trade.effectiveDate)}`;
		if (trade) return `Orders for the close on ${formatDay(trade.effectiveDate)}`;
		if (run.decision === 'keep') return 'No change';
		return 'Orders that were cancelled or replaced before they filled';
	});
</script>

<svelte:head><title>Review of {portfolio.name} · AI Portfolios</title></svelte:head>

{#if open}<LiveRefresh seconds={run.status === 'running' ? 3 : 10} />{/if}

<div class="flex flex-col gap-10">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/portfolios/[slug]', { slug: portfolio.slug })}>
			{portfolio.name}
		</BackLink>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h1 class="text-xl font-semibold text-balance">Review of {at}</h1>
				<p class="text-xs text-muted-foreground">
					{#if strategy?.slug && strategy.version}
						<a
							href={resolve('/strategies/[slug]/versions/[version]', {
								slug: strategy.slug,
								version: String(strategy.version)
							})}
							class="underline-offset-4 hover:text-foreground hover:underline"
						>
							{strategy.name} v{strategy.version}
						</a>
						·
					{/if}
					{run.model}
					{#if run.startedAt && run.finishedAt}
						· {formatDuration(run.startedAt, run.finishedAt)}
					{/if}
					{#if run.costUsd}· {formatMoney(run.costUsd)} at API prices{/if}
				</p>
			</div>
			{#if open}
				<form method="POST" action="?/stop" {@attach fromAction(enhance)}>
					<Button type="submit" variant="destructive">Stop review</Button>
				</form>
			{/if}
		</div>
		{#if open}
			<div class="flex flex-col gap-1 rounded-lg bg-card px-4 py-3 text-sm">
				<p class="flex items-center gap-3">
					{#if run.status === 'running'}<Spinner />{/if}
					{describeReviewState(data.state)}
				</p>
				{#if run.error}
					<p class="text-xs text-muted-foreground">Last attempt: {run.error}</p>
				{/if}
			</div>
		{:else if run.status === 'failed'}
			<p class="rounded-lg bg-destructive-tag px-4 py-3 text-sm text-destructive-tag-foreground">
				{run.error} Tried {run.attempts === 1 ? 'once' : `${run.attempts} times`}.
			</p>
		{:else if run.status === 'stopped'}
			<p class="rounded-lg bg-card px-4 py-3 text-sm">You ended this review before a decision.</p>
		{/if}
	</div>

	{#if run.decision}
		<section class="flex flex-col gap-3" aria-labelledby="decision">
			<h2 id="decision" class="text-base font-semibold">{outcome}</h2>
			{#if trade?.orders.length}
				<OrdersTable orders={trade.orders} names={data.names} filled={trade.filled} />
			{:else if trade}
				<p class="text-sm text-muted-foreground">
					No orders: the target matches the holdings before it.
				</p>
			{/if}
			<p class="mt-3 max-w-[70ch] text-base whitespace-pre-wrap">{run.rationale}</p>
		</section>
	{/if}

	{#if run.steps.length}
		<section class="flex flex-col gap-3" aria-labelledby="steps">
			<h2 id="steps" class="text-base font-semibold">What Claude did</h2>
			<StepList steps={run.steps} />
		</section>
	{/if}

	{#if run.prompt}
		<Collapsible.Root class="flex flex-col gap-3">
			<Collapsible.Trigger
				class="group flex w-fit items-center gap-1.5 rounded-sm text-base font-semibold"
			>
				<ChevronRight class="size-4 text-muted-foreground group-data-[state=open]:rotate-90" />
				What Claude was given
			</Collapsible.Trigger>
			<Collapsible.Content>
				<p class="rounded-lg bg-card p-4 text-sm whitespace-pre-wrap">{run.prompt}</p>
			</Collapsible.Content>
		</Collapsible.Root>
	{/if}
</div>
