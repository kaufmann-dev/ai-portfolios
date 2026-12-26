<script lang="ts">
	import SignedValue from '#lib/components/signed-value.svelte';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatDate, formatPrice } from '#lib/format.js';
	import type { ClosedPositionView } from '#lib/server/services/portfolios.js';
	import PositionDetails from './position-details.svelte';
	import PositionName from './position-name.svelte';

	let { position: p, name }: { position: ClosedPositionView; name: string | undefined } = $props();

	const id = $props.id();
	let open = $state(false);
</script>

<Table.Row>
	<Table.Cell class="w-full max-w-0 pl-0">
		<PositionName ticker={p.ticker} {name} side={p.side} controls={id} bind:open />
	</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums lg:table-cell">
		{formatDate(p.openedOn)}
	</Table.Cell>
	<Table.Cell class="text-right tabular-nums">{formatDate(p.closedOn)}</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums lg:table-cell">
		{formatPrice(p.avgCost)}
	</Table.Cell>
	<Table.Cell class="hidden text-right tabular-nums lg:table-cell">
		{formatPrice(p.exitPrice)}
	</Table.Cell>
	<Table.Cell class="hidden text-right sm:table-cell">
		<SignedValue value={p.realizedPnl} kind="money" />
	</Table.Cell>
	<Table.Cell class="text-right max-sm:pr-0"><SignedValue value={p.realizedPct} /></Table.Cell>
	<Table.Cell class="hidden pr-0 text-right sm:table-cell">
		{#if p.excess !== null}<SignedValue value={p.excess} />{/if}
	</Table.Cell>
</Table.Row>
{#if open}
	<PositionDetails {id} colspan={8} thesis={p.thesis} exit={p.exit}>
		Opened {formatDate(p.openedOn)}, average cost {formatPrice(p.avgCost)}, exit price
		{formatPrice(p.exitPrice)}{#if p.excess !== null}<span class="sm:hidden">
				, <SignedValue value={p.excess} /> against the S&amp;P 500
			</span>{/if}
	</PositionDetails>
{/if}
