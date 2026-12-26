<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatDay, formatMoment } from '#lib/format.js';
	import type { PendingRebalance } from '#lib/server/services/portfolios.js';
	import OrdersTable from './orders-table.svelte';

	let {
		slug,
		pending,
		names
	}: {
		slug: string;
		pending: PendingRebalance & { reviewId: number | null };
		names: Record<string, string>;
	} = $props();

	const day = $derived(formatDay(pending.effectiveDate));
	const open = $derived(pending.state === 'open');
</script>

<section class="flex flex-col gap-3" aria-labelledby="orders-{pending.id}">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
			<h2 id="orders-{pending.id}" class="text-base font-semibold">Orders</h2>
			<Badge variant="warning">
				{open ? `Due ${formatMoment(pending.closesAt)}` : `Waiting for the prices of ${day}`}
			</Badge>
		</div>
		{#if open}
			<form method="POST" action="?/cancel" {@attach fromAction(enhance)}>
				<input type="hidden" name="rebalanceId" value={pending.id} />
				<Button type="submit" variant="destructive" size="sm">Cancel orders</Button>
			</form>
		{/if}
	</div>
	<p class="text-sm text-muted-foreground">
		{#if open}
			Place these orders before the close on {day}. The portfolio counts them at its closing prices.
		{:else}
			The close on {day} has passed. These orders fill when its closing prices arrive.
		{/if}
		{#if pending.reviewId}
			<a
				class="text-foreground underline underline-offset-4"
				href={resolve('/portfolios/[slug]/reviews/[id]', { slug, id: String(pending.reviewId) })}
			>
				Why Claude chose them
			</a>
		{/if}
	</p>
	{#if pending.orders.length}
		<OrdersTable orders={pending.orders} {names} />
	{:else}
		<p class="text-sm text-muted-foreground">No orders: the target matches the current holdings.</p>
	{/if}
</section>
