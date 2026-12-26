<script lang="ts">
	import { formatSignedMoney, formatSignedPct, toneClass } from '#lib/format.js';

	let { value, kind = 'pct' }: { value: number; kind?: 'pct' | 'money' } = $props();
</script>

<span class={['tabular-nums', toneClass(value)]}>
	{kind === 'pct' ? formatSignedPct(value) : formatSignedMoney(value)}
</span>
