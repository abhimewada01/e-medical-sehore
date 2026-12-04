import { db } from '$lib/server/db';
import { customerAddresses } from '$lib/server/db/schema';
import { eq, desc } from 'drizzle-orm';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const addresses = await db
		.select()
		.from(customerAddresses)
		.where(eq(customerAddresses.userId, locals.user!.id))
		.orderBy(desc(customerAddresses.isDefault), desc(customerAddresses.createdAt));
	return { addresses };
};
