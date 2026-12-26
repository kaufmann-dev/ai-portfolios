<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { ResolvedPathname } from '$app/types';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Form from '#lib/components/ui/form/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { EFFORTS, MODELS } from '#lib/models.js';
	import { portfolioSchema, type Cadence } from '#lib/schemas.js';

	let {
		data,
		strategies,
		title,
		submitLabel,
		cancelHref,
		existing = false
	}: {
		data: SuperValidated<Infer<typeof portfolioSchema>>;
		strategies: { id: number; name: string; cadence: Cadence }[];
		title: string;
		submitLabel: string;
		cancelHref: ResolvedPathname;
		existing?: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	const form = superForm(data, { validators: zod4Client(portfolioSchema), resetForm: false });
	const { form: formData, enhance, submitting } = form;
	const strategy = $derived(strategies.find((s) => s.id === $formData.strategyId));

	/** A new portfolio is called like its strategy until the owner enters another name. */
	function choose(id: number) {
		if (!existing && (!$formData.name || $formData.name === strategy?.name)) {
			$formData.name = strategies.find((s) => s.id === id)?.name ?? '';
		}
		$formData.strategyId = id;
	}
</script>

<form
	method="POST"
	action={existing ? '?/save' : undefined}
	{@attach fromAction(enhance)}
	class="flex max-w-160 flex-col gap-6 rounded-xl bg-card p-6"
>
	<h1 class="text-lg font-semibold">{title}</h1>
	<Form.Field {form} name="strategyId">
		<Form.Control>
			{#snippet children({ props })}
				<Form.Label>Strategy</Form.Label>
				<NativeSelect.Root
					{...props}
					bind:value={() => $formData.strategyId, choose}
					class="w-full"
				>
					{#if !strategy}<NativeSelect.Option value={0} disabled>
							Choose one
						</NativeSelect.Option>{/if}
					{#each strategies as s (s.id)}
						<NativeSelect.Option value={s.id}>{s.name}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
			{/snippet}
		</Form.Control>
		{#if strategy}
			<Form.Description>Claude reviews the portfolio {strategy.cadence}.</Form.Description>
		{/if}
		<Form.FieldErrors />
	</Form.Field>
	<Form.Field {form} name="name">
		<Form.Control>
			{#snippet children({ props })}
				<Form.Label>Name</Form.Label>
				<Input {...props} bind:value={$formData.name} autocomplete="off" />
			{/snippet}
		</Form.Control>
		<Form.FieldErrors />
	</Form.Field>
	<Form.Field {form} name="size">
		<Form.Control>
			{#snippet children({ props })}
				<Form.Label>Size</Form.Label>
				<InputGroup.Root>
					<InputGroup.Addon>$</InputGroup.Addon>
					<InputGroup.Input
						{...props}
						type="number"
						inputmode="numeric"
						bind:value={$formData.size}
					/>
				</InputGroup.Root>
			{/snippet}
		</Form.Control>
		<Form.Description>
			{existing ? 'A change applies from the next review on.' : 'The amount Claude invests.'}
		</Form.Description>
		<Form.FieldErrors />
	</Form.Field>
	<div class="grid gap-6 sm:grid-cols-2">
		<Form.Field {form} name="model">
			<Form.Control>
				{#snippet children({ props })}
					<Form.Label>Model</Form.Label>
					<NativeSelect.Root {...props} bind:value={$formData.model} class="w-full">
						{#each MODELS as model (model.id)}
							<NativeSelect.Option value={model.id}>{model.name}</NativeSelect.Option>
						{/each}
					</NativeSelect.Root>
				{/snippet}
			</Form.Control>
			<Form.FieldErrors />
		</Form.Field>
		<Form.Field {form} name="effort">
			<Form.Control>
				{#snippet children({ props })}
					<Form.Label>Reasoning</Form.Label>
					<NativeSelect.Root {...props} bind:value={$formData.effort} class="w-full">
						{#each EFFORTS as effort (effort.id)}
							<NativeSelect.Option value={effort.id}>{effort.name}</NativeSelect.Option>
						{/each}
					</NativeSelect.Root>
				{/snippet}
			</Form.Control>
			<Form.Description>More takes longer and uses more of your Claude plan.</Form.Description>
			<Form.FieldErrors />
		</Form.Field>
	</div>
	<Form.Field {form} name="notes">
		<Form.Control>
			{#snippet children({ props })}
				<Form.Label>Notes</Form.Label>
				<Textarea {...props} bind:value={$formData.notes} />
			{/snippet}
		</Form.Control>
		<Form.Description>Optional. What Claude should know beyond the strategy.</Form.Description>
		<Form.FieldErrors />
	</Form.Field>
	{#if existing}
		<Form.Field {form} name="active" class="flex items-center justify-between gap-4 space-y-0">
			<Form.Control>
				{#snippet children({ props })}
					<div class="flex flex-col gap-1">
						<Form.Label>Scheduled reviews</Form.Label>
						<Form.Description>
							When off, Claude only reviews the portfolio if you ask.
						</Form.Description>
					</div>
					<Switch {...props} bind:checked={$formData.active} />
				{/snippet}
			</Form.Control>
		</Form.Field>
	{/if}
	<div class="flex justify-end gap-2">
		<Button href={cancelHref} variant="secondary">Cancel</Button>
		<Form.Button disabled={$submitting}>{submitLabel}</Form.Button>
	</div>
</form>
