<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import LiveRefresh from '#lib/components/live-refresh.svelte';
	import ClosedTable from '#lib/components/portfolio/closed-table.svelte';
	import Figures from '#lib/components/portfolio/figures.svelte';
	import HoldingsTable from '#lib/components/portfolio/holdings-table.svelte';
	import PendingOrders from '#lib/components/portfolio/pending-orders.svelte';
	import PerformanceChart from '#lib/components/portfolio/performance-chart.svelte';
	import ReviewList from '#lib/components/portfolio/review-list.svelte';
	import ReviewStatus from '#lib/components/portfolio/review-status.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatDollars } from '#lib/format.js';

	let { data, form } = $props();
	const { portfolio, strategy, metrics, state: review } = $derived(data);
	const since = $derived(data.series[0]?.date);
	const canReview = $derived(
		review.kind === 'scheduled' ||
			review.kind === 'paused' ||
			(review.kind === 'waiting' && review.for?.kind === 'retry')
	);
</script>

<svelte:head><title>{portfolio.name} · AI Portfolios</title></svelte:head>

{#if review.kind === 'running' || review.kind === 'waiting'}
	<LiveRefresh seconds={10} />
{/if}

<div class="flex flex-col gap-10">
	<div class="flex flex-col gap-3">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<h1 class="text-xl font-semibold">{portfolio.name}</h1>
				<p class="text-xs text-muted-foreground">
					Follows
					<a
						href={resolve('/strategies/[slug]', { slug: strategy.slug })}
						class="underline-offset-4 hover:text-foreground hover:underline"
					>
						{strategy.name}
					</a>
					· reviewed {strategy.cadence} by {portfolio.model} · {formatDollars(portfolio.size)}
				</p>
			</div>
			<div class="flex gap-2">
				<Button
					href={resolve('/portfolios/[slug]/settings', { slug: portfolio.slug })}
					variant="secondary"
				>
					Settings
				</Button>
				{#if canReview}
					<form method="POST" action="?/review" {@attach fromAction(enhance)}>
						<Button type="submit" variant="soft">
							{review.kind === 'waiting' ? 'Try again now' : 'Review now'}
						</Button>
					</form>
				{/if}
			</div>
		</div>
		{#if portfolio.notes}
			<p class="max-w-[75ch] text-sm whitespace-pre-wrap text-muted-foreground">
				{portfolio.notes}
			</p>
		{/if}
		{#if form?.message}
			<p role="alert" class="text-sm text-destructive">{form.message}</p>
		{/if}
		<ReviewStatus slug={portfolio.slug} state={review} failure={data.failure} />
	</div>

	{#each data.pending as pending (pending.id)}
		<PendingOrders slug={portfolio.slug} {pending} names={data.names} />
	{/each}

	{#if since}
		<section class="flex flex-col gap-3" aria-labelledby="performance">
			<h2 id="performance" class="text-base font-semibold">Performance</h2>
			<Figures {metrics} benchmark={data.benchmark} {since} />
			<PerformanceChart series={data.series} market={data.benchmark?.index ?? null} />
			<p class="text-xs text-muted-foreground">
				The return is the profit or loss of each day divided by the value of all positions, long and
				short, at the close before, compounded. Dividends count in both lines.
			</p>
		</section>

		<section class="flex flex-col gap-3" aria-labelledby="holdings">
			<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="holdings" class="text-base font-semibold">Holdings</h2>
				{#if data.holdings.length}
					<p class="text-xs text-muted-foreground tabular-nums">
						{#if metrics.shortExposure}
							Long {formatDollars(metrics.longExposure)} · short
							{formatDollars(metrics.shortExposure)} · net {formatDollars(metrics.netExposure)}
						{:else}
							{formatDollars(metrics.grossExposure)} in {data.holdings.length}
							{data.holdings.length === 1 ? 'position' : 'positions'}
						{/if}
					</p>
				{/if}
			</div>
			{#if data.unpriced.length}
				<p class="text-sm text-destructive">
					Not bought for lack of a price: {data.unpriced.join(', ')}
				</p>
			{/if}
			{#if data.holdings.length}
				<HoldingsTable holdings={data.holdings} names={data.names} />
				<p class="text-xs text-muted-foreground max-sm:hidden">
					vs. S&amp;P 500: the return of a position, dividends included, minus what the same money
					would have made in the S&amp;P 500 over the same time.
				</p>
			{:else}
				<p class="text-sm text-muted-foreground">No open positions</p>
			{/if}
		</section>
	{/if}

	{#if data.reviews.length}
		<section class="flex flex-col gap-3" aria-labelledby="reviews">
			<h2 id="reviews" class="text-base font-semibold">Reviews</h2>
			<ReviewList slug={portfolio.slug} reviews={data.reviews} />
		</section>
	{/if}

	{#if data.closed.length}
		<section class="flex flex-col gap-3" aria-labelledby="closed">
			<h2 id="closed" class="text-base font-semibold">Closed positions</h2>
			<ClosedTable closed={data.closed} names={data.names} />
		</section>
	{/if}
</div>
