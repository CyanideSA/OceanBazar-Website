import { prisma } from '../lib/prisma';

import { v4 as uuidv4 } from 'uuid';
import * as paperflyService from './paperflyService';
import * as pathaoService from './pathaoService';
import * as steadfastService from './steadfastService';
import * as redxService from './redxService';

export type CourierProvider = 'paperfly' | 'pathao' | 'steadfast' | 'redx';

const liveTrackCooldown = new Map<string, number>();

/** Polls the booked courier when a tracking id exists (90s cooldown per order). */
export async function refreshLiveTrackingForOrder(orderId: string): Promise<void> {
  const last = liveTrackCooldown.get(orderId) || 0;
  if (Date.now() - last < 90_000) return;
  liveTrackCooldown.set(orderId, Date.now());

  const cs = await prisma.courier_shipments
    .findFirst({ where: { order_id: orderId }, orderBy: { created_at: 'desc' } })
    .catch(() => null);
  if (!cs || cs.courier_provider !== 'steadfast' || !steadfastService.isSteadfastConfigured()) return;

  try {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true, status: true } });
    if (!order) return;
    const [statusRaw, timelineEvents] = await Promise.all([
      cs.consignment_id
        ? steadfastService.getStatusWithReturnStatusByCid(cs.consignment_id).catch(() => null)
        : steadfastService.getStatusByInvoice(order.orderNumber).catch(() => null),
      steadfastService.getTrackingsByInvoice(order.orderNumber).catch(() => []),
    ]);

    const statusStr = typeof statusRaw === 'string' ? statusRaw : statusRaw?.delivery_status || statusRaw?.status;
    if (!statusStr && (!timelineEvents || timelineEvents.length === 0)) return;

    const internalStatus = statusStr ? steadfastService.mapSteadfastStatus(statusStr) : cs.internal_status;
    await prisma.courier_shipments.update({
      where: { id: cs.id },
      data: {
        ...(statusStr ? { courier_status: statusStr, internal_status: internalStatus } : {}),
        ...(timelineEvents.length
          ? {
              webhook_events: timelineEvents.map((e) => ({
                eventType: `tracking_${e.tracking_type}`,
                internalStatus,
                message: e.text,
                timestamp: e.created_at,
              })),
            }
          : {}),
        updated_at: new Date(),
      },
    });

    const legacy = await prisma.shipment.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' } });
    if (legacy && timelineEvents.length) {
      await prisma.shipment.update({
        where: { id: legacy.id },
        data: {
          events: timelineEvents.map((e) => ({
            status: e.text,
            location: 'Steadfast Courier',
            timestamp: e.created_at,
          })),
          updatedAt: new Date(),
        },
      });
    }

    if ((internalStatus === 'delivered' || internalStatus === 'returned') && order.status !== internalStatus) {
      await prisma.order.update({ where: { id: orderId }, data: { status: internalStatus } });
      await prisma.orderTimeline.create({
        data: {
          orderId,
          status: internalStatus,
          note: `Steadfast live tracking synced: ${statusStr || internalStatus}`,
          actorType: 'system',
        },
      }).catch(() => {});
      const { syncOrderLifecycleEffects } = await import('./orderLifecycleService');
      await syncOrderLifecycleEffects({
        orderId,
        previousStatus: order.status,
        newStatus: internalStatus,
        reason: 'steadfast_live_sync',
      });
    }
  } catch {
    /* non-fatal live sync */
  }
}

export interface AssignCourierInput {
  orderId: string;
  courier: CourierProvider;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  recipientCity?: string;
  recipientZone?: string;
  recipientArea?: string;
  codAmount: number;
  weight?: number;
  note?: string;
  // Pathao-specific
  pathaoStoreId?: number;
  pathaoCityId?: number;
  pathaoZoneId?: number;
  pathaoAreaId?: number;
  pathaoDeliveryType?: number;
  pathaoItemType?: number;
  // Paperfly-specific
  pickMerchantName?: string;
  pickMerchantAddress?: string;
  pickMerchantThana?: string;
  pickMerchantDistrict?: string;
  pickphnNumber?: string;
  customerThana?: string;
  customerDistrict?: string;
  // RedX-specific
  redxDeliveryAreaId?: number;
  redxDeliveryArea?: string;
  redxPickupStoreId?: number;
  redxParcelValue?: number;
}

export interface AssignCourierResult {
  success: boolean;
  courierShipmentId?: string;
  consignmentId?: string;
  trackingCode?: string;
  deliveryFee?: number;
  message?: string;
}

