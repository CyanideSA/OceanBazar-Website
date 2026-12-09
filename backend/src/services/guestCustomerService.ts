import { prisma } from '../lib/prisma';
import { generateEntityId } from '../utils/hexId';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('880') && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+88${digits}`;
  if (digits.length === 10) return `+880${digits}`;
  return digits ? `+${digits}` : '';
}

export async function findOrCreateGuestCustomer(input: { name: string; email: string; phone: string }) {
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  if (!email || !phone) {
    const err = new Error('Name, email, and phone are required') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { phone }] },
  });
  if (existing) return existing;

  return prisma.user.create({
    data: {
      id: generateEntityId(),
      name: input.name.trim() || 'Guest',
      email,
      phone,
      userType: 'guest',
      accountStatus: 'active',
    },
  });
}

/** Guest checkout does not send a marketing email until a template is configured. */
export async function sendGuestBenefitsEmail(_user: { id: string; email?: string | null; name?: string | null }): Promise<void> {
  return;
}
