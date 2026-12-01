import { createHmac } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../shipments/infrastructure/persistence/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService customer activation', () => {
  const activationCode = '24681357';
  const customer = {
    id: 'customer-id',
    ciNit: '1234567',
    fullName: 'Cliente de prueba',
    passwordHash: null,
  };
  const secret = 'test-jwt-secret-long-enough';

  beforeEach(() => {
    process.env.JWT_SECRET = secret;
  });

  function createService(updateCount: number) {
    const activation = {
      id: 'activation-id',
      customerId: customer.id,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    const tx = {
      customer: {
        findUnique: jest.fn().mockResolvedValue(customer),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ ...customer, ...data }),
        ),
      },
      customerActivationCode: {
        findUnique: jest.fn().mockResolvedValue(activation),
        updateMany: jest.fn().mockResolvedValue({ count: updateCount }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
    } as unknown as PrismaService;
    const jwt = {
      signAsync: jest.fn().mockResolvedValue('signed-customer-token'),
    } as unknown as JwtService;
    return { service: new AuthService(prisma, jwt), tx, jwt };
  }

  it('consumes a valid activation code and returns a customer session', async () => {
    const { service, tx, jwt } = createService(1);
    const response = await service.registerCustomer({
      ci: customer.ciNit,
      activationCode,
      password: 'secure-password',
    });

    expect(tx.customerActivationCode.findUnique).toHaveBeenCalledWith({
      where: {
        codeHash: createHmac('sha256', secret).update(activationCode).digest('hex'),
      },
    });
    expect(tx.customerActivationCode.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          customerId: customer.id,
          usedAt: null,
        }),
      }),
    );
    expect(tx.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: customer.id } }),
    );
    expect(response.user).toMatchObject({
      id: customer.id,
      role: 'CLIENTE',
      branchId: null,
    });
    expect(jwt.signAsync).toHaveBeenCalled();
  });

  it('rejects a code already claimed by another registration attempt', async () => {
    const { service, tx } = createService(0);

    await expect(
      service.registerCustomer({
        ci: customer.ciNit,
        activationCode,
        password: 'secure-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.customer.update).not.toHaveBeenCalled();
  });
});
