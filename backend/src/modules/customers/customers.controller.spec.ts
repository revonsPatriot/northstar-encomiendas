import type { AuthenticatedRequest } from '../auth/infrastructure/guards/jwt-auth.guard';
import type { AuthService } from '../auth/auth.service';
import { PrismaService } from '../shipments/infrastructure/persistence/prisma.service';
import { CustomersController } from './customers.controller';

describe('CustomersController private shipment history', () => {
  it('filters by the authenticated customer and returns no contact or payment details', async () => {
    const createdAt = new Date('2026-11-30T12:00:00.000Z');
    const prisma = {
      shipment: {
        findMany: jest.fn().mockResolvedValue([
          {
            guideNumber: '004158',
            status: 'EN_TRANSITO',
            createdAt,
            arrivedAt: null,
            deliveredAt: null,
            senderId: 'customer-id',
            consigneeId: 'other-customer-id',
            originBranch: { name: 'Cochabamba', department: 'Cochabamba' },
            destinationBranch: { name: 'La Paz', department: 'La Paz' },
          },
        ]),
      },
    } as unknown as PrismaService;
    const auth = {
      issueCustomerActivationCode: jest.fn(),
    } as unknown as AuthService;
    const controller = new CustomersController(prisma, auth);

    const result = await controller.listMyShipments({
      user: { userId: 'customer-id', role: 'CLIENTE' },
    } as AuthenticatedRequest);

    expect(prisma.shipment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { senderId: 'customer-id' },
            { consigneeId: 'customer-id' },
          ],
        },
      }),
    );
    expect(result).toEqual([
      {
        guideNumber: '004158',
        status: 'EN_TRANSITO',
        createdAt: createdAt.toISOString(),
        arrivedAt: null,
        deliveredAt: null,
        originBranch: { name: 'Cochabamba', department: 'Cochabamba' },
        destinationBranch: { name: 'La Paz', department: 'La Paz' },
        sentByYou: true,
        receivedByYou: false,
      },
    ]);
  });
});
