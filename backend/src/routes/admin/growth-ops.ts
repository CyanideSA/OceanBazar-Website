import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../lib/prisma';
import { requireAdmin, requireRole } from '../../middleware/auth';
import { canViewProfitAndFinance } from '../../middleware/rbac';
import { getRedisClient } from '../../cache/redisClient';
import { getGrowthOpsConfig, saveGrowthOpsConfig } from '../../services/growthOpsConfigService';
import { notifyTelegramOrderEvent, sendTestTelegramAlert } from '../../services/telegramService';
import { notifyCustomerOrderSms, sendBdSms } from '../../services/bdSmsService';
import { checkPhoneFraud, normalizeBdPhone11 } from '../../services/fraudCheckService';
import { pingIndexNowForPath } from '../../services/indexNowService';
import {
  DEFAULT_BANGLISH_SYNONYMS,
  ensureDefaultSynonymsSeeded,
  invalidateSynonymCache,
} from '../../services/banglishSearchService';
import { createOrder as bookSteadfastOrder, isSteadfastConfigured } from '../../services/steadfastService';
import { enrollAccountForCatalogNewsletter, rebuildCatalogEdition } from '../../services/catalogNewsletter';
import { sendMail, emailWrapper } from '../../services/emailService';
import { generateEntityId, formatOrderNumber } from '../../utils/hexId';
import { findOrCreateGuestCustomer } from '../../services/guestCustomerService';
import { SETTLED_REVENUE_WHERE } from '../../services/orderLifecycleService';
import { emitAdminEvent } from '../../lib/adminEvents';

const router = Router();
router.use(requireAdmin);

const BACKUP_DIR = process.env.BACKUP_DIR || '/var/backups/bloomingbuy';
const REDIRECT_MAP_CACHE_KEY = 'url_redirects:map:v1';

// ─── 1. Central Growth/Ops Config (Telegram, BD SMS, Pixels, Fraud Caps, Default Costs) ──
router.get('/config', requireRole('super_admin', 'admin'), async (_req: Request, res: Response) => {
  try {
    const config = await getGrowthOpsConfig(true);
    res.json({ config });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'config_load_failed' });
  }
});

router.put('/config', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const updated = await saveGrowthOpsConfig(req.body || {});
    res.json({ ok: true, config: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'config_save_failed' });
  }
});

router.post('/telegram/test', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const { botToken, chatIds } = req.body || {};
    const parsedChats = Array.isArray(chatIds)
      ? chatIds.map((x: unknown) => String(x).trim()).filter(Boolean)
      : typeof chatIds === 'string'
        ? chatIds.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined;
    const result = await sendTestTelegramAlert({ botToken, chatIds: parsedChats });
    res.json({ ok: result.sent > 0, ...result });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'telegram_test_failed' });
  }
});

router.post('/sms/test', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const { phone, message } = req.body || {};
    if (!phone) {
      res.status(400).json({ error: 'phone is required' });
      return;
    }
    const result = await sendBdSms(
      String(phone),
      String(message || 'Test SMS from Blooming Buy Admin CRM — your SMS gateway is working!'),
      'admin_test',
    );
    res.json({ ok: result.sent, ...result });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'sms_test_failed' });
  }
});

// ─── 2. Multi-Courier Fraud Check & Blocked Phones ───────────────────────────
router.get('/fraud-check/:phone', async (req: Request, res: Response) => {
  try {
    const phone = String(req.params.phone || '');
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const report = await checkPhoneFraud(phone, { forceRefresh });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'fraud_check_failed' });
  }
});

router.get('/blocked-phones', async (_req: Request, res: Response) => {
  try {
    const items = await prisma.blockedPhone.findMany({ orderBy: { createdAt: 'desc' }, take: 300 });
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'blocked_phones_load_failed' });
  }
});

router.post('/blocked-phones', async (req: Request, res: Response) => {
  try {
    const phone = normalizeBdPhone11(req.body?.phone);
    if (!/^01\d{9}$/.test(phone)) {
      res.status(400).json({ error: 'Valid 11-digit BD phone number (01XXXXXXXXX) required' });
      return;
    }
    const reason = String(req.body?.reason || 'Fake / repeat cancelled order').trim();
    const item = await prisma.blockedPhone.upsert({
      where: { phone },
      create: {
        id: uuidv4(),
        phone,
        reason,
        blockedBy: String(req.admin?.adminId || 'admin'),
        active: true,
      },
      update: { reason, active: true, blockedBy: String(req.admin?.adminId || 'admin') },
    });
    res.status(201).json({ ok: true, item });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'block_phone_failed' });
  }
});

router.delete('/blocked-phones/:id', async (req: Request, res: Response) => {
  try {
    await prisma.blockedPhone.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'unblock_phone_failed' });
  }
});

// ─── 3. Incomplete Orders (Capture, Contacted, 1-Click Convert) ──────────────
router.get('/incomplete-orders', async (req: Request, res: Response) => {
  try {
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim();
    const where: any = {};
    if (status && status !== 'all') where.status = status;
    else where.status = { in: ['new', 'contacted'] };
    if (search) {
      where.OR = [
        { phone: { contains: search, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
      ];
    }
    const items = await prisma.incompleteOrder.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 150,
    });
    res.json({
      items: items.map((x) => ({ ...x, subtotal: Number(x.subtotal || 0) })),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'incomplete_orders_failed' });
  }
});

router.patch('/incomplete-orders/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { status, staffNote } = req.body || {};
    const updated = await prisma.incompleteOrder.update({
      where: { id },
      data: {
        ...(status ? { status: String(status) } : {}),
        ...(staffNote !== undefined ? { staffNote: String(staffNote) } : {}),
      },
    });
    res.json({ ok: true, item: { ...updated, subtotal: Number(updated.subtotal || 0) } });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'incomplete_update_failed' });
  }
});

router.delete('/incomplete-orders/:id', async (req: Request, res: Response) => {
  try {
    await prisma.incompleteOrder.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'incomplete_delete_failed' });
  }
});

