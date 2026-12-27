<script lang="ts">
	import { authClient } from '#lib/auth-client.js';
	import { Button } from '#lib/components/ui/button/index.js';

	let { data } = $props();
	let pending = $state(false);
	let error = $state<string | null>(null);

	async function decide(accept: boolean) {
		pending = true;
		error = null;
		const result = await authClient.oauth2.consent({ accept });
		if (result.error || !result.data?.url) {
			error = result.error?.message ?? 'This request has expired. Start again from the app.';
			pending = false;
			return;
		}
		window.location.assign(result.data.url);
	}
</script>

<svelte:head><title>Connect {data.client} · AI Portfolios</title></svelte:head>

<div class="mx-auto flex w-full max-w-88 flex-col gap-6 pt-12">
	<div class="flex flex-col gap-2">
		<h1 class="text-2xl font-semibold wrap-anywhere">Connect {data.client}?</h1>
		<p class="text-sm wrap-anywhere text-muted-foreground">
			The access goes to {data.returnsTo}. Continue only if you started this there.
		</p>
	</div>
	<div class="flex flex-col gap-2 text-sm">
		<p class="font-medium">It will be able to:</p>
		<ul class="flex list-disc flex-col gap-1 pl-5">
			{#each data.scopes as item (item.scope)}
				<li>{item.description}</li>
			{/each}
		</ul>
		<p class="text-muted-foreground">It cannot trade.</p>
	</div>
	{#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
	<div class="flex flex-col gap-2">
		<Button onclick={() => decide(true)} disabled={pending}>Connect</Button>
		<Button variant="secondary" onclick={() => decide(false)} disabled={pending}>Cancel</Button>
	</div>
	<p class="text-xs text-muted-foreground">
		You can disconnect it at any time under Connected apps in the account menu.
	</p>
</div>
