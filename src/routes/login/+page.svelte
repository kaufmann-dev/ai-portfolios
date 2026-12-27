<script lang="ts">
	import { authClient } from '#lib/auth-client.js';
	import Logo from '#lib/components/logo.svelte';
	import { Button } from '#lib/components/ui/button/index.js';

	let { data } = $props();
	let pending = $state(false);
	let error = $state<string | null>(null);

	async function signIn() {
		pending = true;
		error = null;
		const result = await authClient.signIn.social({
			provider: 'pocket-id',
			callbackURL: data.returnTo,
			errorCallbackURL: `/login?error=1&returnTo=${encodeURIComponent(data.returnTo)}`
		});
		if (result.error) {
			error = result.error.message ?? 'Sign-in could not start. Try again.';
			pending = false;
		}
	}

	const problem = $derived(
		error ?? (data.failed ? 'Pocket ID did not complete the sign-in. Try again.' : null)
	);
</script>

<svelte:head><title>Sign in · AI Portfolios</title></svelte:head>

<div class="mx-auto flex min-h-svh w-full max-w-88 flex-col justify-center px-4 py-12">
	<Logo class="mb-6 size-10" />
	<h1 class="text-2xl font-semibold">AI Portfolios</h1>
	<p class="mt-2 text-sm text-muted-foreground">
		{data.connecting
			? 'Sign in to connect an app to your portfolios.'
			: 'Sign in to view and manage your portfolios.'}
	</p>
	{#if problem}
		<p role="alert" class="mt-4 text-sm text-destructive">{problem}</p>
	{/if}
	<Button class="mt-6 w-full" onclick={signIn} disabled={pending}>Sign in with Pocket ID</Button>
	<nav aria-label="Legal" class="mt-10 flex gap-4 text-xs text-muted-foreground">
		<a
			href="https://legal.kaufmann.dev/imprint?site=portfolios.kaufmann.dev"
			class="hover:text-foreground"
		>
			Imprint
		</a>
		<a
			href="https://legal.kaufmann.dev/privacy?site=portfolios.kaufmann.dev"
			class="hover:text-foreground"
		>
			Privacy
		</a>
	</nav>
</div>
