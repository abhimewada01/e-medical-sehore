<script lang="ts">
	import type { ActionData } from './$types';
	import { enhance } from '$app/forms';
	import { MapPin, ArrowLeft, Loader, Check } from 'lucide-svelte';

	let { form }: { form: ActionData } = $props();
	let loading = $state(false);
</script>

<svelte:head>
	<title>Add Address - E-Medical Sehore</title>
</svelte:head>

<div class="address-page p-4 sm:p-6 max-w-xl mx-auto">
	<a href="/checkout" class="back-link">
		<ArrowLeft size={18} /> Back to checkout
	</a>

	<div class="page-heading">
		<span class="heading-icon"><MapPin size={23} /></span>
		<div>
			<h1>Add delivery address</h1>
			<p>We deliver within Sehore. Add the place where medicines should reach you.</p>
		</div>
	</div>

	<form method="post" use:enhance={() => { loading = true; return async ({ update }) => { loading = false; await update(); }; }} class="address-card">
		<div class="field">
			<label for="recipientName">Recipient name <span>*</span></label>
			<input id="recipientName" type="text" name="recipientName" required placeholder="Full name" autocomplete="name" class="form-input" />
			{#if form?.errors?.recipientName}<p class="field-error">{form.errors.recipientName[0]}</p>{/if}
		</div>

		<div class="field">
			<label for="phone">Mobile number <span>*</span></label>
			<input id="phone" type="tel" name="phone" required inputmode="numeric" minlength="10" maxlength="15" placeholder="10-digit mobile number" autocomplete="tel" class="form-input" />
			{#if form?.errors?.phone}<p class="field-error">{form.errors.phone[0]}</p>{/if}
		</div>

		<div class="field">
			<label for="addressLine1">House / flat no., street, colony <span>*</span></label>
			<input id="addressLine1" type="text" name="addressLine1" required placeholder="Complete street address" autocomplete="address-line1" class="form-input" />
			{#if form?.errors?.addressLine1}<p class="field-error">{form.errors.addressLine1[0]}</p>{/if}
		</div>

		<div class="field">
			<label for="addressLine2">Area / sector</label>
			<input id="addressLine2" type="text" name="addressLine2" placeholder="Optional" autocomplete="address-line2" class="form-input" />
		</div>

		<div class="field">
			<label for="landmark">Nearby landmark</label>
			<input id="landmark" type="text" name="landmark" placeholder="e.g. Near Bus Stand, Civil Hospital" class="form-input" />
		</div>

		<div class="city-row">
			<div>
				<label for="city">City</label>
				<div class="static-value"><MapPin size={15} /> Sehore</div>
			</div>
			<p>Service area is fixed to Sehore, so state and PIN are handled automatically.</p>
		</div>

		<label class="default-check">
			<input type="checkbox" name="isDefault" class="checkbox" />
			<span class="check-ui"><Check size={13} /></span>
			<span>Set as default delivery address</span>
		</label>

		<div class="actions">
			<button type="submit" disabled={loading} class="primary-btn">
				{#if loading}<Loader size={18} class="animate-spin" />{:else}<Check size={18} />{/if}
				Save address
			</button>
			<a href="/checkout" class="secondary-btn">Cancel</a>
		</div>
	</form>
</div>

<style>
	/* The customer shell already reserves space for the fixed bottom bar. */
	.address-page {
		padding-bottom: 4px;
	}
	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 20px;
		color: var(--color-ink-soft);
		font-size: 13px;
		font-weight: 600;
		text-decoration: none;
	}
	.back-link:hover { color: var(--color-brand); }
	.page-heading {
		display: flex;
		align-items: flex-start;
		gap: 13px;
		margin-bottom: 20px;
	}
	.heading-icon {
		width: 42px;
		height: 42px;
		flex: none;
		display: grid;
		place-items: center;
		border-radius: 13px;
		background: var(--color-purple-100);
		color: var(--color-brand);
	}
	h1 {
		margin: 0;
		font-size: 21px;
		line-height: 1.25;
		letter-spacing: -0.02em;
	}
	.page-heading p {
		margin: 5px 0 0;
		color: var(--color-ink-soft);
		font-size: 12px;
		line-height: 1.5;
	}
	.address-card {
		background: var(--color-surface);
		border: 1px solid var(--color-line);
		border-radius: 18px;
		padding: 20px;
		display: grid;
		gap: 17px;
		box-shadow: 0 16px 38px color-mix(in srgb, var(--color-canvas) 30%, transparent);
	}
	.field label,
	.city-row label {
		display: block;
		margin-bottom: 7px;
		color: var(--color-ink-soft);
		font-size: 12px;
		font-weight: 600;
	}
	.field label span { color: var(--color-brand); }
	.form-input {
		width: 100%;
		min-height: 46px;
		border: 1px solid var(--color-line-strong);
		border-radius: 11px;
		background: var(--color-surface-sunken);
		color: var(--color-ink);
		padding: 11px 13px;
		font: inherit;
		font-size: 14px;
		outline: none;
		transition: border-color 0.18s ease, box-shadow 0.18s ease;
	}
	.form-input:focus {
		border-color: var(--color-brand-deep);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-brand) 12%, transparent);
	}
	.field-error {
		margin: 6px 0 0;
		color: var(--color-danger);
		font-size: 11px;
	}
	.city-row {
		display: grid;
		grid-template-columns: 140px 1fr;
		gap: 14px;
		align-items: center;
	}
	.static-value {
		min-height: 46px;
		display: flex;
		align-items: center;
		gap: 8px;
		border: 1px solid var(--color-line);
		border-radius: 11px;
		background: var(--color-surface-raised);
		padding: 11px 13px;
		color: var(--color-ink);
		font-size: 14px;
	}
	.static-value :global(svg) { color: var(--color-brand); }
	.city-row p {
		margin: 0;
		color: var(--color-ink-faint);
		font-size: 11px;
		line-height: 1.5;
	}
	.default-check {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--color-ink-soft);
		font-size: 13px;
		cursor: pointer;
	}
	.checkbox { position: absolute; opacity: 0; width: 0; height: 0; }
	.check-ui {
		width: 18px;
		height: 18px;
		flex: none;
		display: grid;
		place-items: center;
		border: 1px solid var(--color-line-strong);
		border-radius: 5px;
		color: transparent;
		transition: 0.18s ease;
	}
	.checkbox:checked + .check-ui {
		background: var(--color-brand-deep);
		border-color: var(--color-brand-deep);
		color: var(--color-brand-ink);
	}
	.checkbox:focus-visible + .check-ui { outline: 2px solid var(--color-brand); outline-offset: 2px; }
	.actions {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 10px;
		padding-top: 2px;
	}
	.primary-btn,
	.secondary-btn {
		min-height: 46px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border-radius: 11px;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
		text-decoration: none;
		transition: 0.18s ease;
	}
	.primary-btn {
		border: 0;
		background: var(--color-brand-deep);
		color: var(--color-brand-ink);
	}
	.primary-btn:hover { background: #0b5f59; transform: translateY(-1px); }
	.primary-btn:disabled { opacity: 0.6; cursor: wait; }
	.secondary-btn {
		border: 1px solid var(--color-line-strong);
		background: transparent;
		color: var(--color-ink-soft);
		padding: 0 18px;
	}
	.secondary-btn:hover { border-color: var(--color-brand-deep); color: var(--color-brand); }
	@media (max-width: 520px) {
		.address-card { padding: 16px; border-radius: 15px; }
		.city-row { grid-template-columns: 1fr; gap: 7px; }
		.actions { grid-template-columns: 1fr; }
		.secondary-btn { order: 2; }
	}
</style>
