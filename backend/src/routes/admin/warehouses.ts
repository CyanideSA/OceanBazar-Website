import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../lib/prisma';
import { routeParam } from '../../utils/params';

const router = Router();

// GET /api/admin/warehouses
router.get('/', async (_req: Request, res: Response) => {
  const items = await prisma.warehouses.findMany({
    where: { active: true },
    orderBy: [{ is_primary: 'desc' }, { name: 'asc' }],
  });
  res.json({ warehouses: items });
});

// GET /api/admin/warehouses/all — include inactive (for warehouse admin page)
router.get('/all', async (_req: Request, res: Response) => {
  const items = await prisma.warehouses.findMany({
    orderBy: [{ is_primary: 'desc' }, { name: 'asc' }],
  });
  res.json({ warehouses: items });
});

// POST /api/admin/warehouses
router.post('/', async (req: Request, res: Response) => {
  const { name, code, address, contact_phone, contact_email, active, is_primary, supported_carriers, operating_hours } = req.body || {};
  if (!name || typeof name !== 'string') {
    res.status(400).json({ error: 'name required' });
    return;
  }
  if (is_primary) {
    await prisma.warehouses.updateMany({ data: { is_primary: false } });
  }
  const warehouse = await prisma.warehouses.create({
    data: {
      id: uuidv4(),
      name: name.trim(),
      code: code || null,
      address: address ?? undefined,
      contact_phone: contact_phone || null,
      contact_email: contact_email || null,
      active: active !== false,
      is_primary: Boolean(is_primary),
      supported_carriers: supported_carriers ?? undefined,
      operating_hours: operating_hours ?? undefined,
    },
  });
  res.status(201).json({ warehouse });
});

// PUT /api/admin/warehouses/:id
router.put('/:id', async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const existing = await prisma.warehouses.findUnique({ where: { id } });
  if (!existing) {
    res.status(404).json({ error: 'Warehouse not found' });
    return;
  }
  const { name, code, address, contact_phone, contact_email, active, is_primary, supported_carriers, operating_hours } = req.body || {};
  if (is_primary) {
    await prisma.warehouses.updateMany({ where: { NOT: { id } }, data: { is_primary: false } });
  }
  const warehouse = await prisma.warehouses.update({
    where: { id },
    data: {
      ...(name !== undefined && { name: String(name).trim() }),
      ...(code !== undefined && { code }),
      ...(address !== undefined && { address }),
      ...(contact_phone !== undefined && { contact_phone }),
      ...(contact_email !== undefined && { contact_email }),
      ...(active !== undefined && { active: Boolean(active) }),
      ...(is_primary !== undefined && { is_primary: Boolean(is_primary) }),
      ...(supported_carriers !== undefined && { supported_carriers }),
      ...(operating_hours !== undefined && { operating_hours }),
      updated_at: new Date(),
    },
  });
  res.json({ warehouse });
});

// DELETE /api/admin/warehouses/:id — soft deactivate
router.delete('/:id', async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const warehouse = await prisma.warehouses.update({
    where: { id },
    data: { active: false, updated_at: new Date() },
  }).catch(() => null);
  if (!warehouse) {
    res.status(404).json({ error: 'Warehouse not found' });
    return;
  }
  res.json({ warehouse });
});

export default router;