router.post('/incomplete-orders/:id/convert', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const inc = await prisma.incompleteOrder.findUnique({ where: { id } });
    if (!inc) {
      res.status(404).json({ error: 'Incomplete order not found' });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) && req.body.items.length > 0
      ? req.body.items
      : Array.isArray(inc.items)
        ? (inc.items as any[])
        : [];

    const shippingFee = Number(req.body?.shippingFee ?? (String(inc.district || '').toLowerCase().includes('dhaka') ? 70 : 130));
    const customerName = String(req.body?.customerName || inc.customerName || 'Phone Customer').trim();
    const address = String(req.body?.address || inc.address || 'Address confirmed by phone').trim();
    const district = String(req.body?.district || inc.district || 'Dhaka').trim();
    const thana = String(req.body?.thana || inc.thana || district).trim();
    const email = String(req.body?.email || inc.email || '').trim();

    const user = await findOrCreateGuestCustomer({
      name: customerName,
      email: email || `${inc.phone}@guest.bloomingbuy.shop`,
      phone: inc.phone,
    });

    if (email && !email.endsWith('@guest.bloomingbuy.shop')) {
      enrollAccountForCatalogNewsletter({ email, userId: user.id, name: customerName }).catch(() => {});
    }

    const savedAddr = await prisma.savedAddress.create({
      data: { userId: user.id, label: 'Phone Confirmed', line1: address, city: thana, district },
    });

    // Resolve product pricing & unitCost snapshots
    const orderLines: Array<{
      productId: string;
      variantId: string | null;
      productTitle: string;
      productImage: string | null;
      unitPrice: number;
      unitCost: number | null;
      quantity: number;
      lineTotal: number;
    }> = [];

    for (const line of rawItems) {
      const pid = String(line.productId || line.id || '');
      if (!pid) continue;
      const prod = await prisma.product.findUnique({
        where: { id: pid },
        include: { pricing: true, productAssets: { orderBy: { isPrimary: 'desc' }, take: 1 } },
      });
      if (!prod) continue;
      const retail = prod.pricing.find((p) => p.customerType === 'retail') || prod.pricing[0];
      const qty = Math.max(1, Math.floor(Number(line.quantity || line.qty || 1)));
      const unitPrice = Number(line.unitPrice ?? line.price ?? retail?.price ?? 0);
      orderLines.push({
        productId: prod.id,
        variantId: line.variantId ? String(line.variantId) : null,
        productTitle: line.title || prod.titleEn,
        productImage: prod.productAssets[0]?.url || line.image || null,
        unitPrice,
        unitCost: prod.costPrice != null ? Number(prod.costPrice) : null,
        quantity: qty,
        lineTotal: unitPrice * qty,
      });
    }

    if (orderLines.length === 0) {
      res.status(400).json({ error: 'No valid products found in incomplete order to convert.' });
      return;
    }

    const subtotal = orderLines.reduce((s, l) => s + l.lineTotal, 0);
    const total = subtotal + shippingFee;
    const cfg = await getGrowthOpsConfig();
    const orderId = generateEntityId();
    const orderNumber = formatOrderNumber(orderId);

    const order = await prisma.order.create({
      data: {
        id: orderId,
        orderNumber,
        userId: user.id,
        status: 'confirmed',
        customerType: 'retail',
        subtotal,
        discount: 0,
        gst: 0,
        shippingFee,
        serviceFee: 0,
        total,
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        packagingCost: cfg.defaultCosts.packagingCost,
        courierCost: shippingFee,
        source: 'incomplete_converted',
        shippingAddressId: savedAddr.id,
        internalNotes: `Converted from incomplete checkout by admin #${req.admin?.adminId}`,
        items: { create: orderLines },
        timeline: {
          create: {
            status: 'confirmed',
            note: 'Converted from Incomplete Order Capture by staff',
            actorId: String(req.admin?.adminId || ''),
            actorType: 'admin',
          },
        },
      },
    });

    await prisma.incompleteOrder.update({
      where: { id: inc.id },
      data: { status: 'converted', convertedOrderId: order.id },
    });

    emitAdminEvent('order:created', { id: order.id, orderNumber, total, source: 'incomplete_converted' });
    notifyTelegramOrderEvent('new_order', {
      orderId: order.id,
      orderNumber,
      customerName,
      customerPhone: inc.phone,
      customerAddress: `${address}, ${thana}, ${district}`,
      total,
      paymentMethod: 'COD',
      source: 'Converted Incomplete Order',
      items: orderLines.map((l) => ({ title: l.productTitle, quantity: l.quantity, unitPrice: l.unitPrice })),
    }).catch(() => {});

    res.status(201).json({ ok: true, order: { id: order.id, orderNumber, total } });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'convert_incomplete_failed' });
  }
});

// ─── 4. Manual Phone Order (+ New Order) & Catalog Email Broadcast ───────────
router.post('/orders/manual', async (req: Request, res: Response) => {
  try {
    const {
      customerName,
      phone,
      email,
      address,
      district,
      thana,
      items,
      shippingFee,
      discount,
      notes,
      internalNotes,
      status,
      enrollNewsletter,
    } = req.body || {};

    const cleanPhone = normalizeBdPhone11(phone);
    if (!customerName?.trim() || !/^01\d{9}$/.test(cleanPhone) || !address?.trim()) {
      res.status(400).json({ error: 'Customer name, valid 11-digit BD phone, and address are required' });
      return;
    }
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one product item is required' });
      return;
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const user = await findOrCreateGuestCustomer({
      name: String(customerName).trim(),
      email: cleanEmail || `${cleanPhone}@guest.bloomingbuy.shop`,
      phone: cleanPhone,
    });

    if (cleanEmail && enrollNewsletter !== false) {
      enrollAccountForCatalogNewsletter({ email: cleanEmail, userId: user.id, name: customerName }).catch(() => {});
    }

    const savedAddr = await prisma.savedAddress.create({
      data: {
        userId: user.id,
        label: 'Manual Order Address',
        line1: String(address).trim(),
        city: String(thana || district || 'Dhaka').trim(),
        district: String(district || 'Dhaka').trim(),
      },
    });

    const lines: any[] = [];
    for (const raw of items) {
      const prod = await prisma.product.findUnique({
        where: { id: String(raw.productId) },
        include: { pricing: true, productAssets: { orderBy: { isPrimary: 'desc' }, take: 1 } },
      });
      if (!prod) continue;
      const retail = prod.pricing.find((p) => p.customerType === 'retail') || prod.pricing[0];
      const qty = Math.max(1, Math.floor(Number(raw.quantity) || 1));
      const unitPrice = Number(raw.unitPrice ?? retail?.price ?? 0);
      lines.push({
        productId: prod.id,
        variantId: raw.variantId || null,
        productTitle: prod.titleEn,
        productImage: prod.productAssets[0]?.url || null,
        unitPrice,
        unitCost: prod.costPrice != null ? Number(prod.costPrice) : null,
        quantity: qty,
        lineTotal: unitPrice * qty,
      });
    }

    if (lines.length === 0) {
      res.status(400).json({ error: 'No valid products selected' });
      return;
    }

    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const disc = Math.max(0, Number(discount) || 0);
    const ship = Math.max(0, Number(shippingFee ?? 70));
    const total = Math.max(0, subtotal - disc + ship);
    const cfg = await getGrowthOpsConfig();
    const orderId = generateEntityId();
    const orderNumber = formatOrderNumber(orderId);

    const order = await prisma.order.create({
      data: {
        id: orderId,
        orderNumber,
        userId: user.id,
        status: String(status || 'confirmed'),
        customerType: 'retail',
        subtotal,
        discount: disc,
        gst: 0,
        shippingFee: ship,
        serviceFee: 0,
        total,
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        packagingCost: cfg.defaultCosts.packagingCost,
        courierCost: ship,
        source: 'manual_phone',
        shippingAddressId: savedAddr.id,
        notes: notes ? String(notes).trim() : null,
        internalNotes: internalNotes ? String(internalNotes).trim() : `Manual order created by admin #${req.admin?.adminId}`,
        items: { create: lines },
        timeline: {
          create: {
            status: String(status || 'confirmed'),
            note: 'Manual phone order created in Admin CRM',
            actorId: String(req.admin?.adminId || ''),
            actorType: 'admin',
          },
        },
      },
    });

    emitAdminEvent('order:created', { id: order.id, orderNumber, total, source: 'manual_phone' });
    notifyTelegramOrderEvent('new_order', {
      orderId: order.id,
      orderNumber,
      customerName: String(customerName).trim(),
      customerPhone: cleanPhone,
      customerAddress: `${address}, ${thana || ''}, ${district || ''}`,
      total,
      paymentMethod: 'COD',
      source: 'Manual Phone Order',
      items: lines.map((l) => ({ title: l.productTitle, quantity: l.quantity, unitPrice: l.unitPrice })),
    }).catch(() => {});

    notifyCustomerOrderSms('received', {
      phone: cleanPhone,
      customerName: String(customerName).trim(),
      orderNumber,
      total,
    }).catch(() => {});

    res.status(201).json({ ok: true, order: { id: order.id, orderNumber, total, newsletterEnrolled: Boolean(cleanEmail) } });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'manual_order_failed' });
  }
});

