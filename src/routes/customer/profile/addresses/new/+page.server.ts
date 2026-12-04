import { db } from '$lib/server/db';
import { customerAddresses } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';

// Delivery is currently limited to Sehore. Location fields are fixed by the
// server so the form only asks customers for details they can actually change.
const sehoreLocation = {
	city: 'Sehore',
	state: 'Madhya Pradesh',
	postalCode: '466001'
} as const;

const addressSchema = z.object({
	recipientName: z.string().min(2).max(100),
	phone: z.string().min(10).max(15),
	addressLine1: z.string().min(5),
	addressLine2: z.string().optional().or(z.literal('')),
	landmark: z.string().optional().or(z.literal('')),
	isDefault: z.coerce.boolean().default(false)
});

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const formData = Object.fromEntries(await request.formData());
		const result = addressSchema.safeParse(formData);
		if (!result.success) {
			return fail(400, { errors: result.error.flatten().fieldErrors, values: formData });
		}

		await db.transaction(async (tx) => {
			if (result.data.isDefault) {
				await tx.update(customerAddresses).set({ isDefault: false }).where(eq(customerAddresses.userId, locals.user!.id));
			}
			await tx.insert(customerAddresses).values({
				userId: locals.user!.id,
				recipientName: result.data.recipientName,
				phone: result.data.phone,
				addressLine1: result.data.addressLine1,
				addressLine2: result.data.addressLine2 || null,
				landmark: result.data.landmark || null,
				city: sehoreLocation.city,
				state: sehoreLocation.state,
				postalCode: sehoreLocation.postalCode,
				isDefault: result.data.isDefault
			});
		});

		redirect(302, '/checkout');
	}
};
