<script lang="ts">
	import SignedValue from '#lib/components/signed-value.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatDate, formatMoney, formatNumber, formatPct, formatPrice } from '#lib/format.js';
	import type { HeldPosition } from '#lib/server/services/portfolios.js';
	import PositionDetails from './position-details.svelte';
	import PositionName from './position-name.svelte';

	let { holding: h, name }: { holding: HeldPosition; name: string | undefined } = $props();

	const id = $props.id();
	let open = $state(false);
</script>

<Table.Row>
	<Table.Cell class="w-full max-w-0 pl-0">
		<PositionName ticker={h.ticker} {name} side={h.side} controls={id} bind:open />
	</Table.Cell>
	<Table.Cell class="text-right tabular-nums">{formatPct(h.weight)}</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums lg:table-cell">
		{formatNumber(h.shares)}
	</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums lg:table-cell">
		{formatPrice(h.avgCost)}
	</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums lg:table-cell">
		{#if h.stale}
			<Badge variant="warning" title="No price since {formatDate(h.lastPriceDate)}">
				{formatPrice(h.lastClose)}
			</Badge>
		{:else}
			{formatPrice(h.lastClose)}
		{/if}
	</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums sm:table-cell">
		{formatMoney(h.marketValue)}
	</Table.Cell>
	<Table.Cell class="hidden text-right sm:table-cell">
		<SignedValue value={h.unrealizedPnl} kind="money" />
	</Table.Cell>
	<Table.Cell class="text-right max-sm:pr-0"><SignedValue value={h.unrealizedPct} /></Table.Cell>
	<Table.Cell class="hidden text-right max-lg:pr-0 sm:table-cell">
		{#if h.excess !== null}<SignedValue value={h.excess} />{/if}
	</Table.Cell>
	<Table.Cell class="hidden pr-0 text-right tabular-nums lg:table-cell">
		{formatDate(h.openedOn)}
	</Table.Cell>
</Table.Row>
{#if open}
	<PositionDetails {id} colspan={10} thesis={h.thesis} exit={h.exit}>
		{formatNumber(h.shares)} shares since {formatDate(h.openedOn)}, average cost
		{formatPrice(h.avgCost)}, last close {formatPrice(h.lastClose)}{h.stale
			? ` on ${formatDate(h.lastPriceDate)}`
			: ''}{#if h.excess !== null}<span class="sm:hidden">
				, <SignedValue value={h.excess} /> against the S&amp;P 500
			</span>{/if}
	</PositionDetails>
{/if}