// POST /api/admin/growth-ops/catalog-broadcast — Preview or Broadcast Branded Catalog Email via Brevo
router.post('/catalog-broadcast', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const mode = String(req.body?.mode || 'preview'); // 'preview' | 'send'
    const customSubject = String(req.body?.subject || 'Blooming Buy — New Curated Catalog & Featured Offers').trim();
    const edition = await rebuildCatalogEdition();

    // Collect deduplicated subscriber emails from catalog_newsletter_subscribers + customers with emails
    const subRows = await prisma.$queryRaw<Array<{ email: string }>>`
      SELECT DISTINCT LOWER(TRIM(email)) AS email
      FROM (
        SELECT email FROM catalog_newsletter_subscribers
        UNION
        SELECT email FROM users WHERE email IS NOT NULL AND email NOT LIKE '%@guest.bloomingbuy.shop'
      ) t
      WHERE email IS NOT NULL AND email LIKE '%@%.%'
      LIMIT 1000
    `.catch(() => []);

    if (mode === 'preview') {
      res.json({
        ok: true,
        subject: customSubject,
        productCount: edition.productCount,
        recipientCount: subRows.length,
        htmlPreview: emailWrapper(edition.html),
      });
      return;
    }

    let sent = 0;
    let failed = 0;
    const html = emailWrapper(edition.html);
    for (const row of subRows) {
      try {
        await sendMail(row.email, customSubject, html, 'catalog_broadcast');
        sent += 1;
      } catch {
        failed += 1;
      }
    }

    res.json({ ok: true, sent, failed, recipientCount: subRows.length, productCount: edition.productCount });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'catalog_broadcast_failed' });
  }
});

// ─── 5. Order Operations: Edit, Profit Breakdown, 1-Click Steadfast, Thermal Label, 30-Day Trash ──
router.patch('/orders/:id/edit', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.order.findUnique({
      where: { id },
      include: { items: true, shippingAddress: true },
    });
    if (!existing) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const {
      status,
      onHold,
      notes,
      internalNotes,
      shippingFee,
      discount,
      packagingCost,
      courierCost,
      paymentFee,
      addressLine1,
      city,
      district,
      items,
    } = req.body || {};

    // Update shipping address inline if edited
    if (existing.shippingAddressId && (addressLine1 || city || district)) {
      await prisma.savedAddress.update({
        where: { id: existing.shippingAddressId },
        data: {
          ...(addressLine1 ? { line1: String(addressLine1).trim() } : {}),
          ...(city ? { city: String(city).trim() } : {}),
          ...(district ? { district: String(district).trim() } : {}),
        },
      });
    }

    let newSubtotal = Number(existing.subtotal);
    if (Array.isArray(items) && items.length > 0) {
      newSubtotal = 0;
      for (const it of items) {
        if (!it.id) continue;
        const qty = Math.max(1, Math.floor(Number(it.quantity) || 1));
        const price = Math.max(0, Number(it.unitPrice) || 0);
        const lineTotal = qty * price;
        newSubtotal += lineTotal;
        await prisma.orderItem.update({
          where: { id: Number(it.id) },
          data: { quantity: qty, unitPrice: price, lineTotal },
        });
      }
    }

    const newShip = shippingFee !== undefined ? Math.max(0, Number(shippingFee)) : Number(existing.shippingFee);
    const newDisc = discount !== undefined ? Math.max(0, Number(discount)) : Number(existing.discount);
    const newTotal = Math.max(0, newSubtotal - newDisc + newShip + Number(existing.serviceFee || 0) - Number(existing.obDiscount || 0));

    const canEditCosts = canViewProfitAndFinance(req.admin?.role);

    const updated = await prisma.order.update({
      where: { id },
      data: {
        ...(status ? { status: String(status) } : {}),
        ...(typeof onHold === 'boolean' ? { onHold } : {}),
        ...(notes !== undefined ? { notes: String(notes) } : {}),
        ...(internalNotes !== undefined ? { internalNotes: String(internalNotes) } : {}),
        subtotal: newSubtotal,
        shippingFee: newShip,
        discount: newDisc,
        total: newTotal,
        ...(canEditCosts && packagingCost !== undefined ? { packagingCost: Math.max(0, Number(packagingCost)) } : {}),
        ...(canEditCosts && courierCost !== undefined ? { courierCost: Math.max(0, Number(courierCost)) } : {}),
        ...(canEditCosts && paymentFee !== undefined ? { paymentFee: Math.max(0, Number(paymentFee)) } : {}),
      },
      include: { items: true, shippingAddress: true, user: { select: { name: true, phone: true, email: true } } },
    });

    await prisma.orderTimeline.create({
      data: {
        orderId: id,
        status: updated.status,
        note: `Order details edited by staff #${req.admin?.adminId}`,
        actorId: String(req.admin?.adminId || ''),
        actorType: 'admin',
      },
    });

    if (status === 'cancelled' && existing.status !== 'cancelled') {
      notifyTelegramOrderEvent('order_cancelled', {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        customerName: updated.user?.name || 'Customer',
        customerPhone: updated.user?.phone,
        total: Number(updated.total),
        items: updated.items.map((i) => ({ title: i.productTitle, quantity: i.quantity, unitPrice: Number(i.unitPrice) })),
        reason: internalNotes || 'Cancelled by Admin CRM',
      }).catch(() => {});
    }
    if (status === 'delivered' && existing.status !== 'delivered') {
      notifyCustomerOrderSms('delivered', {
        phone: updated.user?.phone,
        customerName: updated.user?.name,
        orderNumber: updated.orderNumber,
        total: Number(updated.total),
      }).catch(() => {});
    }

    res.json({ ok: true, order: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'order_edit_failed' });
  }
});

