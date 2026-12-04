import { db } from '$lib/server/db';
import { orders, orderItems, prescriptions, adminSettings, notifications, users } from '$lib/server/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { savePaymentProof } from '$lib/server/services/payment-proofs';
import QRCode from 'qrcode';

export const load: PageServerLoad = async ({ params, locals }) => {
	const userId = locals.user!.id;

	const [order] = await db.select().from(orders)
		.where(and(eq(orders.id, params.orderId), eq(orders.customerId, userId)));
	if (!order) error(404, 'Order not found');

	const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));

	let prescription = null;
	if (order.prescriptionId) {
		const rows = await db.select({
			id: prescriptions.id,
			originalFilename: prescriptions.originalFilename,
			status: prescriptions.status,
			pharmacistNotes: prescriptions.pharmacistNotes,
			rejectionReason: prescriptions.rejectionReason
		}).from(prescriptions).where(eq(prescriptions.id, order.prescriptionId));
		prescription = rows[0] ?? null;
	}

	const settings = await db.select({ key: adminSettings.key, value: adminSettings.value }).from(adminSettings).where(inArray(adminSettings.key, ['upi_vpa', 'upi_payee_name']));
	const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]));
	const upiVpa = settingsMap.upi_vpa || 'abhishekmewada32@naviaxis';
	const upiPayeeName = settingsMap.upi_payee_name || 'Abhishek Mewada';
	const upiPaymentUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(upiPayeeName)}&am=${encodeURIComponent(order.grandTotal)}&cu=INR&tn=${encodeURIComponent(`Order ${order.orderNumber}`)}`;
	const upiQrDataUrl = order.paymentMethod === 'UPI_QR' && upiVpa
		? await QRCode.toDataURL(upiPaymentUri, { width: 240, margin: 1 })
		: '';
	return { order, items, prescription, upiVpa, upiPayeeName, upiQrDataUrl, upiPaymentUri };
};

export const actions: Actions = {
	uploadPaymentProof: async ({ request, params, locals }) => {
		const [order] = await db.select().from(orders).where(and(eq(orders.id, params.orderId), eq(orders.customerId, locals.user!.id))).limit(1);
		if (!order) return fail(404, { proofError: 'Order not found.' });
		if (order.paymentMethod !== 'UPI_QR' || order.paymentStatus === 'PAID' || ['CANCELLED', 'REJECTED'].includes(order.status)) return fail(400, { proofError: 'This order is not accepting payment proof.' });
		const file = (await request.formData()).get('paymentProof');
		if (!(file instanceof File)) return fail(400, { proofError: 'Select a payment screenshot first.' });
		const saved = await savePaymentProof(file);
		if ('error' in saved) return fail(400, { proofError: saved.error });
		await db.update(orders).set({ paymentProofKey: saved.key, paymentProofSubmittedAt: new Date(), paymentStatus: 'PAYMENT_REVIEW', paymentReviewNote: null, updatedAt: new Date() }).where(eq(orders.id, order.id));
		const team = await db.select({ id: users.id }).from(users).where(and(eq(users.isActive, true), inArray(users.role, ['SUPER_ADMIN', 'PHARMACY_ADMIN', 'PHARMACIST'])));
		if (team.length) await db.insert(notifications).values(team.map((member) => ({ userId: member.id, title: 'Payment proof submitted', message: `Review UPI payment for order ${order.orderNumber}.`, type: 'ORDER_STATUS', link: `/admin/orders/${order.id}` })));
		return { proofSuccess: true };
	}
};
