<script lang="ts">
	import { MapPin, Plus, Phone, Home } from 'lucide-svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>My Addresses – E-Medical Sehore</title>
</svelte:head>

<div class="p-4 sm:p-6 max-w-4xl mx-auto">
	<div class="flex items-center justify-between gap-3 mb-6">
		<div>
			<h1 class="text-2xl font-bold text-gray-800">My Addresses</h1>
			<p class="text-sm text-gray-500 mt-1">Manage your Sehore delivery addresses.</p>
		</div>
		<a href="/customer/profile/addresses/new" class="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 transition-colors">
			<Plus size={16} /> Add Address
		</a>
	</div>

	{#if data.addresses.length === 0}
		<div class="bg-white border border-gray-100 rounded-2xl p-8 text-center">
			<div class="w-14 h-14 rounded-2xl bg-purple-50 text-purple-600 grid place-items-center mx-auto mb-4"><MapPin size={28} /></div>
			<h2 class="text-lg font-semibold text-gray-800">No saved addresses</h2>
			<p class="text-sm text-gray-500 mt-2 mb-5">Add a delivery address to make checkout faster.</p>
			<a href="/customer/profile/addresses/new" class="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 transition-colors">
				<Plus size={16} /> Add your first address
			</a>
		</div>
	{:else}
		<div class="grid gap-4">
			{#each data.addresses as address}
				<article class="bg-white border border-gray-100 rounded-2xl p-5">
					<div class="flex items-start justify-between gap-3">
						<div class="flex items-start gap-3">
							<div class="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 grid place-items-center flex-none"><Home size={18} /></div>
							<div>
								<div class="flex items-center gap-2 flex-wrap">
									<h2 class="font-semibold text-gray-800">{address.recipientName}</h2>
									{#if address.isDefault}
										<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">Default</span>
									{/if}
								</div>
								<p class="text-sm text-gray-500 mt-1 flex items-center gap-1"><Phone size={14} /> {address.phone}</p>
							</div>
						</div>
					</div>
					<div class="mt-4 text-sm text-gray-700 leading-6 pl-13">
						<p>{address.addressLine1}{address.addressLine2 ? `, ${address.addressLine2}` : ''}</p>
						{#if address.landmark}<p class="text-gray-500">Landmark: {address.landmark}</p>{/if}
						<p class="text-gray-500">{address.city}, {address.state} {address.postalCode}</p>
					</div>
				</article>
			{/each}
		</div>
	{/if}
</div>
