<script lang="ts">
	import type { PageData, ActionData } from './$types';
	import { enhance } from '$app/forms';
	import { MapPin, CreditCard, Truck, Upload, Coins, Loader, LocateFixed, Trash2 } from 'lucide-svelte';
	import { onMount } from 'svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	type CartItem = { qty: number; name: string; price: number; rx: boolean };
	let cart = $state<Record<string, CartItem>>({});
	let loaded = $state(false);
	let submitting = $state(false);
	let selectedAddressId = $state(data.addresses.find(a => a.isDefault)?.id ?? data.addresses[0]?.id ?? '');
	let paymentMethod = $state<'UPI_QR' | 'COD'>('UPI_QR');
	let checkoutQrDataUrl = $state('');
	let paymentProofSelected = $state(false);
	let deliveryLatitude = $state('');
	let deliveryLongitude = $state('');
	let locationError = $state('');
	let locating = $state(false);
	let fulfillmentType = $state<'DELIVERY' | 'PICKUP'>('DELIVERY');
	let redeemCoins = $state(0);
	let discreetPackaging = $state(false);
	let prescriptionId = $state(
		data.prescriptions.find((rx) => rx.status === 'APPROVED' && !rx.orderId)?.id
			?? data.prescriptions.find((rx) => rx.status === 'PENDING_VERIFICATION' && !rx.orderId)?.id
			?? ''
	);

	onMount(() => {
		const raw = localStorage.getItem('emedCart');
		cart = raw ? JSON.parse(raw) : {};
		loaded = true;
	});

	const items = $derived(Object.entries(cart).map(([id, i]) => ({ id, ...i })));
	const totalUnits = $derived(items.reduce((sum, item) => sum + item.qty, 0));
	const hasRxItems = $derived(items.some(i => i.rx));
	const hasSampleItems = $derived(items.some(i => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(i.id)));
	const subtotal = $derived(items.reduce((s, i) => s + i.price * i.qty, 0));
	const deliveryFee = $derived(fulfillmentType === 'DELIVERY' && subtotal < 500 ? 40 : 0);
	const coinValueRupees = $derived(data.coinSettings?.value ?? 0.1);
	const maxCoinsCanRedeem = $derived(Math.min(
		redeemCoins,
		data.wallet?.balanceCoins ?? 0,
		data.coinSettings?.maxPerOrder ?? 50,
		Math.floor(subtotal / coinValueRupees)
	));
	const loyaltyDiscount = $derived(maxCoinsCanRedeem * coinValueRupees);
	const grandTotal = $derived(Math.max(0, subtotal + deliveryFee - loyaltyDiscount));
	const upiPaymentUri = $derived(`upi://pay?pa=${encodeURIComponent(data.upiVpa)}&pn=${encodeURIComponent(data.upiPayeeName)}&am=${encodeURIComponent(grandTotal.toFixed(2))}&cu=INR&tn=${encodeURIComponent('E-Medical order payment')}`);
	$effect(() => {
		const uri = upiPaymentUri;
		if (!loaded || paymentMethod !== 'UPI_QR' || !uri) { checkoutQrDataUrl = ''; return; }
		let active = true;
		import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(uri, { width: 220, margin: 1 }))
			.then((image) => { if (active) checkoutQrDataUrl = image; })
			.catch(() => { if (active) checkoutQrDataUrl = ''; });
		return () => { active = false; };
	});
	const mapUrl = $derived(deliveryLatitude && deliveryLongitude ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(deliveryLatitude)}&mlon=${encodeURIComponent(deliveryLongitude)}#map=17/${encodeURIComponent(deliveryLatitude)}/${encodeURIComponent(deliveryLongitude)}` : '');
	function useCurrentLocation() {
		locationError = '';
		if (!navigator.geolocation) { locationError = 'Location is not supported by this browser.'; return; }
		locating = true;
		navigator.geolocation.getCurrentPosition(({ coords }) => {
			deliveryLatitude = coords.latitude.toFixed(6);
			deliveryLongitude = coords.longitude.toFixed(6);
			locating = false;
		}, () => { locationError = 'Could not get your location. Allow location access and try again.'; locating = false; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
	}
	const blockingReason = $derived(
		hasSampleItems ? 'Remove the sample medicine from your cart to place this order.'
			: hasRxItems && !prescriptionId ? 'Choose a prescription slip to continue.'
				: fulfillmentType === 'DELIVERY' && !selectedAddressId ? 'Add or choose a delivery address to continue.'
		: paymentMethod === 'UPI_QR' && !paymentProofSelected ? 'Attach your UPI payment screenshot before submitting.'
					: ''
	);

	function saveCart(nextCart: Record<string, CartItem>) {
		cart = nextCart;
		localStorage.setItem('emedCart', JSON.stringify(nextCart));
		window.dispatchEvent(new CustomEvent('cart-updated', { detail: nextCart }));
	}

	function removeCartItem(id: string) {
		const nextCart = { ...cart };
		delete nextCart[id];
		saveCart(nextCart);
	}

	function changeCartItemQuantity(id: string, quantity: number) {
		if (quantity < 1) {
			removeCartItem(id);
			return;
		}
		saveCart({ ...cart, [id]: { ...cart[id], qty: quantity } });
	}
</script>

<svelte:head>
	<title>Checkout – E-Medical Sehore</title>
</svelte:head>

<div class="checkout-page">
	<h1 class="page-title">Checkout</h1>

	{#if !loaded}
		<div class="state-message">Loading…</div>
	{:else if items.length === 0}
		<div class="state-message">
			<p>Your cart is empty.</p>
			<a href="/shop">Go to Shop</a>
		</div>
	{:else}
		<form method="post" action="?/placeOrder" enctype="multipart/form-data" use:enhance={() => {
			submitting = true;
			return async ({ update }) => { submitting = false; await update(); };
		}}>
			<input type="hidden" name="cartJson" value={JSON.stringify(cart)} />
			<input type="hidden" name="paymentMethod" bind:value={paymentMethod} />
			<input type="hidden" name="fulfillmentType" bind:value={fulfillmentType} />
			<input type="hidden" name="redeemCoins" value={redeemCoins} />
			<input type="hidden" name="deliveryLatitude" value={deliveryLatitude} />
			<input type="hidden" name="deliveryLongitude" value={deliveryLongitude} />

			{#if form?.error}
				<div class="alert alert-error" role="alert">
					{typeof form.error === 'string' ? form.error : 'Please check your order details and try again.'}
				</div>
			{/if}
			{#if hasSampleItems}
				<div class="alert alert-warn">
					<strong>This sample medicine cannot be ordered yet.</strong>
					<p>It is a preview listing and is not connected to live pharmacy stock. Remove it from your cart and choose an available medicine to continue.</p>
					<a href="/cart">Review your cart</a>
				</div>
			{/if}

			<div class="checkout-grid">
				<div class="checkout-main">
					<!-- Fulfillment choice -->
					<section class="panel">
						<h2>How would you like to get your order?</h2>
						<div class="choice-grid">
							<button type="button" aria-pressed={fulfillmentType === 'DELIVERY'} onclick={() => fulfillmentType = 'DELIVERY'} class="choice {fulfillmentType === 'DELIVERY' ? 'selected' : ''}">
								<span class="choice-title"><Truck size={17} /> Home delivery</span>
								<span class="choice-copy">Delivered to your saved address in Sehore.</span>
							</button>
							<button type="button" aria-pressed={fulfillmentType === 'PICKUP'} onclick={() => fulfillmentType = 'PICKUP'} class="choice {fulfillmentType === 'PICKUP' ? 'selected' : ''}">
								<span class="choice-title"><MapPin size={17} /> Pick up at the medical store</span>
								<span class="choice-copy">Show your pickup token at the counter.</span>
							</button>
						</div>
					</section>

					<!-- Address -->
					{#if fulfillmentType === 'DELIVERY'}
						<section class="panel">
							<h2 class="with-icon"><MapPin size={18} /> Delivery address</h2>
							{#if data.addresses.length === 0}
								<div class="empty-address">
									<MapPin size={22} />
									<p class="empty-title">Add a delivery address to continue</p>
									<p>Your order needs a saved address in Sehore.</p>
									<a href="/customer/profile/addresses/new">Add delivery address</a>
								</div>
							{:else}
								<div class="address-list">
									{#each data.addresses as addr}
										<label class="address-card {selectedAddressId === addr.id ? 'selected' : ''}">
											<input type="radio" name="addressId" value={addr.id} bind:group={selectedAddressId} class="radio" />
											<span class="address-body">
												<span class="address-row">
													<strong>{addr.recipientName}</strong>
													{#if addr.isDefault}<span class="default-badge">Default</span>{/if}
												</span>
												<span class="address-line">{addr.addressLine1}{addr.addressLine2 ? ', ' + addr.addressLine2 : ''}</span>
												{#if addr.landmark}<span class="address-line">{addr.landmark}</span>{/if}
												<span class="address-line">{addr.city}</span>
												<span class="address-line">{addr.phone}</span>
											</span>
										</label>
									{/each}
								</div>
								<a href="/customer/profile/addresses/new" class="add-link">+ Add another address</a>
							{/if}
							<div class="location-picker">
								<strong><MapPin size={16} /> Pin the delivery location</strong>
								<p>Share your current location so the delivery person can find the address. You can adjust the coordinates if needed.</p>
								<button type="button" class="location-button" onclick={useCurrentLocation} disabled={locating}>
									<LocateFixed size={16} /> {locating ? 'Getting location…' : deliveryLatitude ? 'Update my location' : 'Use my current location'}
								</button>
								{#if deliveryLatitude && deliveryLongitude}
									<div class="coordinate-row"><input aria-label="Delivery latitude" type="number" step="any" min="20.0" max="24.5" bind:value={deliveryLatitude} /><input aria-label="Delivery longitude" type="number" step="any" min="75.0" max="79.5" bind:value={deliveryLongitude} /></div>
									<a class="map-link" href={mapUrl} target="_blank" rel="noreferrer">View pinned location on map ↗</a>
								{/if}
								{#if locationError}<span class="location-error">{locationError}</span>{/if}
							</div>
						</section>
					{:else}
						<section class="panel info-panel">
							After the pharmacy confirms and prepares your order, show the pickup token on your order page at the medical store counter.
						</section>
					{/if}

					<!-- Slip / prescription -->
					{#if hasRxItems}
						<section class="panel slip-panel">
							<h2 class="with-icon"><Upload size={18} /> Select your slip</h2>
							<p>Your cart contains medicines that need a doctor's slip. Choose one of your uploaded slips below — an approved slip is selected automatically when available.</p>
							{#if data.prescriptions.some((rx) => !rx.orderId && (rx.status === 'PENDING_VERIFICATION' || rx.status === 'APPROVED'))}
								<label for="prescriptionIdInput">Your uploaded slip</label>
								<select id="prescriptionIdInput" name="prescriptionId" bind:value={prescriptionId} required>
									<option value="">Choose an uploaded slip</option>
									{#each data.prescriptions.filter((rx) => !rx.orderId && (rx.status === 'PENDING_VERIFICATION' || rx.status === 'APPROVED')) as rx}
										<option value={rx.id}>Slip #{rx.slipNumber} · {rx.originalFilename} · {rx.status === 'APPROVED' ? 'Approved' : 'Under review'}</option>
									{/each}
								</select>
								<p class="fine-print">A pharmacist checks every slip before dispensing. If you pick a slip that is still under review, your order stays on hold until it is approved.</p>
							{:else}
								<div class="empty-slip">
									<p>No usable slip yet. Upload one and come straight back to finish this order.</p>
									<a href="/customer/prescriptions?redirect=%2Fcheckout">Upload a slip</a>
								</div>
							{/if}
						</section>
					{/if}

					<!-- Payment Method -->
					<section class="panel">
						<h2 class="with-icon"><CreditCard size={18} /> Payment method</h2>
						<div class="payment-list">
							<label class="payment-card {paymentMethod === 'COD' ? 'selected' : ''}">
								<input type="radio" name="paymentChoice" value="COD" bind:group={paymentMethod} class="radio" />
								<span class="payment-body">
									<span class="choice-title">{fulfillmentType === 'PICKUP' ? 'Cash at the medical store' : 'Cash on delivery'}</span>
									<span class="choice-copy">{fulfillmentType === 'PICKUP' ? 'Pay when you collect the order' : 'Pay cash when medicines are delivered'}</span>
								</span>
							</label>
							<label class="payment-card {paymentMethod === 'UPI_QR' ? 'selected' : ''}">
								<input type="radio" name="paymentChoice" value="UPI_QR" bind:group={paymentMethod} class="radio" />
								<span class="payment-body">
									<span class="choice-title">Pay online by UPI QR</span>
									<span class="choice-copy">Pay from home using UPI, then attach the payment screenshot.</span>
								</span>
							</label>
						</div>
						{#if paymentMethod === 'UPI_QR'}
							<p class="fine-print"><strong>Pay from home, attach your receipt here, then submit the order.</strong> Pharmacy staff will verify it before dispatch.</p>
							<label class="proof-picker">Payment screenshot <span>Choose your UPI receipt · JPG, PNG or WebP · up to 5 MB</span><input type="file" name="paymentProof" accept="image/jpeg,image/png,image/webp" required onchange={(event) => paymentProofSelected = !!event.currentTarget.files?.length} /></label>
							{#if paymentProofSelected}<p class="proof-selected">Screenshot attached. It will be sent to the pharmacy with your order.</p>{/if}
							{#if checkoutQrDataUrl}
								<div class="checkout-upi">
									<img src={checkoutQrDataUrl} alt="Scan to pay E-Medical Sehore by UPI" width="180" height="180" />
									<div><strong>Pay ₹{grandTotal.toFixed(2)} to {data.upiPayeeName}</strong><p>UPI ID: {data.upiVpa}</p><a href={upiPaymentUri}>Open UPI app</a></div>
								</div>
							{/if}
						{/if}
					</section>

					<!-- Loyalty Coins -->
					{#if (data.wallet?.balanceCoins ?? 0) > 0}
						<section class="panel">
							<h2 class="with-icon"><Coins size={18} /> Reward coins</h2>
							<p class="panel-copy">You have <strong>{data.wallet?.balanceCoins}</strong> coins. Up to <strong>{data.coinSettings?.maxPerOrder ?? 50}</strong> can be used on one order.</p>
							<div class="coins-row">
								<input type="number" min="0" max={Math.min(data.wallet?.balanceCoins ?? 0, data.coinSettings?.maxPerOrder ?? 50)} bind:value={redeemCoins} aria-label="Coins to redeem" />
								<span>= ₹{loyaltyDiscount.toFixed(2)} discount</span>
							</div>
						</section>
					{/if}

					<!-- Discreet packaging -->
					<section class="panel">
						<label class="check-row">
							<input type="checkbox" name="discreetPackaging" bind:checked={discreetPackaging} class="checkbox" />
							<span class="check-ui">✓</span>
							<span>
								<strong>Discreet packaging</strong>
								<small>Contents will not be visible from outside the package</small>
							</span>
						</label>
					</section>
				</div>

				<!-- Summary -->
				<aside class="summary">
					<h2>Order summary <span class="summary-count">{items.length} medicine{items.length === 1 ? '' : 's'} · {totalUnits} unit{totalUnits === 1 ? '' : 's'}</span></h2>
					<div class="summary-lines">
						{#each items as item}
							<div class="summary-item">
								<div class="summary-item-info"><strong>{item.name}</strong><span>₹{item.price.toFixed(2)} each</span></div>
								<div class="summary-item-actions">
									<div class="summary-qty" aria-label={`Quantity for ${item.name}`}>
										<button type="button" aria-label={`Decrease ${item.name} quantity`} onclick={() => changeCartItemQuantity(item.id, item.qty - 1)}>−</button>
										<span>{item.qty}</span>
										<button type="button" aria-label={`Increase ${item.name} quantity`} onclick={() => changeCartItemQuantity(item.id, item.qty + 1)}>+</button>
									</div>
									<strong>₹{(item.price * item.qty).toFixed(2)}</strong>
									<button type="button" class="summary-remove" aria-label={`Remove ${item.name} from cart`} onclick={() => removeCartItem(item.id)}><Trash2 size={15} /><span>Remove</span></button>
								</div>
							</div>
						{/each}
						<div class="summary-line"><span>Subtotal</span><span>₹{subtotal.toFixed(2)}</span></div>
						<div class="summary-line divider">
							<span>Delivery</span>
							<span class="positive">{fulfillmentType === 'PICKUP' ? 'Store pickup' : deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}</span>
						</div>
						{#if loyaltyDiscount > 0}
							<div class="summary-line discount"><span>Coins discount</span><span>−₹{loyaltyDiscount.toFixed(2)}</span></div>
						{/if}
						<div class="summary-line total"><span>Total</span><span>₹{grandTotal.toFixed(2)}</span></div>
					</div>

					<button
						type="submit"
						disabled={submitting || hasSampleItems || (hasRxItems && !prescriptionId) || (fulfillmentType === 'DELIVERY' && !selectedAddressId) || (paymentMethod === 'UPI_QR' && !paymentProofSelected)}
						class="place-order"
					>
						{#if submitting}
							<Loader size={18} class="animate-spin" /> Placing order…
						{:else}
							{paymentMethod === 'COD' ? (fulfillmentType === 'PICKUP' ? 'Place pickup order' : 'Place cash-on-delivery order') : 'Submit payment & order'}
						{/if}
					</button>
					{#if blockingReason}<p class="blocked-note">{blockingReason}</p>{/if}
					<p class="terms">By placing this order you agree to our pharmacy terms.</p>
				</aside>
			</div>
		</form>
	{/if}
</div>

<style>
	.checkout-page {
		max-width: 1050px;
		margin: 0 auto;
		/* Public footer already reserves space for the mobile bottom bar. */
		padding: 30px 20px 16px;
	}
	.page-title {
		margin: 0 0 22px;
		font-size: 26px;
		letter-spacing: -0.03em;
	}
	.state-message {
		text-align: center;
		padding: 64px 0;
		color: var(--color-ink-soft);
	}
	.state-message a { color: var(--color-brand); font-weight: 650; }
	.alert {
		margin-bottom: 16px;
		padding: 13px 15px;
		border-radius: 11px;
		font-size: 13px;
		line-height: 1.5;
	}
	.alert p { margin: 5px 0; }
	.alert a { font-weight: 700; text-decoration: underline; }
	.alert-error { background: color-mix(in srgb, var(--color-danger) 12%, transparent); border: 1px solid color-mix(in srgb, var(--color-danger) 40%, transparent); color: var(--color-danger); }
	.alert-warn { background: color-mix(in srgb, var(--color-warn) 10%, transparent); border: 1px solid color-mix(in srgb, var(--color-warn) 35%, transparent); color: var(--color-warn); }
	.checkout-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 320px;
		gap: 22px;
		align-items: start;
	}
	.checkout-main { display: grid; gap: 16px; min-width: 0; }
	.panel {
		background: var(--color-surface);
		border: 1px solid var(--color-line);
		border-radius: 16px;
		padding: 20px;
	}
	.panel h2 {
		margin: 0 0 14px;
		font-size: 15px;
		letter-spacing: -0.01em;
	}
	.panel h2.with-icon { display: flex; align-items: center; gap: 9px; }
	.with-icon :global(svg) { color: var(--color-brand); }
	.panel-copy { margin: -4px 0 14px; color: var(--color-ink-soft); font-size: 13px; }
	.info-panel { color: var(--color-info); font-size: 13px; line-height: 1.6; background: color-mix(in srgb, var(--color-info) 6%, var(--color-surface)); }
	.choice-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
	.choice {
		text-align: left;
		display: grid;
		gap: 6px;
		padding: 14px;
		border: 1px solid var(--color-line-strong);
		border-radius: 11px;
		background: transparent;
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
		transition: 0.18s ease;
	}
	.choice.selected { border-color: var(--color-brand-deep); background: var(--color-purple-50); }
	.choice:hover { border-color: var(--color-brand-deep); }
	.choice-title { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; }
	.choice-title :global(svg) { color: var(--color-brand); }
	.choice-copy { color: var(--color-ink-faint); font-size: 11px; line-height: 1.5; }
	.empty-address {
		text-align: center;
		border: 1px dashed var(--color-line-strong);
		border-radius: 12px;
		padding: 22px 16px;
	}
	.empty-address > :global(svg) { color: var(--color-brand); margin: 0 auto 8px; }
	.empty-address p { margin: 3px 0; color: var(--color-ink-faint); font-size: 12px; }
	.empty-address .empty-title { color: var(--color-ink); font-weight: 700; font-size: 14px; }
	.empty-address a,
	.add-link,
	.empty-slip a {
		display: inline-block;
		margin-top: 12px;
		background: var(--color-brand-deep);
		color: var(--color-brand-ink);
		border-radius: 9px;
		padding: 9px 14px;
		font-size: 12px;
		font-weight: 700;
		text-decoration: none;
	}
	.address-list { display: grid; gap: 9px; }
	.address-card {
		display: flex;
		align-items: flex-start;
		gap: 11px;
		padding: 13px;
		border: 1px solid var(--color-line-strong);
		border-radius: 11px;
		cursor: pointer;
		transition: 0.18s ease;
	}
	.address-card.selected { border-color: var(--color-brand-deep); background: var(--color-purple-50); }
	.radio { margin-top: 3px; accent-color: var(--color-brand); flex: none; }
	.address-body { display: grid; gap: 2px; min-width: 0; }
	.address-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
	.address-row strong { color: var(--color-ink); font-size: 13px; }
	.default-badge { background: var(--color-purple-100); color: var(--color-brand); border-radius: 999px; padding: 2px 8px; font-size: 10px; font-weight: 700; }
	.address-line { color: var(--color-ink-soft); font-size: 12px; line-height: 1.45; }
	.add-link { background: transparent; border: 1px solid var(--color-line-strong); color: var(--color-brand); margin-top: 12px; }
	.slip-panel { background: color-mix(in srgb, var(--color-warn) 5%, var(--color-surface)); border-color: color-mix(in srgb, var(--color-warn) 25%, var(--color-line)); }
	.slip-panel p { margin: -4px 0 13px; color: var(--color-ink-soft); font-size: 12px; line-height: 1.6; }
	.slip-panel label { display: block; margin-bottom: 6px; color: var(--color-ink-soft); font-size: 11px; font-weight: 650; }
	select, .coins-row input {
		width: 100%;
		min-height: 44px;
		border: 1px solid var(--color-line-strong);
		border-radius: 10px;
		background: var(--color-surface-sunken);
		color: var(--color-ink);
		padding: 0 12px;
		font: inherit;
		font-size: 13px;
		outline: none;
	}
	select:focus, .coins-row input:focus { border-color: var(--color-brand-deep); }
	.fine-print { margin: 8px 0 0 !important; color: var(--color-ink-faint) !important; font-size: 11px !important; }
	.empty-slip { border: 1px dashed var(--color-line-strong); border-radius: 10px; padding: 13px; color: var(--color-ink-soft); font-size: 12px; line-height: 1.6; }
	.empty-slip p { margin: 0; }
	.empty-slip a { background: transparent; border: 1px solid var(--color-brand-deep); margin: 8px 0 0; min-height: 40px; display: inline-flex; align-items: center; }
	.payment-list { display: grid; gap: 9px; }
	.location-picker { margin-top: 14px; padding: 14px; border: 1px solid var(--color-line); background: var(--color-surface-raised); border-radius: 12px; display: grid; gap: 8px; }
	.location-picker strong { display: flex; align-items: center; gap: 7px; font-size: 13px; }
	.location-picker p { margin: 0; color: var(--color-ink-faint); font-size: 11px; line-height: 1.5; }
	.location-button, .map-link { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: fit-content; border: 1px solid var(--color-brand-deep); border-radius: 9px; background: transparent; color: var(--color-brand-deep); padding: 9px 12px; font: inherit; font-size: 12px; font-weight: 650; text-decoration: none; }
	.location-button:disabled { opacity: .6; }
	.coordinate-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.coordinate-row input { width: 100%; min-width: 0; min-height: 40px; border: 1px solid var(--color-line-strong); border-radius: 8px; padding: 8px; font: inherit; font-size: 12px; }
	.location-error { color: var(--color-danger); font-size: 11px; }
	.checkout-upi { display: flex; align-items: center; gap: 16px; margin-top: 10px; padding: 12px; border: 1px solid var(--color-line); border-radius: 12px; }
	.checkout-upi img { width: 150px; height: 150px; flex: none; }
	.checkout-upi p { margin: 5px 0; color: var(--color-ink-soft); font-size: 12px; }
	.checkout-upi a { display: inline-flex; margin-top: 5px; padding: 8px 12px; border-radius: 8px; background: #16a34a; color: white; text-decoration: none; font-size: 12px; font-weight: 700; }
	.proof-picker { display: grid; gap: 7px; margin-top: 12px; color: var(--color-ink); font-size: 12px; font-weight: 700; }
	.proof-picker span { color: var(--color-ink-faint); font-weight: 400; }
	.proof-picker input { width: 100%; min-height: 42px; border: 1px solid var(--color-line-strong); border-radius: 9px; background: var(--color-surface-raised); padding: 8px; font: inherit; font-size: 12px; }
	.proof-selected { margin: 0; color: var(--color-brand-deep); font-size: 11px; font-weight: 650; }
	.payment-card {
		display: flex;
		align-items: flex-start;
		gap: 11px;
		padding: 13px;
		border: 1px solid var(--color-line-strong);
		border-radius: 11px;
		cursor: pointer;
		transition: 0.18s ease;
	}
	.payment-card.selected { border-color: var(--color-brand-deep); background: var(--color-purple-50); }
	.payment-body { display: grid; gap: 4px; }
	.coins-row { display: flex; align-items: center; gap: 10px; }
	.coins-row input { width: 95px; flex: none; }
	.coins-row span { color: var(--color-ink-soft); font-size: 12px; }
	.check-row { display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
	.check-row strong { display: block; color: var(--color-ink); font-size: 13px; }
	.check-row small { display: block; margin-top: 3px; color: var(--color-ink-faint); font-size: 11px; }
	.checkbox { position: absolute; opacity: 0; width: 0; height: 0; }
	.check-ui { width: 22px; height: 22px; flex: none; display: grid; place-items: center; border: 1px solid var(--color-line-strong); border-radius: 6px; color: transparent; font-size: 14px; }
	.checkbox:checked + .check-ui { background: var(--color-brand-deep); border-color: var(--color-brand-deep); color: var(--color-brand-ink); }
	.checkbox:focus-visible + .check-ui { outline: 2px solid var(--color-brand); outline-offset: 2px; }
	.summary {
		position: sticky;
		top: 90px;
		background: var(--color-surface);
		border: 1px solid var(--color-line);
		border-radius: 16px;
		padding: 20px;
	}
	.summary h2 { display: grid; gap: 4px; margin: 0 0 16px; font-size: 15px; }
	.summary-count { color: var(--color-ink-faint); font-size: 11px; font-weight: 500; }
	.summary-lines { display: grid; gap: 10px; margin-bottom: 18px; }
	.summary-line { display: flex; justify-content: space-between; gap: 12px; color: var(--color-ink-soft); font-size: 12px; }
	.summary-line span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.summary-item { display: grid; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--color-line); }
	.summary-item-info { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; min-width: 0; }
	.summary-item-info strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-ink); font-size: 12px; }
	.summary-item-info span { flex: none; color: var(--color-ink-faint); font-size: 10px; }
	.summary-item-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.summary-item-actions > strong { color: var(--color-ink); font-size: 12px; }
	.summary-qty { display: inline-flex; align-items: center; border: 1px solid var(--color-line); border-radius: 8px; overflow: hidden; }
	.summary-qty button { width: 30px; height: 28px; border: 0; background: var(--color-surface); color: var(--color-brand-deep); font: inherit; font-size: 16px; cursor: pointer; }
	.summary-qty button:hover { background: var(--color-surface-raised); }
	.summary-qty span { min-width: 25px; text-align: center; color: var(--color-ink); font-size: 11px; font-weight: 700; }
	.summary-remove { display: inline-flex; align-items: center; gap: 4px; min-height: 32px; padding: 0 5px; border: 0; background: transparent; color: var(--color-danger); font: inherit; font-size: 10px; cursor: pointer; }
	.summary-remove:hover { text-decoration: underline; }
	.summary-line.divider { padding-top: 10px; border-top: 1px solid var(--color-line); }
	.summary-line .positive { color: var(--color-brand); }
	.summary-line.discount { color: var(--color-brand-bright); }
	.summary-line.total { padding-top: 12px; border-top: 1px solid var(--color-line); color: var(--color-ink); font-size: 16px; font-weight: 800; }
	.summary-line.total span:last-child { color: var(--color-brand-bright); }
	.place-order {
		width: 100%;
		min-height: 46px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border: 0;
		border-radius: 11px;
		background: var(--color-brand-deep);
		color: var(--color-brand-ink);
		font: inherit;
		font-size: 13px;
		font-weight: 750;
		cursor: pointer;
		transition: 0.18s ease;
	}
	.place-order:hover:not(:disabled) { background: #0b5f59; transform: translateY(-1px); }
	.place-order:disabled { opacity: 0.55; cursor: not-allowed; }
	.blocked-note { margin: 9px 0 0; text-align: center; color: var(--color-warn); font-size: 11px; font-weight: 650; line-height: 1.5; }
	.terms { margin: 8px 0 0; text-align: center; color: var(--color-ink-faint); font-size: 11px; }
	@media (max-width: 860px) {
		.checkout-grid { grid-template-columns: 1fr; }
		.summary { position: static; order: -1; }
	}
	@media (max-width: 560px) {
		.checkout-page { padding: 20px 14px 12px; }
		.page-title { font-size: 23px; margin-bottom: 16px; }
		.panel, .summary { padding: 16px; border-radius: 14px; }
		.choice-grid { grid-template-columns: 1fr; }
		.coins-row { flex-wrap: wrap; }
		.checkout-upi { align-items: flex-start; gap: 10px; }
		.checkout-upi img { width: 120px; height: 120px; }
	}
</style>
