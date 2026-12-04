import { db } from '$lib/server/db';
import { prescriptions, users, notifications, customerAddresses } from '$lib/server/db/schema';
import { eq, desc, inArray } from 'drizzle-orm';
import { fail } from '@sveltejs/kit';
import { savePrescriptionFile } from '$lib/server/services/prescriptions';
import type { Actions, PageServerLoad } from './$types';

const DELIVERY_LOCATION = 'Sehore, Madhya Pradesh 466001';
const REVIEW_WINDOW_MS = 60 * 60 * 1000;

function safeRedirect(value: unknown): string {
	return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '';
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const userId = locals.user!.id;
	const rxList = await db.select({
		id: prescriptions.id,
		slipNumber: prescriptions.slipNumber,
		originalFilename: prescriptions.originalFilename,
		status: prescriptions.status,
		createdAt: prescriptions.createdAt,
		pharmacistNotes: prescriptions.pharmacistNotes,
		rejectionReason: prescriptions.rejectionReason,
		orderId: prescriptions.orderId
	}).from(prescriptions)
		.where(eq(prescriptions.customerId, userId))
		.orderBy(desc(prescriptions.createdAt));

	const addresses = await db.select({
		addressLine1: customerAddresses.addressLine1,
		addressLine2: customerAddresses.addressLine2,
		landmark: customerAddresses.landmark,
		city: customerAddresses.city,
		state: customerAddresses.state,
		postalCode: customerAddresses.postalCode
	}).from(customerAddresses)
		.where(eq(customerAddresses.userId, userId))
		.orderBy(desc(customerAddresses.isDefault), desc(customerAddresses.createdAt))
		.limit(1);
	const address = addresses[0];
	const deliveryAddress = address
		? `${[address.addressLine1, address.addressLine2, address.landmark].filter(Boolean).join(', ')}, ${address.city}, ${address.state} ${address.postalCode}`
		: DELIVERY_LOCATION;

	const now = Date.now();
	return {
		redirectTo: safeRedirect(url.searchParams.get('redirect')),
		prescriptions: rxList.map((rx) => {
			const reviewDueAt = new Date(rx.createdAt.getTime() + REVIEW_WINDOW_MS).toISOString();
			return {
				...rx,
				reviewDueAt,
				isOverdue: rx.status === 'PENDING_VERIFICATION' && now > new Date(reviewDueAt).getTime(),
				deliveryLocation: DELIVERY_LOCATION,
				deliveryAddress
			};
		})
	};
};

export const actions: Actions = {
	upload: async ({ request, locals }) => {
		const formData = await request.formData();
		const file = formData.get('prescription');
		if (!(file instanceof File)) return fail(400, { error: 'Please select a file to upload' });

		const redirectTo = safeRedirect(formData.get('redirect'));
		const saved = await savePrescriptionFile(file, locals.user!.id);
		if ('error' in saved) return fail(400, { error: saved.error });

		try {
			const pharmacyStaff = await db.select({ id: users.id }).from(users)
				.where(inArray(users.role, ['SUPER_ADMIN', 'PHARMACY_ADMIN', 'PHARMACIST']));
			if (pharmacyStaff.length > 0) {
				await db.insert(notifications).values(pharmacyStaff.map((staff) => ({
					userId: staff.id,
					title: `New slip #${saved.slipNumber} to review`,
					message: `${locals.user!.fullName} uploaded slip #${saved.slipNumber} for pharmacist review. Please review within 1 hour.`,
					type: 'PRESCRIPTION',
					link: '/admin/prescriptions'
				})));
			}
		} catch (cause) {
			console.warn('Could not notify pharmacy staff about the new prescription:', cause);
		}

		return { success: true, prescriptionId: saved.prescriptionId, slipNumber: saved.slipNumber, redirectTo };
	}
};
