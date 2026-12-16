<script lang="ts">
	import { enhance } from '$app/forms';
	import CopyField from '#lib/components/copy-field.svelte';
	import MarketDataForm from '#lib/components/market-data-form.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatDateTime } from '#lib/format.js';

	let { data } = $props();
</script>

<svelte:head><title>Settings · AI Portfolios</title></svelte:head>

<div class="flex flex-col gap-10">
	<h1 class="text-2xl font-semibold">Settings</h1>

	<section class="flex flex-col gap-4" aria-labelledby="market-data">
		<div class="flex flex-col gap-1">
			<h2 id="market-data" class="text-lg font-semibold">Market data</h2>
			<p class="max-w-prose text-sm text-muted-foreground">
				Prices, splits, dividends, and the ticker list come from Massive. On Basic, requests are
				paced to the free limit and the AI sizes positions from the latest close.
			</p>
		</div>
		<MarketDataForm data={data.form} />
	</section>

	<section class="flex flex-col gap-4" aria-labelledby="mcp">
		<div class="flex flex-col gap-1">
			<h2 id="mcp" class="text-lg font-semibold">MCP server</h2>
			<p class="max-w-prose text-sm text-muted-foreground">
				Add this URL as a remote MCP server (Streamable HTTP) in your AI agent. It opens a browser
				window where you sign in with Pocket ID and approve its access. No API key is needed.
			</p>
		</div>
		<CopyField value={data.mcpUrl} label="MCP URL" />
	</section>

	<section class="flex flex-col gap-4" aria-labelledby="apps">
		<div class="flex flex-col gap-1">
			<h2 id="apps" class="text-lg font-semibold">Connected apps</h2>
			<p class="max-w-prose text-sm text-muted-foreground">
				Revoking stops the app from refreshing its access; any token it already holds expires within
				15 minutes.
			</p>
		</div>
		{#if data.apps.length === 0}
			<p class="text-sm text-muted-foreground">No apps have been authorized yet.</p>
		{:else}
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>App</Table.Head>
						<Table.Head>Access</Table.Head>
						<Table.Head>Authorized</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.apps as app (app.clientId)}
						<Table.Row>
							<Table.Cell class="max-w-56">
								<span class="block truncate font-medium">{app.name}</span>
								{#if app.uri}
									<span class="block truncate text-xs text-muted-foreground">{app.uri}</span>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-sm">{app.scopes.join(', ')}</Table.Cell>
							<Table.Cell>{formatDateTime(app.grantedAt)}</Table.Cell>
							<Table.Cell class="text-right">
								<AlertDialog.Root>
									<AlertDialog.Trigger
										class={buttonVariants({ variant: 'destructive', size: 'sm' })}
									>
										Revoke
									</AlertDialog.Trigger>
									<AlertDialog.Content>
										<AlertDialog.Header>
											<AlertDialog.Title>Revoke {app.name}?</AlertDialog.Title>
											<AlertDialog.Description>
												It will need your approval again to use the MCP server.
											</AlertDialog.Description>
										</AlertDialog.Header>
										<AlertDialog.Footer>
											<AlertDialog.Cancel>Keep access</AlertDialog.Cancel>
											<form method="POST" action="?/revoke" use:enhance>
												<input type="hidden" name="clientId" value={app.clientId} />
												<AlertDialog.Action
													type="submit"
													class={buttonVariants({ variant: 'destructive' })}
												>
													Revoke
												</AlertDialog.Action>
											</form>
										</AlertDialog.Footer>
									</AlertDialog.Content>
								</AlertDialog.Root>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		{/if}
	</section>
</div>
