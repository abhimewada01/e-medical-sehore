<script lang="ts">
	import type { PageData, ActionData } from './$types';
	import { enhance } from '$app/forms';
	import { Upload, FileText, Eye, Copy, Loader, ShieldCheck, AlertCircle } from 'lucide-svelte';

	let { data, form }: {  data: PageData; form: ActionData  } = $props();
	let uploading = $state(false);
	let dragOver = $state(false);
	let copied = $state('');
	let uploadError = $state('');
	let fileInput: HTMLInputElement;

	const statusColors: Record<string, string> = {
		PENDING_VERIFICATION: 'pending',
		APPROVED: 'approved',
		REJECTED: 'rejected',
		CLARIFICATION_REQUESTED: 'clarification'
	};

	const statusLabels: Record<string, string> = {
		PENDING_VERIFICATION: 'Under pharmacist review',
		APPROVED: 'Approved',
		REJECTED: 'Not accepted',
		CLARIFICATION_REQUESTED: 'More information needed'
	};

	const statusHints: Record<string, string> = {
		PENDING_VERIFICATION: 'A licensed pharmacist is checking your slip — usually within 1 hour.',
		APPROVED: 'Approved. Select this slip at checkout to order your medicines.',
		REJECTED: 'This slip cannot be used. Upload a clearer, valid slip to continue.',
		CLARIFICATION_REQUESTED: 'Please upload a clearer slip showing the doctor’s details and medicines.'
	};

	const uploadTarget = $derived(data.redirectTo || form?.redirectTo || '');

	function formatTime(value: string | Date) {
		return new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
	}

	function formatSize(bytes: number) {
		return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
	}

	function acceptFile(file: File | undefined) {
		if (!file) return;
		const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
		const hasValidExtension = /\.(jpe?g|png|webp|pdf)$/i.test(file.name);
		if (!allowedTypes.includes(file.type) && !hasValidExtension) {
			uploadError = 'Please choose a JPG, PNG, WebP or PDF file.';
			return;
		}
		if (file.size > 5 * 1024 * 1024) {
			uploadError = 'This file is larger than 5MB. Please choose a smaller scan or photo.';
			return;
		}
		uploadError = '';
		if (typeof DataTransfer === 'undefined') return;
		const transfer = new DataTransfer();
		transfer.items.add(file);
		if (fileInput) fileInput.files = transfer.files;
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		dragOver = false;
		acceptFile(event.dataTransfer?.files?.[0]);
	}

	function handleSelection(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		acceptFile(input.files?.[0]);
	}

	async function copySlipNumber(slipNumber: number) {
		try {
			await navigator.clipboard.writeText(String(slipNumber));
			copied = String(slipNumber);
			setTimeout(() => (copied = ''), 2000);
		} catch {
			copied = '';
		}
	}

</script>

<svelte:head>
	<title>My Slips – E-Medical Sehore</title>
</svelte:head>

