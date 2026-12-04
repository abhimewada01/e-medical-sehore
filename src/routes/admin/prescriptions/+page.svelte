<script lang="ts">
	import type { ActionData, PageData } from './$types';
	import { enhance } from '$app/forms';
	import { AlertCircle, CheckCircle, Clock3, Eye, FileText, MapPin, MessageCircle, XCircle } from 'lucide-svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let verifyingId = $state<string | null>(null);
	let notesBySlip = $state<Record<string, string>>({});
	let filter = $state<'all' | 'open' | 'reviewed'>('all');

	const openCount = $derived(data.prescriptions.filter((rx) => rx.status === 'PENDING_VERIFICATION' || rx.status === 'CLARIFICATION_REQUESTED').length);
	const visibleSlips = $derived(data.prescriptions.filter((rx) => {
		if (filter === 'open') return rx.status === 'PENDING_VERIFICATION' || rx.status === 'CLARIFICATION_REQUESTED';
		if (filter === 'reviewed') return rx.status === 'APPROVED' || rx.status === 'REJECTED';
		return true;
	}));

	const statusClass: Record<string, string> = {
		PENDING_VERIFICATION: 'pending',
		APPROVED: 'approved',
		REJECTED: 'rejected',
		CLARIFICATION_REQUESTED: 'clarification'
	};

	const statusLabels: Record<string, string> = {
		PENDING_VERIFICATION: 'Needs review',
		CLARIFICATION_REQUESTED: 'Needs clarification',
		APPROVED: 'Approved',
		REJECTED: 'Rejected'
	};

	function statusLabel(status: string) {
		return statusLabels[status] ?? status.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
	}

	function formatDateTime(value: string | Date) {
		return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
	}

	function timeAgo(value: string | Date) {
		const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
		if (minutes < 1) return 'just now';
		if (minutes < 60) return `${minutes}m ago`;
		const hours = Math.floor(minutes / 60);
		if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
		return `${Math.floor(hours / 24)}d ago`;
	}

	function focusReview(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
		node.querySelector('textarea')?.focus({ preventScroll: true });
	}
</script>

<svelte:head>
	<title>Slip Review Queue – Admin</title>
</svelte:head>