// GET /api/admin/growth-ops/orders/:id/profit — Strict RBAC (403 for Moderator!)
router.get('/orders/:id/profit', async (req: Request, res: Response) => {
  try {
    if (!canViewProfitAndFinance(req.admin?.role)) {
      res.status(403).json({ error: 'Profit & cost data is restricted for your role.' });
      return;
    }
    const id = String(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: { include: { product: { select: { costPrice: true } }, variant: { select: { costPrice: true } } } },
        user: { select: { id: true, name: true, phone: true, email: true } },
      },
    });
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const cfg = await getGrowthOpsConfig();
    const revenue = Number(order.total || 0);
    const subtotal = Number(order.subtotal || 0);
    const cogs = order.items.reduce((sum, it) => {
      const unitCost = Number(it.unitCost ?? it.variant?.costPrice ?? it.product?.costPrice ?? 0);
      return sum + unitCost * it.quantity;
    }, 0);
    const courierCost = Number(order.courierCost || order.shippingFee || cfg.defaultCosts.defaultCourierCost);
    const packagingCost = Number(order.packagingCost || cfg.defaultCosts.packagingCost);
    const codCharge =
      Number(order.paymentFee || 0) ||
      (order.paymentMethod === 'cod' ? Math.round((revenue * cfg.defaultCosts.codFeePercent) / 100) : 0);
    const netProfit = revenue - cogs - courierCost - packagingCost - codCharge;
    const marginPct = revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0;

    // Past order count for this customer
    const pastOrders = await prisma.order.findMany({
      where: { userId: order.userId, deletedAt: null, id: { not: order.id } },
      select: { status: true },
    });

    res.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      revenue,
      subtotal,
      cogs,
      courierCost,
      packagingCost,
      codCharge,
      netProfit,
      marginPct,
      pastOrdersCount: pastOrders.length,
      pastDeliveredCount: pastOrders.filter((o) => o.status === 'delivered').length,
      customer: order.user,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'order_profit_failed' });
  }
});

// POST /api/admin/growth-ops/orders/:id/book-steadfast — 1-Click Courier Booking with Weight
router.post('/orders/:id/book-steadfast', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const weightKg = Math.max(0.1, Number(req.body?.weightKg || req.body?.weight || 0.5));
    const note = String(req.body?.note || '').trim();

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        shippingAddress: true,
        user: { select: { name: true, phone: true, email: true } },
      },
    });
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (!isSteadfastConfigured()) {
      res.status(503).json({ error: 'Steadfast API credentials are not configured on server.' });
      return;
    }

    const addressText = order.shippingAddress
      ? [order.shippingAddress.line1, order.shippingAddress.line2, order.shippingAddress.city, order.shippingAddress.district]
          .filter(Boolean)
          .join(', ')
      : 'Dhaka, Bangladesh';
    const codAmount = order.paymentStatus === 'paid' ? 0 : Math.round(Number(order.total || 0));
    const itemDesc = order.items.map((i) => `${i.productTitle} x${i.quantity}`).join(', ').slice(0, 240);

    const booked = await bookSteadfastOrder({
      invoice: order.orderNumber,
      recipient_name: order.user?.name || 'Blooming Buy Customer',
      recipient_phone: order.user?.phone || '',
      recipient_address: addressText,
      cod_amount: codAmount,
      note: note || order.notes || `Weight: ${weightKg}kg`,
      item_description: itemDesc,
      total_lot: order.items.reduce((s, i) => s + i.quantity, 0),
    });

    if (!booked.success) {
      res.status(400).json({ error: booked.message || 'Steadfast booking failed', raw: booked.raw });
      return;
    }

    await prisma.courier_shipments.create({
      data: {
        id: uuidv4(),
        order_id: order.id,
        courier_provider: 'steadfast',
        consignment_id: booked.consignment_id ? String(booked.consignment_id) : null,
        tracking_code: booked.tracking_code || null,
        courier_status: booked.status || 'in_review',
        internal_status: 'shipped',
        delivery_fee: booked.delivery_fee ?? Number(order.shippingFee || 0),
        cod_amount: codAmount,
        recipient_name: order.user?.name || null,
        recipient_phone: order.user?.phone || null,
        recipient_address: addressText,
        recipient_city: order.shippingAddress?.city || null,
        weight: weightKg,
        note: note || null,
        courier_response: booked.raw || {},
      },
    });

    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'shipped',
        trackingNumber: booked.tracking_code ? booked.tracking_code.slice(0, 16) : order.trackingNumber,
        courierCost: booked.delivery_fee ?? Number(order.courierCost || order.shippingFee || 0),
      },
    });

    await prisma.orderTimeline.create({
      data: {
        orderId: order.id,
        status: 'shipped',
        note: `Booked to Steadfast (Tracking: ${booked.tracking_code || booked.consignment_id}, Weight: ${weightKg}kg)`,
        actorId: String(req.admin?.adminId || ''),
        actorType: 'admin',
      },
    });

    notifyCustomerOrderSms('shipped', {
      phone: order.user?.phone,
      customerName: order.user?.name,
      orderNumber: order.orderNumber,
      total: Number(order.total),
      trackingCode: booked.tracking_code,
    }).catch(() => {});

    res.json({
      ok: true,
      consignmentId: booked.consignment_id,
      trackingCode: booked.tracking_code,
      trackingLink: booked.tracking_link,
      deliveryFee: booked.delivery_fee,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'steadfast_booking_failed' });
  }
});