<div class="slips-page">
	<header class="page-heading">
		<h1>My Slips</h1>
		<p>Upload a doctor's slip, check its review status, and select it at checkout.</p>
	</header>

	{#if form?.success}
		<div class="success-banner">
			<strong>Slip #{form.slipNumber} uploaded successfully.</strong>
			<span>Our pharmacy team will review it within 1 hour. You can track the status below.</span>
			<div class="banner-links">
				<a href={uploadTarget || '/shop'}>{uploadTarget ? 'Continue to checkout' : 'Browse medicines'}</a>
			</div>
			{#if form.slipNumber}
				<div class="reference">
					<span>Slip number</span>
					<div>
						<code>#{form.slipNumber}</code>
						<button type="button" onclick={() => copySlipNumber(form.slipNumber!)}><Copy size={14} /> {copied === String(form.slipNumber) ? 'Copied!' : 'Copy number'}</button>
					</div>
				</div>
			{/if}
		</div>
	{/if}

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	<section class="upload-card" id="upload">
		<h2 class="with-icon"><Upload size={18} /> Upload a slip</h2>
		<form method="post" action="?/upload" enctype="multipart/form-data"
			use:enhance={() => { uploading = true; uploadError = ''; return async ({ update }) => { uploading = false; await update(); }; }}>
			{#if uploadTarget}<input type="hidden" name="redirect" value={uploadTarget} />{/if}
			<label
				class="drop-zone {dragOver ? 'dragging' : ''}"
				for="slip-file"
				ondragover={(e) => { e.preventDefault(); dragOver = true; }}
				ondragenter={(e) => { e.preventDefault(); dragOver = true; }}
				ondragleave={() => dragOver = false}
				ondrop={handleDrop}
			>
				<span class="drop-icon"><Upload size={26} /></span>
				<strong>Tap to choose a slip or drop it here</strong>
				<span>JPG, PNG, WebP or PDF · up to 5MB</span>
				<span class="browse-hint">Choose a file</span>
				<input bind:this={fileInput} id="slip-file" type="file" name="prescription" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" required aria-label="Choose a prescription slip" onchange={handleSelection} />
			</label>
			{#if uploadError || form?.error}
				<p class="field-error"><AlertCircle size={14} /> {uploadError || form?.error}</p>
			{/if}
			<p class="privacy-note"><ShieldCheck size={14} /> Only a licensed pharmacist reviews your slip. Your file stays private and is used only to verify your medicines.</p>
			<button type="submit" disabled={uploading} class="upload-btn">
				{#if uploading}<Loader size={16} class="animate-spin" /> Uploading…{:else}Upload slip{/if}
			</button>
		</form>
	</section>

	<section class="history">
		<h2>Your slips</h2>
		{#if data.prescriptions.length === 0}
			<div class="empty-state">
				<FileText size={30} />
				<strong>No slips uploaded yet</strong>
				<span>If your medicines need a doctor's slip, upload it here and our pharmacist will review it within 1 hour.</span>
				<a href="#upload">Upload your first slip</a>
			</div>
		{:else}
			<div class="slip-list">
				{#each data.prescriptions as rx}
					<article class="slip-card">
						<span class="file-icon"><FileText size={19} /></span>
						<div class="slip-info">
							<strong>Slip #{rx.slipNumber}</strong>
							<span>{rx.originalFilename}</span>
							<span>Uploaded {new Date(rx.createdAt).toLocaleString('en-IN')}</span>
							<span class="status {statusColors[rx.status] ?? 'pending'}">{statusLabels[rx.status] ?? rx.status.replace(/_/g, ' ')}</span>
							<span class="status-hint">{statusHints[rx.status] ?? ''}</span>
							{#if rx.status === 'PENDING_VERIFICATION'}
								<span class="deadline" class:late={rx.isOverdue}>
									{#if rx.isOverdue}Review is taking longer than expected — we're on it.{:else}Review usually finishes by {formatTime(rx.reviewDueAt)}.{/if}
								</span>
							{/if}
							{#if rx.status === 'APPROVED'}<span class="delivery">Delivering to {rx.deliveryLocation} · {rx.deliveryAddress}</span>{/if}
							{#if rx.pharmacistNotes}<span class="note">Pharmacist note: {rx.pharmacistNotes}</span>{/if}
							{#if rx.rejectionReason}<span class="reason">Reason: {rx.rejectionReason}</span>{/if}
							{#if rx.status === 'REJECTED' || rx.status === 'CLARIFICATION_REQUESTED'}
								<a class="retry-link" href="#upload">Upload a new slip →</a>
							{/if}
						</div>
						<div class="slip-actions">
							<button type="button" onclick={() => copySlipNumber(rx.slipNumber)}><Copy size={14} /> {copied === String(rx.slipNumber) ? 'Copied!' : 'Copy number'}</button>
							<a href={`/api/prescriptions/${rx.id}`} target="_blank" rel="noreferrer" aria-label="View slip #{rx.slipNumber} (opens in a new tab)" title="Opens in a new tab"><Eye size={14} /> View</a>
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</section>
</div>

<style>
	.slips-page {
		max-width: 760px;
		margin: 0 auto;
		/* Customer layout already reserves bottom-bar space. */
		padding: 26px 18px 8px;
	}
	.page-heading { margin-bottom: 20px; }
	.page-heading h1 { margin: 0; font-size: 24px; letter-spacing: -0.03em; }
	.page-heading p { margin: 6px 0 0; color: var(--color-ink-soft); font-size: 13px; }
	.success-banner,
	.error-banner {
		margin-bottom: 16px;
		padding: 14px 16px;
		border-radius: 12px;
		font-size: 12px;
		line-height: 1.6;
		display: grid;
		gap: 6px;
	}
	.success-banner { background: color-mix(in srgb, var(--color-brand) 9%, var(--color-surface)); border: 1px solid color-mix(in srgb, var(--color-brand) 30%, var(--color-line)); color: var(--color-ink); }
	.success-banner a { color: var(--color-brand-bright); font-weight: 750; }
	.banner-links { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 2px; }
	.banner-links a { display: inline-flex; align-items: center; min-height: 36px; padding: 0 12px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--color-brand) 35%, var(--color-line)); color: var(--color-brand); font-weight: 700; }
	.reference { margin-top: 4px; display: grid; gap: 6px; }
	.reference > span { color: var(--color-ink-faint); font-size: 11px; }
	.reference > div { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
	.reference code { background: var(--color-surface-sunken); border: 1px solid var(--color-line); border-radius: 8px; padding: 7px 9px; font-size: 11px; word-break: break-all; }
	.reference button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 36px; border: 1px solid var(--color-line-strong); border-radius: 8px; background: transparent; color: var(--color-brand); padding: 0 12px; font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
	.error-banner { background: color-mix(in srgb, var(--color-danger) 12%, transparent); border: 1px solid color-mix(in srgb, var(--color-danger) 35%, transparent); color: var(--color-danger); }
	.upload-card {
		background: var(--color-surface);
		border: 1px solid var(--color-line);
		border-radius: 16px;
		padding: 20px;
		margin-bottom: 22px;
	}
	.upload-card h2,
	.history h2 { margin: 0 0 14px; font-size: 15px; }
	.with-icon { display: flex; align-items: center; gap: 9px; }
	.with-icon :global(svg) { color: var(--color-brand); }
	.drop-zone {
		display: grid;
		justify-items: center;
		gap: 7px;
		padding: 26px 16px;
		text-align: center;
		border: 1px dashed var(--color-line-strong);
		border-radius: 13px;
		background: var(--color-surface-sunken);
		cursor: pointer;
		transition: 0.18s ease;
	}
	.drop-zone:hover, .drop-zone:focus-within { border-color: var(--color-brand); background: var(--color-purple-50); }
	.drop-zone.dragging { border-color: var(--color-brand); background: var(--color-purple-100); }
	.drop-zone.dragging strong { color: var(--color-brand); }
	.drop-icon { width: 46px; height: 46px; display: grid; place-items: center; border-radius: 13px; background: var(--color-purple-100); color: var(--color-brand); }
	.drop-zone strong { color: var(--color-ink); font-size: 14px; }
	.drop-zone > span:not(.drop-icon) { color: var(--color-ink-faint); font-size: 11px; }
	.drop-zone .browse-hint { display: inline-flex; align-items: center; min-height: 36px; margin-top: 4px; padding: 0 16px; border-radius: 9px; background: var(--color-brand-deep); color: var(--color-brand-ink); font-size: 12px; font-weight: 700; }
	.drop-zone input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.field-error { display: flex; align-items: center; gap: 6px; margin: 10px 0 0; color: var(--color-danger); font-size: 12px; font-weight: 600; }
	.field-error :global(svg) { flex: none; }
	.privacy-note { display: flex; align-items: flex-start; gap: 7px; margin: 13px 0 0; color: var(--color-ink-soft); font-size: 11px; line-height: 1.5; }
	.privacy-note :global(svg) { flex: none; color: var(--color-brand); }
	.upload-btn {
		margin-top: 14px;
		min-height: 42px;
		padding: 0 18px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border: 0;
		border-radius: 10px;
		background: var(--color-brand-deep);
		color: var(--color-brand-ink);
		font: inherit;
		font-size: 13px;
		font-weight: 750;
		cursor: pointer;
	}
	.upload-btn:hover:not(:disabled) { background: #0b5f59; }
	.upload-btn:disabled { opacity: 0.6; }
	.history { display: grid; gap: 10px; }
	.slip-list { display: grid; gap: 10px; }
	.slip-card {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 14px;
		border: 1px solid var(--color-line);
		border-radius: 13px;
		background: var(--color-surface);
	}
	.file-icon { width: 38px; height: 38px; flex: none; display: grid; place-items: center; border-radius: 10px; background: var(--color-purple-100); color: var(--color-brand); }
	.slip-info { display: grid; gap: 3px; min-width: 0; flex: 1; }
	.slip-info strong { color: var(--color-ink); font-size: 13px; word-break: break-word; }
	.slip-info > span { color: var(--color-ink-faint); font-size: 11px; }
	.status-hint { color: var(--color-ink-soft) !important; font-size: 11px !important; line-height: 1.5; }
	.deadline { color: var(--color-warn) !important; font-size: 11px !important; font-weight: 650; }
	.deadline.late { color: var(--color-danger) !important; }
	.delivery { color: var(--color-brand) !important; font-size: 11px !important; font-weight: 650; line-height: 1.5; }
	.status { width: fit-content; margin-top: 3px; border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 700; }
	.status.pending { background: color-mix(in srgb, var(--color-warn) 15%, transparent); color: var(--color-warn); }
	.status.approved { background: color-mix(in srgb, var(--color-brand) 15%, transparent); color: var(--color-brand); }
	.status.rejected { background: color-mix(in srgb, var(--color-danger) 15%, transparent); color: var(--color-danger); }
	.status.clarification { background: color-mix(in srgb, var(--color-info) 15%, transparent); color: var(--color-info); }
	.note { color: var(--color-info) !important; }
	.reason { color: var(--color-danger) !important; }
	.retry-link { color: var(--color-brand) !important; font-size: 11px !important; font-weight: 700; }
	.slip-actions { display: flex; align-items: center; gap: 7px; flex: none; }
	.slip-actions button,
	.slip-actions a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-height: 38px;
		border: 1px solid var(--color-line-strong);
		border-radius: 8px;
		background: transparent;
		color: var(--color-ink-soft);
		padding: 0 12px;
		font: inherit;
		font-size: 12px;
		text-decoration: none;
		cursor: pointer;
	}
	.slip-actions a { color: var(--color-brand); }
	.empty-state { display: grid; justify-items: center; gap: 8px; padding: 34px 16px; text-align: center; color: var(--color-ink-faint); font-size: 12px; border: 1px dashed var(--color-line-strong); border-radius: 12px; }
	.empty-state :global(svg) { color: var(--color-brand); }
	.empty-state strong { color: var(--color-ink); font-size: 14px; }
	.empty-state span { max-width: 380px; line-height: 1.6; }
	.empty-state a { display: inline-flex; align-items: center; min-height: 38px; margin-top: 4px; padding: 0 14px; border-radius: 9px; background: var(--color-brand-deep); color: var(--color-brand-ink); font-weight: 700; text-decoration: none; }
	@media (max-width: 560px) {
		/* The customer layout already reserves space for the fixed bottom nav. */
		.slips-page { padding: 20px 14px 8px; }
		.upload-card { padding: 16px; border-radius: 14px; }
		.slip-card { flex-wrap: wrap; }
		.slip-actions { width: 100%; padding-left: 50px; }
	}
</style>
