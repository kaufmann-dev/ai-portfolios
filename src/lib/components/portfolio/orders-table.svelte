<script lang="ts">
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatPrice, formatShares, ORDER_LABELS } from '#lib/format.js';
	import type { Order } from '#lib/server/portfolio/types.js';

	let { orders, prices }: { orders: (Order & { price?: number | null })[]; prices?: boolean } =
		$props();
</script>

{#if orders.length === 0}
	<p class="text-sm text-muted-foreground">No orders: the target matches the current holdings.</p>
{:else}
	<Table.Root>
		<Table.Header>
			<Table.Row>
				<Table.Head>Action</Table.Head>
				<Table.Head>Ticker</Table.Head>
				<Table.Head class="text-right">Shares</Table.Head>
				{#if prices}
					<Table.Head class="text-right">Fill price</Table.Head>
				{/if}
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each orders as order (`${order.action}-${order.ticker}`)}
				<Table.Row>
					<Table.Cell>{ORDER_LABELS[order.action]}</Table.Cell>
					<Table.Cell class="font-medium">{order.ticker}</Table.Cell>
					<Table.Cell class="text-right tabular-nums">{formatShares(order.shares)}</Table.Cell>
					{#if prices}
						<Table.Cell class="text-right tabular-nums">
							{order.price == null ? '—' : formatPrice(order.price)}
						</Table.Cell>
					{/if}
				</Table.Row>
			{/each}
		</Table.Body>
	</Table.Root>
{/if}