// GET /api/admin/growth-ops/orders/:id/thermal-label — Print-Ready 4x6" Thermal Parcel Label HTML
router.get('/orders/:id/thermal-label', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        shippingAddress: true,
        user: { select: { name: true, phone: true } },
      },
    });
    if (!order) {
      res.status(404).send('Order not found');
      return;
    }
    const shipment = await prisma.courier_shipments.findFirst({
      where: { order_id: id },
      orderBy: { created_at: 'desc' },
    });
    const tracking = shipment?.tracking_code || order.trackingNumber || order.orderNumber;
    const cod = order.paymentStatus === 'paid' ? 0 : Math.round(Number(order.total || 0));
    const addr = order.shippingAddress
      ? [order.shippingAddress.line1, order.shippingAddress.city, order.shippingAddress.district].filter(Boolean).join(', ')
      : '—';
    const itemsHtml = order.items
      .map((i) => `<li>${i.productTitle} <b>× ${i.quantity}</b></li>`)
      .join('');

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Parcel Label ${order.orderNumber}</title>
<style>
  @page { size: 4in 6in; margin: 6mm; }
  body { font-family: system-ui, -apple-system, sans-serif; width: 3.6in; margin: 0 auto; color: #111; font-size: 12px; }
  .box { border: 2px solid #4B004B; border-radius: 8px; padding: 10px; }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 8px; }
  .brand { font-size: 16px; font-weight: 900; color: #4B004B; letter-spacing: 0.04em; }
  .cod { background: #111; color: #fff; padding: 6px 10px; border-radius: 6px; font-size: 15px; font-weight: 900; text-align: center; margin: 8px 0; }
  .barcode { font-family: 'Courier New', monospace; font-size: 20px; font-weight: 900; letter-spacing: 3px; text-align: center; border: 1px dashed #444; padding: 8px; margin: 8px 0; }
  ul { margin: 4px 0 0; padding-left: 16px; }
  @media print { .no-print { display: none; } }
</style></head>
<body>
  <div class="box">
    <div class="head">
      <div class="brand">BLOOMING BUY</div>
      <div><b>#${order.orderNumber}</b></div>
    </div>
    <div><b>SHIP TO:</b></div>
    <div style="font-size:14px;font-weight:800;margin-top:2px;">${order.user?.name || 'Customer'}</div>
    <div style="font-size:13px;font-weight:700;">📞 ${order.user?.phone || '—'}</div>
    <div style="margin-top:3px;line-height:1.35;">${addr}</div>
    <div class="cod">${cod > 0 ? `COD COLLECT: ৳${cod.toLocaleString('en-BD')}` : 'PREPAID (৳0 COD)'}</div>
    <div class="barcode">${tracking}</div>
    ${shipment?.consignment_id ? `<div style="text-align:center;font-size:11px;">Steadfast CID: <b>${shipment.consignment_id}</b></div>` : ''}
    <div style="margin-top:8px;border-top:1px solid #ddd;padding-top:6px;">
      <b>ITEMS (${order.items.reduce((s, i) => s + i.quantity, 0)}):</b>
      <ul>${itemsHtml}</ul>
    </div>
    <div style="margin-top:8px;font-size:10px;color:#555;text-align:center;">bloomingbuy.shop · Thank you for shopping with us!</div>
  </div>
  <div class="no-print" style="text-align:center;margin-top:10px;">
    <button onclick="window.print()" style="padding:8px 18px;background:#4B004B;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer;">Print Thermal Label</button>
  </div>
</body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    res.status(500).send((err as Error)?.message || 'label_failed');
  }
});

// 30-Day Order Trash
router.get('/orders/trash', async (_req: Request, res: Response) => {
  try {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const items = await prisma.order.findMany({
      where: { deletedAt: { not: null, gte: cutoff } },
      orderBy: { deletedAt: 'desc' },
      include: { user: { select: { name: true, phone: true } }, items: true },
      take: 100,
    });
    res.json({
      items: items.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        total: Number(o.total),
        customerName: o.user?.name,
        customerPhone: o.user?.phone,
        itemCount: o.items.length,
        deletedAt: o.deletedAt,
        deletedBy: o.deletedBy,
        daysLeft: o.deletedAt
          ? Math.max(0, 30 - Math.floor((Date.now() - o.deletedAt.getTime()) / (24 * 60 * 60 * 1000)))
          : 30,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'trash_load_failed' });
  }
});

router.post('/orders/:id/trash', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    await prisma.order.update({
      where: { id },
      data: { deletedAt: new Date(), deletedBy: String(req.admin?.adminId || 'admin') },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'trash_failed' });
  }
});

router.post('/orders/:id/restore', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    await prisma.order.update({
      where: { id },
      data: { deletedAt: null, deletedBy: null },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'restore_failed' });
  }
});

// ─── 6. Automated Net P&L & Expenses Ledger (STRICT: super_admin / admin / finance ONLY) ──
router.get('/pnl', requireRole('super_admin', 'admin', 'finance'), async (req: Request, res: Response) => {
  try {
    const preset = String(req.query.preset || 'month');
    const now = new Date();
    let fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
    let toDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (preset === 'today') {
      fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    } else if (preset === '7d') {
      fromDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    } else if (preset === '30d') {
      fromDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    } else if (preset === 'custom' && req.query.from) {
      fromDate = new Date(String(req.query.from));
      if (req.query.to) {
        toDate = new Date(String(req.query.to));
        toDate.setHours(23, 59, 59, 999);
      }
    }

    const cfg = await getGrowthOpsConfig();
    const [orders, expenses] = await Promise.all([
      prisma.order.findMany({
        where: {
          ...SETTLED_REVENUE_WHERE,
          createdAt: { gte: fromDate, lte: toDate },
        },
        include: {
          items: { include: { product: { select: { id: true, titleEn: true, costPrice: true } }, variant: { select: { costPrice: true } } } },
        },
      }),
      prisma.businessExpense.findMany({
        where: { date: { gte: fromDate, lte: toDate } },
        orderBy: { date: 'desc' },
      }),
    ]);

    let revenue = 0;
    let cogs = 0;
    let courierFees = 0;
    let packagingFees = 0;
    let codPaymentFees = 0;
    const productStats = new Map<string, { productId: string; title: string; units: number; revenue: number; cogs: number; profit: number }>();

    for (const o of orders) {
      const oRev = Number(o.total || 0);
      revenue += oRev;
      const oCourier = Number(o.courierCost || o.shippingFee || 0);
      const oPack = Number(o.packagingCost || cfg.defaultCosts.packagingCost);
      const oPayFee =
        Number(o.paymentFee || 0) ||
        (o.paymentMethod === 'cod' ? Math.round((oRev * cfg.defaultCosts.codFeePercent) / 100) : 0);
      courierFees += oCourier;
      packagingFees += oPack;
      codPaymentFees += oPayFee;

      for (const it of o.items) {
        const uCost = Number(it.unitCost ?? it.variant?.costPrice ?? it.product?.costPrice ?? 0);
        const lineCogs = uCost * it.quantity;
        const lineRev = Number(it.lineTotal || 0);
        cogs += lineCogs;

        const existing = productStats.get(it.productId) || {
          productId: it.productId,
          title: it.product?.titleEn || it.productTitle,
          units: 0,
          revenue: 0,
          cogs: 0,
          profit: 0,
        };
        existing.units += it.quantity;
        existing.revenue += lineRev;
        existing.cogs += lineCogs;
        existing.profit += lineRev - lineCogs;
        productStats.set(it.productId, existing);
      }
    }

    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const expensesByCategory: Record<string, number> = {};
    for (const e of expenses) {
      expensesByCategory[e.category] = (expensesByCategory[e.category] || 0) + Number(e.amount || 0);
    }

    const grossProfit = revenue - cogs;
    const netProfit = revenue - cogs - courierFees - packagingFees - codPaymentFees - totalExpenses;
    const netMarginPct = revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0;

    const leaderboard = [...productStats.values()].map((p) => ({
      ...p,
      marginPct: p.revenue > 0 ? Math.round((p.profit / p.revenue) * 1000) / 10 : 0,
    }));

    const mostProfitable = [...leaderboard].sort((a, b) => b.profit - a.profit).slice(0, 8);
    const nearLoss = [...leaderboard].sort((a, b) => a.marginPct - b.marginPct).slice(0, 8);

    res.json({
      period: { preset, from: fromDate.toISOString(), to: toDate.toISOString() },
      orderCount: orders.length,
      revenue,
      cogs,
      grossProfit,
      courierFees,
      packagingFees,
      codPaymentFees,
      totalExpenses,
      expensesByCategory,
      netProfit,
      netMarginPct,
      mostProfitable,
      nearLoss,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'pnl_failed' });
  }
});

