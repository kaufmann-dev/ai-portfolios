<script lang="ts">
	import ConfirmButton from '#lib/components/confirm-button.svelte';
	import CopyField from '#lib/components/copy-field.svelte';
	import { formatDateTime } from '#lib/format.js';

	let { data } = $props();
</script>

<svelte:head><title>Connected apps · AI Portfolios</title></svelte:head>

<div class="flex max-w-160 flex-col gap-10">
	<div class="flex flex-col gap-3">
		<h1 class="text-xl font-semibold">Connected apps</h1>
		<p class="text-sm text-muted-foreground">
			Add this address as a custom connector in claude.ai, or as an MCP server in another AI app.
			The app can then manage strategies, portfolios, and reviews. It cannot trade.
		</p>
		<CopyField value={data.url} label="address" />
	</div>

	{#if data.apps.length}
		<ul class="flex flex-col gap-2">
			{#each data.apps as app (app.clientId)}
				<li class="flex items-center justify-between gap-4 rounded-lg bg-card p-4">
					<div class="flex min-w-0 flex-col gap-1">
						<p class="truncate text-sm font-medium">{app.name}</p>
						{#each app.access as text (text)}
							<p class="text-xs text-muted-foreground">{text}</p>
						{/each}
						<p class="text-xs text-muted-foreground">Since {formatDateTime(app.grantedAt)}</p>
					</div>
					<ConfirmButton
						label="Disconnect"
						title="Disconnect {app.name}?"
						description="It loses access within 15 minutes and needs your approval to connect again."
						action="?/disconnect"
						confirm="Disconnect"
						keep="Keep connected"
						fields={{ clientId: app.clientId }}
					/>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
			No app is connected yet.
		</p>
	{/if}
</div>
