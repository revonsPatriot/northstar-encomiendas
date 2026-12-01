import { expect, test } from '@playwright/test';

test('public tracking shows the shipment status', async ({ page }) => {
  await page.route('**/api/branches/overview', (route) =>
    route.fulfill({
      json: {
        branches: [],
        routes: [],
        metrics: {
          activeBranches: 0,
          activeRoutes: 0,
          departmentsCovered: 0,
          totalShipments: 0,
          deliveredShipments: 0,
        },
      },
    }),
  );
  await page.route('**/api/public/track/123456', (route) =>
    route.fulfill({
      json: {
        guideNumber: '123456',
        status: 'EN_TRANSITO',
        createdAt: '2026-12-01T10:00:00.000Z',
        originBranch: { name: 'La Paz', department: 'La Paz' },
        destinationBranch: { name: 'Cochabamba', department: 'Cochabamba' },
        consigneeName: 'Cliente de prueba',
        history: [
          {
            status: 'EN_TRANSITO',
            at: '2026-12-01T10:00:00.000Z',
            branch: 'La Paz',
          },
        ],
      },
    }),
  );

  await page.goto('/');
  await expect(
    page.locator('astro-island[component-url*="PublicTrackingIsland"]'),
  ).toHaveAttribute('client-render-time', /.+/);
  await page.getByRole('textbox', { name: 'Número de guía' }).fill('123456');
  const trackingResponse = page.waitForResponse((response) =>
    response.url().includes('/api/public/track/123456'),
  );
  await page.getByRole('button', { name: 'Buscar' }).click();
  await trackingResponse;

  await expect(page.getByText('#123456', { exact: true }).last()).toBeVisible();
  await expect(page.locator('#rastreo span.chip-violet')).toHaveText('En ruta');
  await expect(page.getByText('La Paz → Cochabamba')).toBeVisible();
});

test('theme switch persists and exposes its current state', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('.brand-logo-image--header')).toHaveJSProperty(
    'naturalWidth',
    751,
  );
  await expect(page.locator('.hero-truck-watermark')).toHaveJSProperty(
    'naturalWidth',
    649,
  );

  const toggle = page.getByRole('button', { name: 'Cambiar a modo claro' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Cambiar a modo oscuro' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('login reports invalid credentials', async ({ page }) => {
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      status: 401,
      json: { message: 'Credenciales inválidas.' },
    }),
  );

  await page.goto('/login');
  await page.getByLabel('Cédula de identidad').fill('1000001');
  await page.locator('#login-password').fill('wrong-password');
  await page.getByRole('button', { name: /Entrar al sistema/ }).click();

  await expect(page.getByRole('alert')).toHaveText('Credenciales inválidas.');
  await expect(page).toHaveURL(/\/login$/);
});

test('login redirects an authenticated user to the branch dashboard', async ({
  page,
}) => {
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      json: {
        accessToken: 'test-access-token',
        user: {
          id: 'user-1',
          branchId: 'branch-1',
          ci: '1000001',
          fullName: 'Operador de prueba',
          role: 'OPERADOR',
        },
      },
    }),
  );
  await page.route('**/api/cash/dashboard**', (route) =>
    route.fulfill({
      json: {
        registeredToday: 0,
        readyForDelivery: 0,
        incoming: 0,
        outgoingPending: 0,
        cashToday: 0,
      },
    }),
  );

  await page.goto('/login');
  await page.getByLabel('Cédula de identidad').fill('1000001');
  await page.locator('#login-password').fill('valid-password');
  await page.getByRole('button', { name: /Entrar al sistema/ }).click();

  await expect(page).toHaveURL(/\/sucursal\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'EMITIR GUÍA' })).toBeVisible();
  await expect(page.locator('.brand-logo-image--sidebar')).toHaveJSProperty(
    'naturalWidth',
    751,
  );
  await page.locator('#collapse-slidebar').click();
  await expect(page.locator('.sidebar-compact-logo')).toBeVisible();
  await page.locator('#collapse-slidebar').click();
  await expect(page.locator('.brand-logo-image--sidebar')).toBeVisible();
});

test('admin can navigate management modules and open a create form', async ({
  page,
}) => {
  await page.route('**/api/**', (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/auth/login')) {
      return route.fulfill({
        json: {
          accessToken: 'admin-test-token',
          user: {
            id: 'admin-1',
            branchId: 'branch-1',
            ci: '1000001',
            fullName: 'Administradora de prueba',
            role: 'ADMIN_CENTRAL',
          },
        },
      });
    }
    if (pathname.endsWith('/admin/overview')) {
      return route.fulfill({
        json: {
          totalShipments: 0,
          totalBilled: 0,
          collectedOrigin: 0,
          collectedDestination: 0,
          statusCounts: {
            REGISTRADO: 0,
            EN_TRANSITO: 0,
            EN_SUCURSAL_DESTINO: 0,
            ENTREGADO: 0,
            ANULADO: 0,
          },
          activeBranches: 0,
          activeRoutes: 0,
          activeUsers: 0,
          totalCustomers: 0,
        },
      });
    }
    if (pathname.endsWith('/admin/reports')) {
      return route.fulfill({
        json: {
          period: 'day',
          from: '2026-12-01',
          to: '2026-12-01',
          label: '1 dic 2026',
          generatedAt: '2026-12-01T10:00:00.000Z',
          branchId: null,
          truncated: false,
          totals: {
            shipments: 0,
            cancelled: 0,
            delivered: 0,
            inTransit: 0,
            billed: 0,
            paidAmount: 0,
            pendingAmount: 0,
            weightKg: 0,
            averageTicket: 0,
          },
          previous: { shipments: 0, billed: 0 },
          byStatus: {
            REGISTRADO: 0,
            EN_TRANSITO: 0,
            EN_SUCURSAL_DESTINO: 0,
            ENTREGADO: 0,
            ANULADO: 0,
          },
          byPayment: [],
          series: [],
          byOrigin: [],
          topRoutes: [],
          collected: { origin: 0, destination: 0 },
          rows: [],
        },
      });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/login');
  await page.locator('#login-ci').fill('1000001');
  await page.locator('#login-password').fill('admin-password');
  await page.getByRole('button', { name: /Entrar al sistema/ }).click();

  await expect(page).toHaveURL(/\/sucursal\/admin$/);
  await expect(page.getByText('Centro de operaciones')).toBeVisible();
  await expect(page.getByText('Aún no hay encomiendas')).toBeVisible();

  for (const [tabName, emptyText] of [
    ['PERSONAL', 'Aún no hay usuarios'],
    ['SUCURSALES', 'Aún no hay sucursales'],
    ['RUTAS', 'Aún no hay rutas'],
    ['CLIENTES', 'Aún no hay clientes'],
  ]) {
    await page.getByRole('tab', { name: new RegExp(tabName) }).click();
    await expect(page.getByText(emptyText)).toBeVisible();
  }

  await page.getByRole('tab', { name: /PERSONAL/ }).click();
  await page.getByRole('button', { name: 'Agregar usuario' }).click();
  await expect(page.getByRole('heading', { name: 'NUEVO USUARIO' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar panel' }).click();
  await page.getByRole('tab', { name: /REPORTES/ }).click();
  await expect(page.getByText('Detalle del periodo')).toBeVisible();
});