router.get('/expenses', requireRole('super_admin', 'admin', 'finance'), async (req: Request, res: Response) => {
  try {
    const category = String(req.query.category || '').trim();
    const where: any = {};
    if (category && category !== 'all') where.category = category;
    const items = await prisma.businessExpense.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });
    res.json({ items: items.map((e) => ({ ...e, amount: Number(e.amount) })) });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'expenses_load_failed' });
  }
});

router.post('/expenses', requireRole('super_admin', 'admin', 'finance'), async (req: Request, res: Response) => {
  try {
    const { date, category, title, amount, note, receiptUrl } = req.body || {};
    if (!title?.trim() || !category || !Number.isFinite(Number(amount))) {
      res.status(400).json({ error: 'category, title, and numeric amount are required' });
      return;
    }
    const created = await prisma.businessExpense.create({
      data: {
        id: uuidv4(),
        date: date ? new Date(String(date)) : new Date(),
        category: String(category),
        title: String(title).trim(),
        amount: Math.max(0, Number(amount)),
        note: note ? String(note).trim() : null,
        receiptUrl: receiptUrl ? String(receiptUrl).trim() : null,
        createdBy: String(req.admin?.adminId || 'admin'),
      },
    });
    res.status(201).json({ ok: true, item: { ...created, amount: Number(created.amount) } });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'expense_create_failed' });
  }
});

router.delete('/expenses/:id', requireRole('super_admin', 'admin', 'finance'), async (req: Request, res: Response) => {
  try {
    await prisma.businessExpense.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'expense_delete_failed' });
  }
});

// ─── 7. Predictive Stock Management ──────────────────────────────────────────
router.get('/stock-forecast', async (_req: Request, res: Response) => {
  try {
    const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [products, soldRows] = await Promise.all([
      prisma.product.findMany({
        where: { status: { not: 'deleted' } },
        select: {
          id: true,
          titleEn: true,
          titleBn: true,
          sku: true,
          stock: true,
          lowStockThreshold: true,
          costPrice: true,
          createdAt: true,
          pricing: { where: { customerType: 'retail' }, select: { price: true }, take: 1 },
          productAssets: { where: { assetType: 'image' }, orderBy: { isPrimary: 'desc' }, take: 1, select: { url: true } },
        },
        orderBy: { stock: 'asc' },
      }),
      prisma.orderItem.groupBy({
        by: ['productId'],
        where: {
          order: {
            deletedAt: null,
            status: { notIn: ['cancelled', 'returned'] },
            createdAt: { gte: since30 },
          },
        },
        _sum: { quantity: true },
      }),
    ]);

    const soldMap = new Map(soldRows.map((r) => [r.productId, Number(r._sum.quantity || 0)]));
    const items = products.map((p) => {
      const sold30d = soldMap.get(p.id) || 0;
      const dailyVelocity = Math.round((sold30d / 30) * 100) / 100;
      const daysRemaining = dailyVelocity > 0 ? Math.floor(p.stock / dailyVelocity) : p.stock > 0 ? 999 : 0;
      const suggestedReorderQty = dailyVelocity > 0 ? Math.max(0, Math.ceil(dailyVelocity * 30) - p.stock) : p.stock <= p.lowStockThreshold ? Math.max(10, p.lowStockThreshold * 2 - p.stock) : 0;
      const isOutOfStock = p.stock <= 0;
      const isLowStock = p.stock > 0 && p.stock <= (p.lowStockThreshold || 10);
      const isDeadStock = p.stock > 0 && sold30d === 0 && Date.now() - p.createdAt.getTime() > 14 * 24 * 60 * 60 * 1000;

      return {
        id: p.id,
        titleEn: p.titleEn,
        titleBn: p.titleBn,
        sku: p.sku,
        image: p.productAssets[0]?.url || null,
        stock: p.stock,
        lowStockThreshold: p.lowStockThreshold || 10,
        price: Number(p.pricing[0]?.price || 0),
        sold30d,
        dailyVelocity,
        daysRemaining,
        suggestedReorderQty,
        bucket: isOutOfStock ? 'out_of_stock' : isLowStock ? 'low_stock' : isDeadStock ? 'dead_stock' : 'healthy',
      };
    });

    res.json({
      summary: {
        totalSkus: items.length,
        outOfStock: items.filter((i) => i.bucket === 'out_of_stock').length,
        lowStock: items.filter((i) => i.bucket === 'low_stock').length,
        deadStock: items.filter((i) => i.bucket === 'dead_stock').length,
      },
      items,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'stock_forecast_failed' });
  }
});

// ─── 8. Enhanced Customer Directory 360 ──────────────────────────────────────
router.get('/customers-360', async (req: Request, res: Response) => {
  try {
    const filter = String(req.query.filter || 'all'); // all | repeat | high_return
    const search = String(req.query.search || '').trim();
    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where,
      take: 250,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        userType: true,
        createdAt: true,
        orders: {
          where: { deletedAt: null },
          select: { id: true, status: true, total: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    let items = users.map((u) => {
      const totalOrders = u.orders.length;
      const deliveredCount = u.orders.filter((o) => o.status === 'delivered').length;
      const returnedCount = u.orders.filter((o) => o.status === 'returned' || o.status === 'cancelled').length;
      const lifetimeSpend = u.orders
        .filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
        .reduce((s, o) => s + Number(o.total || 0), 0);
      const lastOrderDate = u.orders[0]?.createdAt || null;
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        userType: u.userType,
        totalOrders,
        deliveredCount,
        returnedCount,
        lifetimeSpend,
        lastOrderDate,
        isRepeatBuyer: totalOrders >= 2,
      };
    });

    if (filter === 'repeat') items = items.filter((c) => c.isRepeatBuyer);
    if (filter === 'high_return') items = items.filter((c) => c.returnedCount >= 2);
    items.sort((a, b) => b.lifetimeSpend - a.lifetimeSpend);

    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'customers_360_failed' });
  }
});

