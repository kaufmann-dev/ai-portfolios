<script lang="ts">
	import LiveRefresh from '#lib/components/live-refresh.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import {
		formatClock,
		formatDate,
		formatDay,
		formatMoment,
		formatMoney,
		formatNumber,
		plural
	} from '#lib/format.js';

	let { data } = $props();
	const { claude, prices, progress, reviews } = $derived(data);
	const loads = $derived([
		{ label: 'Trading days', done: progress.sessions, of: progress.sessionsNeeded },
		{ label: 'Companies', done: progress.companies, of: progress.companiesTracked }
	]);
	const card = 'flex flex-col gap-3 rounded-lg bg-card p-4';
</script>

<svelte:head><title>Status · AI Portfolios</title></svelte:head>

{#if !progress.complete}<LiveRefresh seconds={30} />{/if}

<div class="flex flex-col gap-10">
	<div class="flex flex-col gap-3">
		<h1 class="text-xl font-semibold">Status</h1>
		<div class="grid gap-3 md:grid-cols-3">
			<section class={card} aria-labelledby="claude">
				<div class="flex items-center justify-between gap-3">
					<h2 id="claude" class="text-sm font-medium">Claude</h2>
					{#if claude}
						<Badge variant="success">Connected</Badge>
					{:else}
						<Badge variant="destructive">Not connected</Badge>
					{/if}
				</div>
				<p class="text-sm text-muted-foreground">
					{#if claude === 'plan'}
						Reviews use your Claude plan.
					{:else if claude === 'api'}
						Reviews are billed to your API key.
					{:else}
						Run <code>claude setup-token</code> and set the result as
						<code>CLAUDE_CODE_OAUTH_TOKEN</code>, or set an <code>ANTHROPIC_API_KEY</code>. Then
						restart the app.
					{/if}
				</p>
			</section>

			<section class={card} aria-labelledby="prices">
				<div class="flex items-center justify-between gap-3">
					<h2 id="prices" class="text-sm font-medium">Closing prices</h2>
					{#if prices.error}
						<Badge variant="destructive">Update failed</Badge>
					{:else if prices.session}
						<Badge variant="success">Up to {formatDay(prices.session)}</Badge>
					{/if}
				</div>
				{#if prices.error}<p class="text-sm wrap-anywhere">{prices.error}</p>{/if}
				<p class="text-sm text-muted-foreground">
					{#if prices.error && prices.session}Prices are stored up to {formatDay(
							prices.session
						)}.{/if}
					{#if prices.checkedAt}Last checked {formatMoment(prices.checkedAt)}.{/if}
					The market closes next on {formatMoment(data.nextClose)}.
				</p>
			</section>

			<section class={card} aria-labelledby="reviews">
				<div class="flex items-center justify-between gap-3">
					<h2 id="reviews" class="text-sm font-medium">Reviews in the last {reviews.days} days</h2>
					{#if reviews.failed}
						<Badge variant="destructive">{formatNumber(reviews.failed)} failed</Badge>
					{/if}
				</div>
				<p class="text-sm text-muted-foreground">
					{plural(reviews.done, 'review')} finished.
					{#if reviews.costUsd}
						{claude === 'plan'
							? `That would have cost ${formatMoney(reviews.costUsd)} at API prices.`
							: `That cost ${formatMoney(reviews.costUsd)}.`}
					{/if}
				</p>
			</section>
		</div>
	</div>

	{#if !progress.complete}
		<section class="flex flex-col gap-3" aria-labelledby="loading">
			<h2 id="loading" class="text-base font-semibold">Loading market data</h2>
			<p class="text-sm text-muted-foreground">
				This happens once and takes about four hours, because the free data plan allows five
				requests per minute. Reviews start when it is done.
			</p>
			<dl class="grid gap-3 md:grid-cols-2">
				{#each loads as load (load.label)}
					<div class="flex flex-col gap-2 rounded-lg bg-card p-4 text-sm">
						<div class="flex justify-between gap-3">
							<dt class="font-medium">{load.label}</dt>
							<dd class="text-muted-foreground tabular-nums">
								{load.of
									? `${formatNumber(Math.min(load.done, load.of))} of ${formatNumber(load.of)}`
									: 'Follows the first trading days'}
							</dd>
						</div>
						<Progress value={load.done} max={load.of || 1} aria-label={load.label} />
					</div>
				{/each}
			</dl>
		</section>
	{/if}

	<section class="flex flex-col gap-3" aria-labelledby="calendar">
		<h2 id="calendar" class="text-base font-semibold">Market holidays and early closes</h2>
		{#if data.closures.length}
			<ul class="flex max-w-160 flex-col gap-3 text-sm">
				{#each data.closures as day (day.date)}
					<li class="flex items-center justify-between gap-3">
						<div>
							<p class="font-medium">{day.name}</p>
							<p class="text-xs text-muted-foreground">{formatDate(day.date)}</p>
						</div>
						<Badge variant={day.closesAt ? 'warning' : 'secondary'}>
							{day.closesAt ? `Closes ${formatClock(day.closesAt)} ET` : 'Closed'}
						</Badge>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-sm text-muted-foreground">
				The exchange's announcements have not been loaded yet. Until then, the app uses the regular
				holiday rules.
			</p>
		{/if}
	</section>
</div>
