<script lang="ts">
	import './layout.css';
	import { ModeWatcher } from 'mode-watcher';
	import favicon from '#lib/assets/favicon.svg';
	import AppHeader from '#lib/components/app-header.svelte';

	let { data, children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>AI Portfolios</title>
</svelte:head>

<ModeWatcher />
{#if data.user}
	<a
		href="#main"
		class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-md focus:bg-popover focus:p-3"
	>
		Skip to content
	</a>
	<AppHeader user={data.user} />
	<main id="main" class="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-8">
		{@render children()}
	</main>
{:else}
	<main>{@render children()}</main>
{/if}