export async function assignCourier(input: AssignCourierInput): Promise<AssignCourierResult> {
  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: { items: true, user: true },
  });
  if (!order) return { success: false, message: 'Order not found' };

  const shipmentId = uuidv4();
  let consignmentId: string | undefined;
  let trackingCode: string | undefined;
  let deliveryFee: number | undefined;
  let courierResponse: any;

  try {
    switch (input.courier) {
      case 'paperfly': {
        const result = await paperflyService.createOrder({
          merchantOrderReference: order.orderNumber,
          storeName: input.pickMerchantName || process.env.STORE_NAME || 'Blooming Buy',
          productBrief: order.items.map(i => i.productTitle).join(', ').slice(0, 200),
          packagePrice: String(input.codAmount),
          max_weight: input.weight ? String(input.weight) : '0.5',
          customerName: input.recipientName,
          customerAddress: input.recipientAddress,
          customerPhone: input.recipientPhone,
        });
        if (!result.success) return { success: false, message: result.message };
        consignmentId = result.trackingNumber;
        trackingCode = result.trackingBarcode || result.trackingNumber;
        courierResponse = result.raw;
        break;
      }

      case 'pathao': {
        const result = await pathaoService.createOrder({
          store_id: input.pathaoStoreId || Number(process.env.PATHAO_STORE_ID) || 1,
          merchant_order_id: order.orderNumber,
          recipient_name: input.recipientName,
          recipient_phone: input.recipientPhone,
          recipient_address: input.recipientAddress,
          recipient_city: input.pathaoCityId || 1,
          recipient_zone: input.pathaoZoneId || 1,
          recipient_area: input.pathaoAreaId,
          delivery_type: input.pathaoDeliveryType || 48,
          item_type: input.pathaoItemType || 2,
          special_instruction: input.note,
          item_quantity: order.items.reduce((s, i) => s + i.quantity, 0),
          item_weight: input.weight || 0.5,
          amount_to_collect: input.codAmount,
          item_description: order.items.map(i => i.productTitle).join(', ').slice(0, 200),
        });
        if (!result.success) return { success: false, message: result.message };
        consignmentId = result.consignment_id;
        trackingCode = result.consignment_id;
        deliveryFee = result.delivery_fee;
        courierResponse = result.raw;
        break;
      }

      case 'steadfast': {
        const result = await steadfastService.createOrder({
          invoice: order.orderNumber,
          recipient_name: input.recipientName,
          recipient_phone: input.recipientPhone,
          recipient_address: input.recipientAddress,
          cod_amount: input.codAmount,
          note: input.note,
          recipient_email: order.user?.email || undefined,
          item_description: order.items.map((i) => `${i.productTitle} x${i.quantity}`).join(', ').slice(0, 255),
          total_lot: order.items.reduce((s, i) => s + (i.quantity || 1), 0) || 1,
          delivery_type: 0,
        });
        if (!result.success) return { success: false, message: result.message };
        consignmentId = result.consignment_id;
        trackingCode = result.tracking_code;
        deliveryFee = result.delivery_fee;
        courierResponse = result.raw;
        break;
      }

      case 'redx': {
        const result = await redxService.createParcel({
          customer_name: input.recipientName,
          customer_phone: input.recipientPhone,
          delivery_area: input.redxDeliveryArea || input.recipientArea || 'Dhaka',
          delivery_area_id: input.redxDeliveryAreaId || 1,
          customer_address: input.recipientAddress,
          merchant_invoice_id: order.orderNumber,
          cash_collection_amount: input.codAmount,
          parcel_weight: input.weight || 500, // grams
          instruction: input.note,
          value: input.redxParcelValue || input.codAmount,
          pickup_store_id: input.redxPickupStoreId,
        });
        if (!result.success) return { success: false, message: result.message };
        consignmentId = result.tracking_id;
        trackingCode = result.tracking_id;
        courierResponse = result.raw;
        break;
      }

      default:
        return { success: false, message: `Unsupported courier: ${input.courier}` };
    }

    // Save to courier_shipments
    await prisma.courier_shipments.create({
      data: {
        id: shipmentId,
        order_id: input.orderId,
        courier_provider: input.courier,
        consignment_id: consignmentId,
        tracking_code: trackingCode,
        courier_status: 'pending',
        internal_status: 'pending',
        delivery_fee: deliveryFee,
        cod_amount: input.codAmount,
        recipient_name: input.recipientName,
        recipient_phone: input.recipientPhone,
        recipient_address: input.recipientAddress,
        recipient_city: input.recipientCity,
        recipient_zone: input.recipientZone,
        recipient_area: input.recipientArea,
        weight: input.weight,
        note: input.note,
        courier_response: courierResponse,
        webhook_events: [],
      },
    });

    // Also create/update the existing Shipment model for backward compat
    const trackNum = (trackingCode || shipmentId).slice(0, 16).toUpperCase().padEnd(16, '0');
    await prisma.shipment.create({
      data: {
        id: shipmentId.slice(0, 8).toUpperCase(),
        orderId: input.orderId,
        carrier: input.courier,
        trackingNumber: trackNum,
        estimatedDelivery: new Date(Date.now() + 3 * 86400_000),
      },
    });

    // Update order status
    await prisma.order.update({
      where: { id: input.orderId },
      data: { status: 'processing', trackingNumber: trackNum },
    });

    await prisma.orderTimeline.create({
      data: {
        orderId: input.orderId,
        status: 'processing',
        note: `Assigned to ${input.courier}. Consignment: ${consignmentId || 'pending'}`,
        actorType: 'admin',
      },
    });

    return {
      success: true,
      courierShipmentId: shipmentId,
      consignmentId,
      trackingCode,
      deliveryFee,
    };
  } catch (err: any) {
    console.error(`[courier] assignCourier ${input.courier} error:`, err.message);
    return { success: false, message: err.message };
  }
}