<div class="slips-admin">
	<header class="page-heading">
		<div>
			<span class="eyebrow">PHARMACY REVIEW QUEUE</span>
			<h1>Slip review queue</h1>
			<p>New slips arrive here instantly. Slips needing action are shown first — please review within 1 hour.</p>
		</div>
		<div class="queue-badge">
			{openCount} needing action
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner" role="alert">{form.error}</div>
	{/if}

	<div class="queue-filters" role="group" aria-label="Filter slips">
		<button type="button" class:active={filter === 'all'} onclick={() => filter = 'all'}>All slips <span>{data.prescriptions.length}</span></button>
		<button type="button" class:active={filter === 'open'} onclick={() => filter = 'open'}>Needs action <span>{openCount}</span></button>
		<button type="button" class:active={filter === 'reviewed'} onclick={() => filter = 'reviewed'}>Reviewed</button>
	</div>
	{#if data.hasMore}<p class="queue-note">Showing the {data.showingCount} most urgent slips. Older reviewed slips are not listed here.</p>{/if}

	<div class="slip-list">
		{#each visibleSlips as rx}
			<article class="slip-card">
				<div class="slip-top">
					<div class="slip-identity">
						<span class="file-icon"><FileText size={19} /></span>
						<div>
							<div class="title-line">
								<strong>Slip #{rx.slipNumber}</strong>
								<span class="status {statusClass[rx.status] ?? 'pending'}">{statusLabel(rx.status)}</span>
								{#if rx.isOverdue}<span class="overdue"><AlertCircle size={12} /> Overdue</span>{/if}
							</div>
							<span class="file-name">{rx.originalFilename}</span>
						</div>
					</div>
					<div class="slip-actions">
						<a href={`/api/prescriptions/${rx.id}`} target="_blank" rel="noreferrer" aria-label="View slip #{rx.slipNumber} (opens in a new tab)" title="Opens in a new tab"><Eye size={15} /> View slip</a>
						{#if rx.status === 'PENDING_VERIFICATION' || rx.status === 'CLARIFICATION_REQUESTED'}
							<button type="button" onclick={() => verifyingId = verifyingId === rx.id ? null : rx.id}>
								<MessageCircle size={15} /> {verifyingId === rx.id ? 'Close review' : 'Review slip'}
							</button>
						{/if}
					</div>
				</div>

				<div class="detail-grid">
					<div class="detail">
						<small>Customer</small>
						<strong>{rx.customerName}</strong>
						<span>{rx.customerEmail}</span>
						<span>{rx.customerPhone}</span>
					</div>
					<div class="detail">
						<small>Upload &amp; review window</small>
						<strong>{timeAgo(rx.createdAt)}</strong>
						<span>{formatDateTime(rx.createdAt)}</span>
						<span class:late={rx.isOverdue}>Due by {formatDateTime(rx.reviewDueAt)}</span>
						{#if rx.verifiedAt}<span>Reviewed {formatDateTime(rx.verifiedAt)}</span>{/if}
					</div>
					<div class="detail">
						<small><MapPin size={12} /> Delivery details</small>
						<strong>{rx.deliveryLocation}</strong>
						<span>{rx.deliveryAddress}</span>
						{#if rx.orderId}
							<a href="/admin/orders/{rx.orderId}">Open linked order →</a>
						{:else}
							<span>Waiting for checkout — not used in an order yet</span>
						{/if}
					</div>
				</div>

				{#if rx.pharmacistNotes}
					<p class="note">Pharmacist note: {rx.pharmacistNotes}</p>
				{/if}
				{#if rx.rejectionReason}
					<p class="reason">Reason: {rx.rejectionReason}</p>
				{/if}

				{#if verifyingId === rx.id}
					<form method="post" action="?/verify" class="review-form" use:focusReview use:enhance={() => {
						return async ({ result, update }) => {
							if (result.type === 'success') verifyingId = null;
							await update();
						};
					}}>
						<input type="hidden" name="prescriptionId" value={rx.id} />
						<label for="notes-{rx.id}">Note for the customer · slip #{rx.slipNumber}</label>
						<textarea id="notes-{rx.id}" name="notes" bind:value={notesBySlip[rx.id]} rows="3" placeholder="Approve: add any helpful note. Reject or clarify: explain what is missing or unclear."></textarea>
						<p class="form-hint">A note is required when rejecting or asking for clarification so the customer knows what to do next.</p>
						{#if form?.error}<p class="form-error" role="alert">{form.error}</p>{/if}
						<div class="review-actions">
							<button type="submit" name="action" value="approve" class="approve"><CheckCircle size={16} /> Approve</button>
							<button type="submit" name="action" value="clarify" class="clarify" disabled={!notesBySlip[rx.id]?.trim()} title="Add a note before asking for clarification"><MessageCircle size={16} /> Ask for clarification</button>
							<button type="submit" name="action" value="reject" class="reject" disabled={!notesBySlip[rx.id]?.trim()} title="Add a note before rejecting"><XCircle size={16} /> Reject</button>
							<button type="button" class="cancel" onclick={() => verifyingId = null}>Cancel</button>
						</div>
					</form>
				{/if}
			</article>
		{:else}
			<div class="empty-state"><FileText size={36} /><strong>{filter === 'all' ? 'No slips uploaded yet' : 'No slips in this view'}</strong><span>{filter === 'all' ? 'Slips uploaded by customers will appear here as soon as they are submitted.' : 'Try another filter to see more slips.'}</span></div>
		{/each}
	</div>
</div>

<style>
	.slips-admin { max-width: 1080px; margin: 0 auto; padding: 28px 20px 40px; }
	.page-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 20px; }
	.eyebrow { display: block; margin-bottom: 7px; color: var(--color-brand); font-size: 10px; font-weight: 750; letter-spacing: 0.14em; }
	.page-heading h1 { margin: 0; color: var(--color-ink); font-size: 25px; letter-spacing: -0.03em; }
	.page-heading p { margin: 6px 0 0; color: var(--color-ink-soft); font-size: 12px; }
	.queue-badge { flex: none; border: 1px solid color-mix(in srgb, var(--color-warn) 35%, var(--color-line)); border-radius: 999px; background: color-mix(in srgb, var(--color-warn) 12%, var(--color-surface)); color: var(--color-warn); padding: 7px 13px; font-size: 11px; font-weight: 700; }
	.error-banner { margin-bottom: 16px; border: 1px solid color-mix(in srgb, var(--color-danger) 35%, transparent); border-radius: 11px; background: color-mix(in srgb, var(--color-danger) 12%, transparent); color: var(--color-danger); padding: 12px 14px; font-size: 12px; }
	.queue-filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
	.queue-filters button { display: inline-flex; align-items: center; gap: 7px; min-height: 38px; border: 1px solid var(--color-line-strong); border-radius: 999px; background: var(--color-surface); color: var(--color-ink-soft); padding: 0 14px; font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
	.queue-filters button span { border-radius: 999px; background: var(--color-surface-sunken); padding: 2px 7px; font-size: 10px; }
	.queue-filters button.active { border-color: var(--color-brand-deep); background: var(--color-purple-50); color: var(--color-brand); }
	.queue-note { margin: 0 0 12px; color: var(--color-ink-faint); font-size: 11px; }
	.slip-list { display: grid; gap: 14px; }
	.slip-card { border: 1px solid var(--color-line); border-radius: 16px; background: var(--color-surface); padding: 17px; }
	.slip-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
	.slip-identity { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
	.file-icon { width: 38px; height: 38px; flex: none; display: grid; place-items: center; border-radius: 10px; background: var(--color-purple-100); color: var(--color-brand); }
	.title-line { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
	.title-line strong { color: var(--color-ink); font-size: 14px; }
	.file-name { display: block; margin-top: 4px; color: var(--color-ink-faint); font-size: 11px; word-break: break-word; }
	.status, .overdue { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 750; }
	.status.pending { background: color-mix(in srgb, var(--color-warn) 15%, transparent); color: var(--color-warn); }
	.status.approved { background: color-mix(in srgb, var(--color-brand) 15%, transparent); color: var(--color-brand); }
	.status.rejected { background: color-mix(in srgb, var(--color-danger) 15%, transparent); color: var(--color-danger); }
	.status.clarification { background: color-mix(in srgb, var(--color-info) 15%, transparent); color: var(--color-info); }
	.overdue { background: color-mix(in srgb, var(--color-danger) 15%, transparent); color: var(--color-danger); }
	.slip-actions { display: flex; flex-wrap: wrap; gap: 7px; flex: none; }
	.slip-actions a, .slip-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; border: 1px solid var(--color-line-strong); border-radius: 8px; background: transparent; color: var(--color-ink-soft); padding: 0 12px; font: inherit; font-size: 12px; font-weight: 650; text-decoration: none; cursor: pointer; }
	.slip-actions a { color: var(--color-brand); }
	.slip-actions button:hover, .slip-actions a:hover { border-color: var(--color-brand); color: var(--color-brand); }
	.detail-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 15px; padding-top: 14px; border-top: 1px solid var(--color-line); }
	.detail { display: grid; align-content: start; gap: 3px; min-width: 0; color: var(--color-ink-soft); font-size: 11px; }
	.detail small { display: flex; align-items: center; gap: 4px; color: var(--color-ink-faint); font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
	.detail strong { color: var(--color-ink); font-size: 13px; }
	.detail span { word-break: break-word; }
	.detail .late { color: var(--color-danger); font-weight: 700; }
	.detail a { color: var(--color-brand); font-weight: 650; text-decoration: none; }
	.note, .reason { margin: 12px 0 0; font-size: 11px; line-height: 1.5; }
	.note { color: var(--color-info); }
	.reason { color: var(--color-danger); }
	.review-form { margin-top: 15px; padding-top: 14px; border-top: 1px solid var(--color-line); display: grid; gap: 9px; }
	.review-form label { color: var(--color-ink-soft); font-size: 12px; font-weight: 650; }
	.review-form textarea { width: 100%; border: 1px solid var(--color-line-strong); border-radius: 10px; background: var(--color-surface-sunken); color: var(--color-ink); padding: 10px 12px; font: inherit; font-size: 13px; resize: vertical; }
	.form-hint { margin: 0; color: var(--color-ink-faint); font-size: 11px; line-height: 1.5; }
	.form-error { margin: 0; color: var(--color-danger); font-size: 12px; font-weight: 650; }
	.review-actions { display: flex; flex-wrap: wrap; gap: 8px; }
	.review-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; border-radius: 8px; border: 1px solid transparent; padding: 0 14px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
	.review-actions button:disabled { opacity: 0.5; cursor: not-allowed; }
	.review-actions .approve { background: color-mix(in srgb, var(--color-brand) 16%, var(--color-surface)); border-color: color-mix(in srgb, var(--color-brand) 40%, var(--color-line)); color: var(--color-brand); }
	.review-actions .clarify { background: color-mix(in srgb, var(--color-info) 14%, var(--color-surface)); border-color: color-mix(in srgb, var(--color-info) 38%, var(--color-line)); color: var(--color-info); }
	.review-actions .reject { background: color-mix(in srgb, var(--color-danger) 12%, var(--color-surface)); border-color: color-mix(in srgb, var(--color-danger) 35%, var(--color-line)); color: var(--color-danger); }
	.review-actions .cancel { border-color: var(--color-line-strong); color: var(--color-ink-soft); }
	.empty-state { display: grid; justify-items: center; gap: 8px; border: 1px dashed var(--color-line-strong); border-radius: 14px; padding: 50px 16px; text-align: center; color: var(--color-ink-faint); font-size: 12px; }
	.empty-state strong { color: var(--color-ink); font-size: 14px; }
	.empty-state span { max-width: 360px; line-height: 1.6; }
	@media (max-width: 760px) {
		.slips-admin { padding: 20px 14px 30px; }
		.page-heading { align-items: flex-start; }
		.page-heading h1 { font-size: 21px; }
		.slip-top { flex-direction: column; }
		.slip-actions { width: 100%; }
		.detail-grid { grid-template-columns: 1fr; gap: 11px; }
		.review-actions button { flex: 1 1 auto; justify-content: center; }
	}
</style>
