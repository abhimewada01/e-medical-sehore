<script lang="ts">
	import type { PageData, ActionData } from './$types';
	import { enhance } from '$app/forms';
	import { ArrowLeft, Package, User, MapPin, CreditCard, Truck, FileText, CheckCircle, Copy, MessageCircle, Bell } from 'lucide-svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let { order, items, customer, prescription, delivery, deliveryAgents } = $derived(data);
	let addr = $derived(order.addressSnapshot as any);
	let tokenCopied = $state(false);
	let phoneCopied = $state(false);
	const whatsappLink = $derived.by(() => {
		if (!customer?.phone) return '';
		const digits = customer.phone.replace(/\D/g, '');
		const whatsappNumber = digits.length === 10 ? `91${digits}` : digits;
		const message = `Hello ${customer.fullName}, your E-Medical order ${order.orderNumber} is ${order.status.replace(/_/g, ' ').toLowerCase()}. Your order token is ${order.pickupToken}.`;
		return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
	});
	async function copyValue(value: string, type: 'token' | 'phone') {
		try {
			await navigator.clipboard.writeText(value);
			if (type === 'token') { tokenCopied = true; setTimeout(() => tokenCopied = false, 1600); }
			else { phoneCopied = true; setTimeout(() => phoneCopied = false, 1600); }
		} catch { /* Clipboard can be unavailable in restricted browser contexts. */ }
	}

	const ORDER_STATUSES = [
		'PENDING', 'PRESCRIPTION_REQUIRED', 'UNDER_VERIFICATION', 'APPROVED',
		'REJECTED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'PICKED_UP', 'CANCELLED', 'REFUNDED'
	];
</script>

<svelte:head>
	<title>Admin - Order {order.orderNumber}</title>
</svelte:head>

