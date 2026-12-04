import { z } from 'zod';

const optionalText = z.string().trim().optional().or(z.literal(''));

export const medicineSchema = z.object({
	name: z.string().min(2).max(255),
	genericName: z.string().optional().or(z.literal('')),
	brandName: z.string().optional().or(z.literal('')),
	categoryId: z.string().uuid(),
	description: optionalText,
	dosageForm: z.string().min(1),
	strength: z.string().optional().or(z.literal('')),
	packSize: z.string().optional().or(z.literal('')),
	price: z.coerce.number().positive(),
	discountedPrice: z.coerce.number().positive(),
	stockQuantity: z.coerce.number().int().min(0),
	minStockAlert: z.coerce.number().int().min(0).default(10),
	requiresPrescription: z.coerce.boolean().default(false),
	isAgeRestricted: z.coerce.boolean().default(false),
	manufacturer: z.string().optional().or(z.literal('')),
	composition: optionalText,
	sideEffects: optionalText,
	usageInstructions: optionalText,
	storageInstructions: optionalText
});

export type MedicineInput = z.infer<typeof medicineSchema>;