// ─── Track Shipment ──────────────────────────────────────────────────────────

export async function trackShipment(orderId: string): Promise<{
  success: boolean;
  status?: string;
  events?: any[];
  courierData?: any;
}> {
  const cs = await prisma.courier_shipments.findFirst({ where: { order_id: orderId } });
  if (!cs) return { success: false };

  try {
    switch (cs.courier_provider) {
      case 'paperfly': {
        if (!cs.consignment_id) return { success: false };
        const result = await paperflyService.trackOrder(cs.consignment_id);
        return { success: result.success, status: (result as any).status, events: (result as any).events, courierData: result.raw };
      }
      case 'pathao': {
        if (!cs.consignment_id) return { success: false };
        const info = await pathaoService.getOrderInfo(cs.consignment_id);
        return { success: true, status: info?.order_status, courierData: info };
      }
      case 'steadfast': {
        if (!cs.consignment_id) return { success: false };
        const order = await prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true } });
        const [statusVal, events] = await Promise.all([
          steadfastService.getStatusWithReturnStatusByCid(cs.consignment_id).catch(() => steadfastService.getStatusByCid(cs.consignment_id!)),
          order?.orderNumber ? steadfastService.getTrackingsByInvoice(order.orderNumber).catch(() => []) : Promise.resolve([]),
        ]);
        const statusStr = typeof statusVal === 'string' ? statusVal : statusVal?.delivery_status || statusVal?.status;
        return {
          success: true,
          status: statusStr,
          events: events.map((e) => ({ status: e.text, timestamp: e.created_at, tracking_type: e.tracking_type })),
          courierData: { delivery_status: statusStr, tracking: events },
        };
      }
      case 'redx': {
        if (!cs.consignment_id) return { success: false };
        const result = await redxService.trackParcel(cs.consignment_id);
        return { success: result.success, status: (result.tracking as any)?.status, courierData: result.tracking };
      }
      default:
        return { success: false };
    }
  } catch (err: any) {
    console.error(`[courier] trackShipment error:`, err.message);
    return { success: false };
  }
}

// ─── Cancel Shipment ─────────────────────────────────────────────────────────

export async function cancelShipment(orderId: string): Promise<{ success: boolean; message?: string }> {
  const cs = await prisma.courier_shipments.findFirst({ where: { order_id: orderId } });
  if (!cs) return { success: false, message: 'No courier shipment found' };

  try {
    let result: { success: boolean; message?: string } = { success: false };

    switch (cs.courier_provider) {
      case 'paperfly':
        if (cs.consignment_id) result = await paperflyService.cancelOrder(cs.consignment_id);
        break;
      case 'steadfast':
        // Steadfast doesn't have a direct cancel endpoint; use return
        if (cs.consignment_id) {
          const r = await steadfastService.createReturnRequest({ consignment_id: cs.consignment_id, reason: 'Order cancelled' });
          result = { success: r.success, message: r.message };
        }
        break;
      case 'pathao':
        // Pathao doesn't expose a cancel API; mark internally
        result = { success: true, message: 'Marked as cancelled (Pathao has no cancel API)' };
        break;
      case 'redx':
        // RedX doesn't expose a direct cancel API; mark internally
        result = { success: true, message: 'Marked as cancelled (RedX has no cancel API)' };
        break;
    }

    if (result.success) {
      await prisma.courier_shipments.update({
        where: { id: cs.id },
        data: { internal_status: 'cancelled', courier_status: 'cancelled', updated_at: new Date() },
      });
      await prisma.order.update({
        where: { id: orderId },
        data: { status: 'cancelled' },
      });
      await prisma.orderTimeline.create({
        data: { orderId, status: 'cancelled', note: `Courier shipment cancelled (${cs.courier_provider})`, actorType: 'admin' },
      });
    }

    return result;
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

// ─── Delivery Price Estimate ─────────────────────────────────────────────────

export async function getDeliveryPrice(courier: CourierProvider, params: any): Promise<{
  success: boolean;
  price?: number;
  message?: string;
}> {
  try {
    switch (courier) {
      case 'pathao': {
        const result = await pathaoService.calculatePrice(params);
        return { success: true, price: result.price };
      }
      case 'steadfast':
        return { success: true, price: 60 }; // Steadfast standard rate inside Dhaka
      case 'paperfly':
        return { success: true, price: 55 }; // Paperfly standard rate
      case 'redx':
        return { success: true, price: 70 }; // RedX standard rate
      default:
        return { success: false, message: 'Unknown courier' };
    }
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}
