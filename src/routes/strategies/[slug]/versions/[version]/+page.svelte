<script lang="ts">
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import { formatDateTime } from '#lib/format.js';

	let { data } = $props();
	const { strategy } = $derived(data);
</script>

<svelte:head><title>{strategy.name} v{strategy.version} · AI Portfolios</title></svelte:head>

<div class="flex flex-col gap-3">
	<BackLink href={resolve('/strategies/[slug]', { slug: strategy.slug })}>{strategy.name}</BackLink>
	<div>
		<h1 class="text-xl font-semibold">{strategy.name} v{strategy.version}</h1>
		<p class="text-xs text-muted-foreground">
			Saved {formatDateTime(strategy.versionCreatedAt)}
			{strategy.version === strategy.latestVersion
				? '· current version'
				: `· replaced by v${strategy.latestVersion}`}
		</p>
	</div>
	<p class="max-w-160 rounded-lg bg-card p-4 font-mono text-sm wrap-anywhere whitespace-pre-wrap">
		{strategy.content}
	</p>
</div>
