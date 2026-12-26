<script lang="ts">
	import { onMount } from 'svelte';
	import { refreshAll } from '$app/navigation';

	/** Loads the page's data again every few seconds while something on it is about to change. */
	let { seconds }: { seconds: number } = $props();

	onMount(() => {
		const timer = setInterval(() => {
			if (document.visibilityState === 'visible') void refreshAll();
		}, seconds * 1000);
		return () => clearInterval(timer);
	});
</script>
