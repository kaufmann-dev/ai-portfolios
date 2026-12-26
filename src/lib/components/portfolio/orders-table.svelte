<script lang="ts">
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney, formatNumber, formatPrice, ORDER_LABELS } from '#lib/format.js';
	import type { Order } from '#lib/server/portfolio/types.js';

	/** Orders, with their prices once they are filled. */
	let {
		orders,
		names,
		filled = false
	}: {
		orders: (Order & { price?: number | null })[];
		names: Record<string, string>;
		filled?: boolean;
	} = $props();
</script>

<Table.Root>
	<Table.Header>
		<Table.Row class="hover:bg-transparent">
			<Table.Head class="pl-0">Order</Table.Head>
			<Table.Head>Position</Table.Head>
			<Table.Head class={['text-right', !filled && 'pr-0']}>Shares</Table.Head>
			{#if filled}
				<Table.Head class="text-right">Price</Table.Head>
				<Table.Head class="hidden pr-0 text-right sm:table-cell">Amount</Table.Head>
			{/if}
		</Table.Row>
	</Table.Header>
	<Table.Body>
		{#each orders as order (`${order.action}-${order.ticker}`)}
			<Table.Row>
				<Table.Cell class="pl-0">{ORDER_LABELS[order.action]}</Table.Cell>
				<Table.Cell class="w-full max-w-0 truncate">
					<span class="font-medium">{order.ticker}</span>
					<span class="text-xs text-muted-foreground">{names[order.ticker]}</span>
				</Table.Cell>
				<Table.Cell class={['text-right tabular-nums', !filled && 'pr-0']}>
					{formatNumber(order.shares)}
				</Table.Cell>
				{#if filled}
					<Table.Cell class="text-right tabular-nums">
						{order.price ? formatPrice(order.price) : 'None'}
					</Table.Cell>
					<Table.Cell class="hidden pr-0 text-right tabular-nums sm:table-cell">
						{order.price ? formatMoney(order.price * order.shares) : ''}
					</Table.Cell>
				{/if}
			</Table.Row>
		{/each}
	</Table.Body>
</Table.Root>