// ─── 9. Banglish Search Synonyms CRUD ────────────────────────────────────────
router.get('/synonyms', async (req: Request, res: Response) => {
  try {
    await ensureDefaultSynonymsSeeded();
    const search = String(req.query.search || '').trim();
    const where: any = search ? { term: { contains: search, mode: 'insensitive' } } : {};
    const items = await prisma.searchSynonym.findMany({ where, orderBy: { term: 'asc' }, take: 500 });
    res.json({ items, total: items.length });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'synonyms_load_failed' });
  }
});

router.post('/synonyms', async (req: Request, res: Response) => {
  try {
    const term = String(req.body?.term || '').trim().toLowerCase();
    const rawSyns = req.body?.synonyms;
    const synonyms = Array.isArray(rawSyns)
      ? rawSyns.map((s: unknown) => String(s).trim().toLowerCase()).filter(Boolean)
      : String(rawSyns || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

    if (!term || synonyms.length === 0) {
      res.status(400).json({ error: 'term and at least one synonym are required' });
      return;
    }

    const id = `syn_${Buffer.from(term).toString('hex').slice(0, 26)}`;
    const item = await prisma.searchSynonym.upsert({
      where: { term },
      create: { id, term, synonyms, locale: String(req.body?.locale || 'banglish'), active: true },
      update: { synonyms, active: req.body?.active !== false },
    });
    await invalidateSynonymCache();
    res.status(201).json({ ok: true, item });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'synonym_save_failed' });
  }
});

router.delete('/synonyms/:id', async (req: Request, res: Response) => {
  try {
    await prisma.searchSynonym.delete({ where: { id: String(req.params.id) } });
    await invalidateSynonymCache();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'synonym_delete_failed' });
  }
});

router.post('/synonyms/seed-defaults', async (_req: Request, res: Response) => {
  try {
    let added = 0;
    for (const s of DEFAULT_BANGLISH_SYNONYMS) {
      const term = s.term.trim().toLowerCase();
      const id = `syn_${Buffer.from(term).toString('hex').slice(0, 26)}`;
      await prisma.searchSynonym.upsert({
        where: { term },
        create: { id, term, synonyms: s.synonyms, locale: s.locale || 'banglish', active: true },
        update: {},
      });
      added += 1;
    }
    await invalidateSynonymCache();
    res.json({ ok: true, seeded: added });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'seed_failed' });
  }
});

// ─── 10. Landing Pages & Ads Pages CRUD ──────────────────────────────────────
router.get('/landing-pages', async (_req: Request, res: Response) => {
  try {
    const items = await prisma.landingPage.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { product: { select: { id: true, titleEn: true, titleBn: true } } },
    });
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_pages_load_failed' });
  }
});

router.post('/landing-pages', async (req: Request, res: Response) => {
  try {
    const { slug, productId, titleEn, titleBn, subtitleEn, subtitleBn, status, themeConfig, modulesConfig, metaPixelId, flashSaleId } = req.body || {};
    const cleanSlug = String(slug || titleEn || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!cleanSlug || !productId || !titleEn?.trim()) {
      res.status(400).json({ error: 'slug, productId, and titleEn are required' });
      return;
    }
    const created = await prisma.landingPage.create({
      data: {
        id: uuidv4(),
        slug: cleanSlug,
        productId: String(productId),
        titleEn: String(titleEn).trim(),
        titleBn: titleBn ? String(titleBn).trim() : null,
        subtitleEn: subtitleEn ? String(subtitleEn).trim() : null,
        subtitleBn: subtitleBn ? String(subtitleBn).trim() : null,
        status: status === 'published' ? 'published' : 'draft',
        themeConfig: themeConfig || {},
        modulesConfig: modulesConfig || {
          showGallery: true,
          showBenefits: true,
          showVideo: true,
          showReviews: true,
          showTrustBadges: true,
          showCountdown: Boolean(flashSaleId),
          benefits: [],
          videoUrl: '',
        },
        metaPixelId: metaPixelId ? String(metaPixelId).trim() : null,
        flashSaleId: flashSaleId ? String(flashSaleId).trim() : null,
        createdBy: String(req.admin?.adminId || 'admin'),
      },
    });
    if (created.status === 'published') pingIndexNowForPath(`/lp/${created.slug}`);
    res.status(201).json({ ok: true, item: created });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_page_create_failed' });
  }
});

router.put('/landing-pages/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { slug, productId, titleEn, titleBn, subtitleEn, subtitleBn, status, themeConfig, modulesConfig, metaPixelId, flashSaleId } = req.body || {};
    const updated = await prisma.landingPage.update({
      where: { id },
      data: {
        ...(slug ? { slug: String(slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') } : {}),
        ...(productId ? { productId: String(productId) } : {}),
        ...(titleEn ? { titleEn: String(titleEn).trim() } : {}),
        ...(titleBn !== undefined ? { titleBn: titleBn ? String(titleBn).trim() : null } : {}),
        ...(subtitleEn !== undefined ? { subtitleEn: subtitleEn ? String(subtitleEn).trim() : null } : {}),
        ...(subtitleBn !== undefined ? { subtitleBn: subtitleBn ? String(subtitleBn).trim() : null } : {}),
        ...(status ? { status: String(status) } : {}),
        ...(themeConfig !== undefined ? { themeConfig } : {}),
        ...(modulesConfig !== undefined ? { modulesConfig } : {}),
        ...(metaPixelId !== undefined ? { metaPixelId: metaPixelId ? String(metaPixelId).trim() : null } : {}),
        ...(flashSaleId !== undefined ? { flashSaleId: flashSaleId ? String(flashSaleId).trim() : null } : {}),
      },
    });
    if (updated.status === 'published') pingIndexNowForPath(`/lp/${updated.slug}`);
    res.json({ ok: true, item: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_page_update_failed' });
  }
});

router.delete('/landing-pages/:id', async (req: Request, res: Response) => {
  try {
    await prisma.landingPage.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_page_delete_failed' });
  }
});

// Ads Pages CRUD
router.get('/ads-pages', async (_req: Request, res: Response) => {
  try {
    const items = await prisma.adsPage.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'ads_pages_load_failed' });
  }
});

router.post('/ads-pages', async (req: Request, res: Response) => {
  try {
    const { slug, titleEn, titleBn, subtitleEn, subtitleBn, bannerUrl, categoryId, productIds, metaPixelId, flashSaleId, utmDefaults, active } = req.body || {};
    const cleanSlug = String(slug || titleEn || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
    if (!cleanSlug || !titleEn?.trim()) {
      res.status(400).json({ error: 'slug and titleEn are required' });
      return;
    }
    const created = await prisma.adsPage.create({
      data: {
        id: uuidv4(),
        slug: cleanSlug,
        titleEn: String(titleEn).trim(),
        titleBn: titleBn ? String(titleBn).trim() : null,
        subtitleEn: subtitleEn ? String(subtitleEn).trim() : null,
        subtitleBn: subtitleBn ? String(subtitleBn).trim() : null,
        bannerUrl: bannerUrl ? String(bannerUrl).trim() : null,
        categoryId: categoryId ? String(categoryId) : null,
        productIds: Array.isArray(productIds) ? productIds : [],
        metaPixelId: metaPixelId ? String(metaPixelId).trim() : null,
        flashSaleId: flashSaleId ? String(flashSaleId).trim() : null,
        utmDefaults: utmDefaults || {},
        active: active !== false,
        createdBy: String(req.admin?.adminId || 'admin'),
      },
    });
    if (created.active) pingIndexNowForPath(`/ads/${created.slug}`);
    res.status(201).json({ ok: true, item: created });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'ads_page_create_failed' });
  }
});