<div class="p-6 max-w-5xl">
	<div class="flex items-center gap-3 mb-6">
		<a href="/admin/orders" class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
			<ArrowLeft size={20} />
		</a>
		<div>
			<h1 class="text-2xl font-bold text-gray-800">Order {order.orderNumber}</h1>
			<p class="text-xs text-gray-500">Placed on {new Date(order.createdAt).toLocaleString('en-IN')}</p>
		</div>
	</div>

	<div class="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50 p-4">
		<div><div class="text-xs font-semibold uppercase tracking-wide text-purple-700">Unique order token</div><div class="mt-1 text-2xl font-extrabold tracking-[0.18em] text-purple-900">{order.pickupToken ?? 'Not assigned'}</div></div>
		{#if order.pickupToken}<button type="button" onclick={() => copyValue(order.pickupToken!, 'token')} class="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm font-semibold text-purple-700"><Copy size={15} /> {tokenCopied ? 'Copied' : 'Copy token'}</button>{/if}
	</div>

	{#if form?.success}
		<div class="mb-4 p-3 bg-green-50 border border-green-200 text-green-700 rounded-xl text-sm">
			{form.reminderSent ? 'In-app reminder sent to the customer.' : 'Updated successfully!'}
		</div>
	{/if}

	<div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
		<div class="lg:col-span-2 space-y-6">
			<!-- Order Items -->
			<div class="bg-white rounded-2xl border border-gray-100 p-5">
				<h2 class="font-bold text-gray-800 mb-4 flex items-center gap-2">
					<Package size={18} class="text-purple-600" /> Order Items ({items.length})
				</h2>
				<div class="divide-y divide-gray-100">
					{#each items as item}
						<div class="py-3 flex items-center justify-between">
							<div>
								<div class="font-medium text-gray-800 text-sm">{item.medicineName}</div>
								<div class="text-xs text-gray-400">Qty: {item.quantity} × ₹{Number(item.unitPrice).toFixed(2)}</div>
								{#if item.requiresPrescription}
									<span class="inline-block mt-1 text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full">Rx Required</span>
								{/if}
							</div>
							<div class="font-semibold text-purple-700">₹{Number(item.totalPrice).toFixed(2)}</div>
						</div>
					{/each}
				</div>
				<div class="mt-4 pt-4 border-t border-gray-100 space-y-1.5 text-sm">
					<div class="flex justify-between text-gray-600"><span>MRP Total</span><span>₹{Number(order.totalMrp).toFixed(2)}</span></div>
					<div class="flex justify-between text-green-600"><span>Discount</span><span>-₹{Number(order.totalDiscount).toFixed(2)}</span></div>
					{#if Number(order.loyaltyCoinsDiscount) > 0}
						<div class="flex justify-between text-purple-600"><span>Loyalty Discount ({order.loyaltyCoinsRedeemed} coins)</span><span>-₹{Number(order.loyaltyCoinsDiscount).toFixed(2)}</span></div>
					{/if}
					<div class="flex justify-between text-gray-600"><span>Delivery Fee</span><span>₹{Number(order.deliveryFee).toFixed(2)}</span></div>
					<div class="flex justify-between text-base font-bold text-gray-800 pt-2 border-t border-gray-100">
						<span>Grand Total</span><span class="text-purple-700">₹{Number(order.grandTotal).toFixed(2)}</span>
					</div>
				</div>
			</div>

			<!-- Prescription Section if attached -->
			{#if prescription}
				<div class="bg-white rounded-2xl border border-gray-100 p-5">
					<h2 class="font-bold text-gray-800 mb-3 flex items-center gap-2">
						<FileText size={18} class="text-orange-500" /> Attached Prescription
					</h2>
					<div class="flex items-center justify-between">
						<div>
							<div class="text-sm font-medium text-gray-800">{prescription.originalFilename}</div>
							<div class="text-xs text-gray-500">Status: <span class="font-semibold">{prescription.status}</span></div>
						</div>
						<a href={`/api/prescriptions/${prescription.id}`} target="_blank" rel="noreferrer" class="text-xs bg-purple-50 text-purple-700 border border-purple-200 px-3 py-1.5 rounded-lg hover:bg-purple-100 font-medium">
							View Prescription
						</a>
					</div>
				</div>
			{/if}

			<!-- Delivery Address & Customer details -->
			<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
				<div class="bg-white rounded-2xl border border-gray-100 p-5">
					<h2 class="font-bold text-gray-800 mb-3 flex items-center gap-2">
						<User size={18} class="text-blue-600" /> Customer
					</h2>
					<div class="text-sm space-y-1 text-gray-600">
						<div class="font-semibold text-gray-800">{customer?.fullName}</div>
						<div>{customer?.email}</div>
						<div>{customer?.phone ?? 'No phone provided'}</div>
						{#if customer?.phone}
							<div class="mt-3 flex flex-wrap gap-2">
								<button type="button" onclick={() => copyValue(customer!.phone!, 'phone')} class="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700"><Copy size={14} /> {phoneCopied ? 'Copied' : 'Copy phone'}</button>
								<a href={whatsappLink} target="_blank" rel="noreferrer" class="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white"><MessageCircle size={14} /> WhatsApp order update</a>
							</div>
						{/if}
					</div>
				</div>
				<div class="bg-white rounded-2xl border border-gray-100 p-5">
					<h2 class="font-bold text-gray-800 mb-3 flex items-center gap-2">
						<MapPin size={18} class="text-purple-600" /> {order.fulfillmentType === 'PICKUP' ? 'Store pickup' : 'Delivery Address'}
					</h2>
					{#if order.fulfillmentType === 'PICKUP'}
						<div class="text-sm text-gray-600">Order token: <strong class="text-purple-700">{order.pickupToken}</strong></div>
					{:else}
					<div class="text-sm space-y-0.5 text-gray-600">
						<div class="font-semibold text-gray-800">{addr?.recipientName}</div>
						<div>{addr?.addressLine1} {addr?.addressLine2 ?? ''}</div>
						{#if addr?.landmark}<div>Landmark: {addr.landmark}</div>{/if}
						<div>{addr?.city}, {addr?.state} - {addr?.postalCode}</div>
						<div>Phone: {addr?.phone}</div>
						{#if addr?.latitude && addr?.longitude}<a class="inline-flex mt-2 text-purple-700 font-semibold" href={`https://www.openstreetmap.org/?mlat=${addr.latitude}&mlon=${addr.longitude}#map=17/${addr.latitude}/${addr.longitude}`} target="_blank" rel="noreferrer">Open delivery pin on map ↗</a>{/if}
					</div>
					{/if}
				</div>
			</div>
		</div>

		<!-- Right Column: Status & Delivery Management -->
		<div class="space-y-6">
			<!-- Update Status -->
			<div class="bg-white rounded-2xl border border-gray-100 p-5">
				<h2 class="font-bold text-gray-800 mb-4">Update Order Status</h2>
				<form method="post" action="?/updateStatus" use:enhance class="space-y-3">
					<select name="status" class="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-purple-500">
						{#each ORDER_STATUSES as s}
							<option value={s} selected={s === order.status}>{s.replace(/_/g, ' ')}</option>
						{/each}
					</select>
					<button type="submit" class="w-full bg-purple-600 text-white py-2 rounded-xl text-sm font-semibold hover:bg-purple-700 transition-colors">
						Save Status
					</button>
				</form>
			</div>

			<!-- Delivery Assignment -->
			{#if order.fulfillmentType === 'DELIVERY'}
			<div class="bg-white rounded-2xl border border-gray-100 p-5">
				<h2 class="font-bold text-gray-800 mb-4 flex items-center gap-2">
					<Truck size={18} class="text-indigo-600" /> Assign Delivery
				</h2>
				{#if delivery}
					<div class="mb-3 text-xs text-gray-600 bg-gray-50 p-3 rounded-xl">
						<div>Tracking: <strong>{delivery.trackingNumber}</strong></div>
						<div>Status: <span class="text-purple-600 font-semibold">{delivery.status}</span></div>
					</div>
				{/if}
				<form method="post" action="?/assignDelivery" use:enhance class="space-y-3">
					<select name="agentId" class="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-purple-500">
						<option value="">Select delivery personnel</option>
						{#each deliveryAgents as agent}
							<option value={agent.id} selected={agent.id === order.assignedDeliveryPersonnelId}>
								{agent.fullName} ({agent.phone ?? 'No phone'})
							</option>
						{/each}
					</select>
					<button type="submit" class="w-full bg-indigo-600 text-white py-2 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors">
						Assign Personnel
					</button>
				</form>
			</div>
			{/if}

			<!-- Payment Info -->
			<div class="bg-white rounded-2xl border border-gray-100 p-5 text-sm">
				<h2 class="font-bold text-gray-800 mb-3 flex items-center gap-2">
					<CreditCard size={18} class="text-purple-600" /> Payment Summary
				</h2>
				<div class="space-y-1 text-gray-600">
					<div class="flex justify-between"><span>Method:</span><span class="font-semibold text-gray-800">{order.paymentMethod}</span></div>
					<div class="flex justify-between"><span>Payment Status:</span><span class="font-semibold {order.paymentStatus === 'PAID' ? 'text-green-600' : 'text-amber-600'}">{order.paymentStatus}</span></div>
					<div class="flex justify-between"><span>Discreet Packaging:</span><span>{order.discreetPackaging ? 'Yes' : 'No'}</span></div>
					{#if order.paymentProofKey}
						<div class="pt-3"><div class="font-semibold text-gray-800">Customer payment screenshot</div><a href={`/api/orders/${order.id}/payment-proof`} target="_blank" rel="noreferrer"><img src={`/api/orders/${order.id}/payment-proof`} alt="Customer payment proof" class="mt-2 max-h-64 w-full rounded-xl border border-gray-200 object-contain" /></a>{#if order.paymentProofSubmittedAt}<div class="mt-1 text-xs">Submitted {new Date(order.paymentProofSubmittedAt).toLocaleString('en-IN')}</div>{/if}{#if order.paymentReviewNote}<p class="mt-1 text-xs text-gray-500">{order.paymentReviewNote}</p>{/if}</div>
					{/if}
					{#if order.paymentMethod === 'UPI_QR' && order.paymentProofKey && order.paymentStatus === 'PAYMENT_REVIEW'}
						<form method="post" action="?/reviewPayment" use:enhance class="mt-4 grid gap-2">
							<label class="text-xs font-medium text-gray-600">Review note <textarea name="note" rows="2" maxlength="500" placeholder="Optional note for customer" class="mt-1 w-full rounded-lg border border-gray-200 p-2"></textarea></label>
							<button name="decision" value="approve" type="submit" class="w-full rounded-xl bg-green-600 px-3 py-2 text-sm font-semibold text-white">Verify payment</button>
							<button name="decision" value="reject" type="submit" class="w-full rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700">Reject screenshot</button>
						</form>
					{/if}
				</div>
			</div>

			<div class="bg-white rounded-2xl border border-gray-100 p-5">
				<h2 class="font-bold text-gray-800 mb-2 flex items-center gap-2"><Bell size={17} class="text-purple-600" /> Send a medicine reminder</h2>
				<p class="mb-3 text-xs text-gray-500">This delivers an in-app notification. The WhatsApp button above opens a draft; you must review and send it yourself.</p>
				<form method="post" action="?/sendReminder" use:enhance class="space-y-3">
					<label class="block text-xs font-semibold text-gray-600" for="customerReminder">Message to customer</label>
					<textarea id="customerReminder" name="message" rows="4" maxlength="500" required class="w-full rounded-xl border border-gray-200 p-3 text-sm">Hope your week starts with energy! Please check your medicine supply and follow the directions from your doctor or pharmacist. Contact E-Medical Sehore if you need help.</textarea>
					<button type="submit" class="w-full rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white hover:bg-purple-700">Send in-app reminder</button>
				</form>
			</div>
		</div>
	</div>
</div>
