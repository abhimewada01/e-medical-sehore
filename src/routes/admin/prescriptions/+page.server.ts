import { db } from '$lib/server/db';
import { prescriptions, users, orders, auditLogs, customerAddresses } from '$lib/server/db/schema';
import { and, eq, asc, desc, inArray, notInArray } from 'drizzle-orm';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { OrderWorkflowError, releaseOrderReservation } from '$lib/server/services/order-workflow';
import { createNotification } from '$lib/server/services/notifications';

const REVIEW_WINDOW_MS = 60 * 60 * 1000;
const DELIVERY_LOCATION = 'Sehore, Madhya Pradesh 466001';

const OPEN_STATUSES = ['PENDING_VERIFICATION', 'CLARIFICATION_REQUESTED'];

export const load: PageServerLoad = async () => {
	const fields = {
		id: prescriptions.id,
		slipNumber: prescriptions.slipNumber,
		customerId: prescriptions.customerId,
		originalFilename: prescriptions.originalFilename,
		mimeType: prescriptions.mimeType,
		status: prescriptions.status,
		pharmacistNotes: prescriptions.pharmacistNotes,
		rejectionReason: prescriptions.rejectionReason,
		createdAt: prescriptions.createdAt,
		verifiedAt: prescriptions.verifiedAt,
		orderId: prescriptions.orderId
	};

	// Slips that still need action come first, oldest first, so nothing waits at the bottom.
	const [openRx, reviewedRx] = await Promise.all([
		db.select(fields).from(prescriptions)
			.where(inArray(prescriptions.status, OPEN_STATUSES))
			.orderBy(asc(prescriptions.createdAt)).limit(50),
		db.select(fields).from(prescriptions)
			.where(notInArray(prescriptions.status, OPEN_STATUSES))
			.orderBy(desc(prescriptions.createdAt)).limit(50)
	]);
	const rxList = [...openRx, ...reviewedRx].slice(0, 50);

	const customerIds = [...new Set(rxList.map(r => r.customerId))];
	const customerMap = new Map<string, { fullName: string; email: string; phone: string | null }>();
	const addressMap = new Map<string, string>();
	if (customerIds.length > 0) {
		const customers = await db.select({ id: users.id, fullName: users.fullName, email: users.email, phone: users.phone })
			.from(users).where(inArray(users.id, customerIds));
		customers.forEach((c) => customerMap.set(c.id, c));

		const addresses = await db.select({
			userId: customerAddresses.userId,
			addressLine1: customerAddresses.addressLine1,
			addressLine2: customerAddresses.addressLine2,
			landmark: customerAddresses.landmark,
			city: customerAddresses.city,
			state: customerAddresses.state,
			postalCode: customerAddresses.postalCode
		}).from(customerAddresses).where(inArray(customerAddresses.userId, customerIds));
		addresses.forEach((a) => {
			if (addressMap.has(a.userId)) return;
			const parts = [a.addressLine1, a.addressLine2, a.landmark].filter(Boolean);
			addressMap.set(a.userId, `${parts.join(', ')}, ${a.city}, ${a.state} ${a.postalCode}`);
		});
	}

	const now = Date.now();
	return {
		showingCount: rxList.length,
		hasMore: openRx.length >= 50 || reviewedRx.length >= 50,
		prescriptions: rxList.map((r) => {
			const customer = customerMap.get(r.customerId);
			const reviewDueAt = new Date(r.createdAt.getTime() + REVIEW_WINDOW_MS).toISOString();
			return {
				...r,
				customerName: customer?.fullName ?? 'Unknown customer',
				customerEmail: customer?.email ?? '—',
				customerPhone: customer?.phone ?? '—',
				deliveryAddress: addressMap.get(r.customerId) ?? DELIVERY_LOCATION,
				deliveryLocation: DELIVERY_LOCATION,
				reviewDueAt,
				isOverdue: OPEN_STATUSES.includes(r.status) && now > new Date(reviewDueAt).getTime()
			};
		})
	};
};

export const actions: Actions = {
	verify: async ({ request, locals }) => {
		const data = Object.fromEntries(await request.formData());
		const { prescriptionId, action, notes } = data;
		if (!prescriptionId || !action) return fail(400, { error: 'Missing fields' });
		if (!['approve', 'reject', 'clarify'].includes(action as string)) return fail(400, { error: 'Invalid review action' });
		const newStatus = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'CLARIFICATION_REQUESTED';
		const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 2000) : '';
		if (action !== 'approve' && !cleanNotes) {
			return fail(400, { error: 'Add a short note for the customer before rejecting or asking for clarification.' });
		}
		const reviewedSlips: { customerId: string; slipNumber: number; action: string }[] = [];
		try {
			await db.transaction(async (tx) => {
				const [rx] = await tx.select().from(prescriptions).where(eq(prescriptions.id, prescriptionId as string)).limit(1).for('update');
				if (!rx) throw new OrderWorkflowError('Prescription not found');
				if (rx.status !== 'PENDING_VERIFICATION' && rx.status !== 'CLARIFICATION_REQUESTED') throw new OrderWorkflowError('This prescription has already been reviewed');
				reviewedSlips.push({ customerId: rx.customerId, slipNumber: rx.slipNumber, action: action as string });
				const now = new Date();
				await tx.update(prescriptions).set({
					status: newStatus,
					verifiedBy: locals.user!.id,
					verifiedAt: now,
					pharmacistNotes: cleanNotes || null,
					rejectionReason: action === 'reject' ? cleanNotes || 'Rejected by pharmacist' : null,
					updatedAt: now
				}).where(eq(prescriptions.id, rx.id));

				if (rx.orderId && action === 'reject') {
					await releaseOrderReservation(tx, rx.orderId, 'RX_REJECTED', 'REJECTED');
				} else if (rx.orderId && action === 'approve') {
					await tx.update(orders).set({ status: 'APPROVED', updatedAt: now })
						.where(and(eq(orders.id, rx.orderId), eq(orders.status, 'UNDER_VERIFICATION')));
				}
				await tx.insert(auditLogs).values({
					actorId: locals.user!.id,
					actorRole: locals.user!.role,
					action: `PRESCRIPTION_${newStatus}`,
					entityType: 'PRESCRIPTION',
					entityId: rx.id,
					details: { orderId: rx.orderId, notes: cleanNotes || null }
				});
			});
		} catch (cause) {
			if (cause instanceof OrderWorkflowError) return fail(400, { error: cause.message });
			throw cause;
		}

		const reviewed = reviewedSlips[0];
		if (reviewed) {
			const outcome = reviewed.action === 'approve' ? 'approved' : reviewed.action === 'reject' ? 'rejected' : 'needs clarification';
			const message = reviewed.action === 'approve'
				? `Slip #${reviewed.slipNumber} is approved. You can continue with your order; delivery is available in ${DELIVERY_LOCATION}.`
				: reviewed.action === 'reject'
					? `Slip #${reviewed.slipNumber} was rejected. ${cleanNotes || 'Please upload a clear, valid slip.'}`
					: `We need clarification for slip #${reviewed.slipNumber}. ${cleanNotes || 'Please upload a clearer slip.'}`;
			try {
				await createNotification(
					reviewed.customerId,
					`Slip #${reviewed.slipNumber} ${outcome}`,
					message,
					'PRESCRIPTION_UPDATE',
					'/customer/prescriptions'
				);
			} catch (cause) {
				console.warn('Could not notify customer about the prescription review:', cause);
			}
		}

		return { success: true };
	}
};