router.put('/ads-pages/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { slug, titleEn, titleBn, subtitleEn, subtitleBn, bannerUrl, categoryId, productIds, metaPixelId, flashSaleId, utmDefaults, active } = req.body || {};
    const updated = await prisma.adsPage.update({
      where: { id },
      data: {
        ...(slug ? { slug: String(slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') } : {}),
        ...(titleEn ? { titleEn: String(titleEn).trim() } : {}),
        ...(titleBn !== undefined ? { titleBn: titleBn ? String(titleBn).trim() : null } : {}),
        ...(subtitleEn !== undefined ? { subtitleEn: subtitleEn ? String(subtitleEn).trim() : null } : {}),
        ...(subtitleBn !== undefined ? { subtitleBn: subtitleBn ? String(subtitleBn).trim() : null } : {}),
        ...(bannerUrl !== undefined ? { bannerUrl: bannerUrl ? String(bannerUrl).trim() : null } : {}),
        ...(categoryId !== undefined ? { categoryId: categoryId ? String(categoryId) : null } : {}),
        ...(Array.isArray(productIds) ? { productIds } : {}),
        ...(metaPixelId !== undefined ? { metaPixelId: metaPixelId ? String(metaPixelId).trim() : null } : {}),
        ...(flashSaleId !== undefined ? { flashSaleId: flashSaleId ? String(flashSaleId).trim() : null } : {}),
        ...(utmDefaults !== undefined ? { utmDefaults } : {}),
        ...(typeof active === 'boolean' ? { active } : {}),
      },
    });
    if (updated.active) pingIndexNowForPath(`/ads/${updated.slug}`);
    res.json({ ok: true, item: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'ads_page_update_failed' });
  }
});

router.delete('/ads-pages/:id', async (req: Request, res: Response) => {
  try {
    await prisma.adsPage.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'ads_page_delete_failed' });
  }
});

// ─── 11. URL Redirects CRUD ──────────────────────────────────────────────────
async function clearRedirectCache() {
  try {
    const redis = await getRedisClient();
    await redis.del(REDIRECT_MAP_CACHE_KEY);
  } catch { /* non-fatal */ }
}

router.get('/redirects', requireRole('super_admin', 'admin'), async (_req: Request, res: Response) => {
  try {
    const items = await prisma.urlRedirect.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'redirects_load_failed' });
  }
});

router.post('/redirects', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const fromPath = String(req.body?.fromPath || '').trim();
    const toPath = String(req.body?.toPath || '').trim();
    const statusCode = Number(req.body?.statusCode) === 302 ? 302 : 301;
    if (!fromPath.startsWith('/') || !toPath) {
      res.status(400).json({ error: 'fromPath (starting with /) and toPath are required' });
      return;
    }
    const item = await prisma.urlRedirect.upsert({
      where: { fromPath },
      create: { id: uuidv4(), fromPath, toPath, statusCode, active: true },
      update: { toPath, statusCode, active: true },
    });
    await clearRedirectCache();
    res.status(201).json({ ok: true, item });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'redirect_save_failed' });
  }
});

router.delete('/redirects/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    await prisma.urlRedirect.delete({ where: { id: String(req.params.id) } });
    await clearRedirectCache();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'redirect_delete_failed' });
  }
});

// ─── 12. Review Moderation Queue (Publish, Public Admin Reply, Reject) ───────
router.post('/reviews/:id/moderate', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { status, adminReply } = req.body || {};
    const data: any = {};
    if (status && ['pending', 'approved', 'rejected'].includes(String(status))) {
      data.status = String(status);
    }
    if (adminReply !== undefined) {
      const cleanReply = String(adminReply).trim();
      data.adminReply = cleanReply || null;
      data.adminReplyAt = cleanReply ? new Date() : null;
      data.adminReplyBy = cleanReply ? `Blooming Buy Team (#${req.admin?.adminId})` : null;
    }
    const updated = await prisma.productReview.update({ where: { id }, data });
    res.json({ ok: true, review: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'review_moderate_failed' });
  }
});

// ─── 13. 1-Click Staff Session Revocation & Automated Daily Backups ──────────
router.post('/team/:adminId/revoke-sessions', requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const targetAdminId = Number(req.params.adminId);
    if (!Number.isFinite(targetAdminId) || targetAdminId <= 0) {
      res.status(400).json({ error: 'Invalid adminId' });
      return;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    try {
      const redis = await getRedisClient();
      await redis.setEx(`admin:revoked:${targetAdminId}`, 7 * 24 * 3600, String(nowSec));
    } catch { /* non-fatal */ }

    await prisma.adminSession.updateMany({
      where: { adminId: targetAdminId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    res.json({ ok: true, revokedAdminId: targetAdminId, revokedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'revoke_sessions_failed' });
  }
});

router.get('/backups', requireRole('super_admin'), async (_req: Request, res: Response) => {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      res.json({
        backupDir: BACKUP_DIR,
        schedule: 'Daily 03:30 AM BST (Asia/Dhaka) · 30-day retention',
        files: [],
      });
      return;
    }
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => /^bb-db-[0-9-]+\.sql\.gz$/.test(f))
      .map((name) => {
        const st = fs.statSync(path.join(BACKUP_DIR, name));
        return {
          filename: name,
          sizeBytes: st.size,
          sizeMb: Math.round((st.size / (1024 * 1024)) * 100) / 100,
          createdAt: st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      backupDir: BACKUP_DIR,
      schedule: 'Daily 03:30 AM BST (Asia/Dhaka) · 30-day retention',
      files,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'backups_list_failed' });
  }
});

router.get('/backups/:filename/download', requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const filename = path.basename(String(req.params.filename || ''));
    if (!/^bb-db-[0-9-]+\.sql\.gz$/.test(filename)) {
      res.status(400).json({ error: 'Invalid backup filename' });
      return;
    }
    const full = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: 'Backup file not found' });
      return;
    }
    res.download(full, filename);
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'backup_download_failed' });
  }
});

export default router;
