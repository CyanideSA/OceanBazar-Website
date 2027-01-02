import { prisma } from '../../lib/prisma';

import { v4 as uuidv4 } from 'uuid';
import { generateEntityId } from '../../utils/hexId';
import { emitToRoom } from '../../lib/adminEvents';
import type {
  BotContext,
  ChatIntent,
  EngineResult,
  ExtractedEntities,
  ProductCardContent,
} from './types';
import { DEFAULT_QUICK_REPLIES } from './types';
import { acknowledge, buildTextMessage, buildTypedMessage, fallback, greeting } from './responseVariator';

function toNum(v: unknown): number {
  return Number(v ?? 0);
}

/**
 * Expand any matched categories (parent OR child) to include all descendant subcategory IDs
 * so tapping "Ornaments", "Skin Care", or "Hair Care" returns every product inside its tree.
 */
async function resolveMatchingCategoryIds(rawQuery: string, terms: string[]): Promise<string[]> {
  const allCats = await prisma.category.findMany({
    select: { id: true, parentId: true, nameEn: true, nameBn: true, slug: true },
  });
  const qLower = rawQuery.trim().toLowerCase();
  const matchedRoots = new Set<string>();

  for (const c of allCats) {
    const hay = `${c.nameEn || ''} ${c.nameBn || ''} ${c.slug || ''}`.toLowerCase();
    if (qLower.length >= 2 && (hay.includes(qLower) || qLower.includes((c.nameEn || '').toLowerCase()) && (c.nameEn || '').length >= 3)) {
      matchedRoots.add(c.id);
      continue;
    }
    if (terms.length > 0 && terms.every((t) => hay.includes(t))) {
      matchedRoots.add(c.id);
    }
  }

  if (!matchedRoots.size && terms.length > 0) {
    for (const c of allCats) {
      const hay = `${c.nameEn || ''} ${c.nameBn || ''} ${c.slug || ''}`.toLowerCase();
      if (terms.some((t) => t.length >= 3 && hay.includes(t))) {
        matchedRoots.add(c.id);
      }
    }
  }

  if (!matchedRoots.size) return [];

  // BFS down children so parent categories include all nested subcategories
  const childrenByParent = new Map<string, string[]>();
  for (const c of allCats) {
    if (c.parentId) {
      const list = childrenByParent.get(c.parentId) || [];
      list.push(c.id);
      childrenByParent.set(c.parentId, list);
    }
  }
  const expanded = new Set<string>(matchedRoots);
  const queue = [...matchedRoots];
  while (queue.length) {
    const curr = queue.shift()!;
    for (const childId of childrenByParent.get(curr) || []) {
      if (!expanded.has(childId)) {
        expanded.add(childId);
        queue.push(childId);
      }
    }
  }
  return [...expanded];
}

async function searchProducts(query: string, budget?: number, limit = 6): Promise<ProductCardContent[]> {
  const cleanQuery = String(query || '').trim();
  const terms = cleanQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);

  const include = {
    pricing: { where: { customerType: 'retail' }, take: 1 },
    productAssets: {
      where: { assetType: 'image' },
      orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }],
      take: 1,
    },
  };

  let products: any[] = [];

  if (!terms.length) {
    products = await prisma.product.findMany({
      where: { status: { in: ['active', 'published'] } },
      take: limit * 2,
      orderBy: [{ isBestSeller: 'desc' }, { ratingAvg: 'desc' }],
      include,
    });
  } else {
    // 1) Resolve category tree first (handles "Ornaments", "Skin Care", "Hair Care", "Nails", etc.)
    const categoryIds = await resolveMatchingCategoryIds(cleanQuery, terms);

    // 2) Try precise match first: full phrase OR all terms in title/brand OR matched category tree
    const preciseOr: any[] = [
      { titleEn: { contains: cleanQuery, mode: 'insensitive' } },
      { titleBn: { contains: cleanQuery, mode: 'insensitive' } },
      { brand: { contains: cleanQuery, mode: 'insensitive' } },
      { descriptionEn: { contains: cleanQuery, mode: 'insensitive' } },
    ];
    if (categoryIds.length) {
      preciseOr.push({ productCategories: { some: { categoryId: { in: categoryIds } } } });
    }
    if (terms.length > 1) {
      preciseOr.push({
        AND: terms.map((t) => ({
          OR: [
            { titleEn: { contains: t, mode: 'insensitive' } },
            { titleBn: { contains: t, mode: 'insensitive' } },
            { brand: { contains: t, mode: 'insensitive' } },
            { descriptionEn: { contains: t, mode: 'insensitive' } },
          ],
        })),
      });
    }

    products = await prisma.product.findMany({
      where: {
        status: { in: ['active', 'published'] },
        OR: preciseOr,
      },
      take: limit * 2,
      orderBy: [{ isBestSeller: 'desc' }, { ratingAvg: 'desc' }],
      include,
    });

    // 3) Fallback: any term match (e.g., partial/misspelled keywords)
    if (!products.length) {
      const broadOr: any[] = terms.flatMap((t) => [
        { titleEn: { contains: t, mode: 'insensitive' as const } },
        { titleBn: { contains: t, mode: 'insensitive' as const } },
        { brand: { contains: t, mode: 'insensitive' as const } },
        { productCategories: { some: { category: { nameEn: { contains: t, mode: 'insensitive' as const } } } } },
        { productCategories: { some: { category: { nameBn: { contains: t, mode: 'insensitive' as const } } } } },
      ]);
      products = await prisma.product.findMany({
        where: {
          status: { in: ['active', 'published'] },
          OR: broadOr,
        },
        take: limit * 2,
        orderBy: [{ isBestSeller: 'desc' }, { ratingAvg: 'desc' }],
        include,
      });
    }
  }

  const cards: ProductCardContent[] = [];
  for (const p of products) {
    const price = toNum(p.pricing?.[0]?.price);
    if (budget && price > budget) continue;
    cards.push({
      id: p.id,
      name: p.titleEn,
      price,
      rating: p.ratingAvg ? toNum(p.ratingAvg) : undefined,
      stock: p.stock,
      image: p.productAssets?.[0]?.url,
      url: `/en/product/${p.id}`,
    });
  }
  return cards.slice(0, limit);
}

async function getCartSummary(userId: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          product: {
            include: {
              productAssets: {
                where: { assetType: 'image' },
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                take: 1,
              },
            },
          },
        },
      },
    },
  });
  if (!cart?.items.length) return null;
  const lines = cart.items.map((i) => ({
    productId: i.productId,
    title: i.product.titleEn,
    quantity: i.quantity,
    unitPrice: toNum(i.unitPrice),
    image: i.product.productAssets[0]?.url,
  }));
  const total = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  return { lines, total, itemCount: cart.items.length };
}

async function addToCart(userId: string, productId: string, quantity = 1): Promise<{ ok: boolean; message: string }> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { pricing: { where: { customerType: 'retail' }, take: 1 } },
  });
  if (!product || !['active', 'published'].includes(product.status)) return { ok: false, message: 'Product not found.' };
  if (product.stock < quantity) return { ok: false, message: 'Sorry, this product is currently out of stock.' };
  const price = toNum(product.pricing[0]?.price);
  let cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) cart = await prisma.cart.create({ data: { userId } });
  const existing = await prisma.cartItem.findFirst({ where: { cartId: cart.id, productId } });
  if (existing) {
    await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: existing.quantity + quantity } });
  } else {
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId, quantity, unitPrice: price, customerType: 'retail' },
    });
  }
  return { ok: true, message: `Added **${product.titleEn}** to your cart!` };
}

function orderTimeline(status: string) {
  const normalized = String(status || 'pending').toLowerCase();
  const steps = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
  const idx = steps.indexOf(normalized);
  return steps.map((s, i) => ({
    label: s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    done: idx >= 0 ? i <= idx : s === 'pending',
  }));
}

async function trackOrder(userId: string, entities: ExtractedEntities, isAuth: boolean, rawText = '', remembered = ''): Promise<EngineResult> {
  const typed = `${entities.orderNumber || ''} ${rawText || ''} ${remembered || ''}`;
  const token = typed.match(/\b(?:OB|BB)-?[A-Z0-9]{4,16}\b/i)?.[0]?.toUpperCase() || '';
  if (!token) {
    if (isAuth) {
      const recent = await prisma.order.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { orderNumber: true, status: true },
      });
      const replies = recent.map((o) => o.orderNumber);
      const list = recent.length
        ? recent.map((o) => `• **${o.orderNumber}** — ${o.status.replace(/_/g, ' ')}`).join('\n')
        : 'You do not have any orders yet.';
      return {
        messages: [buildTextMessage(
          `${list}\n\nTap an order above or type an order number and I will look it up.`,
          { quickReplies: replies.length ? replies : ['Browse Products'] },
        )],
        contextPatch: { flow: 'order_tracking', step: 1, slots: {} },
        escalate: false,
      };
    }
    return {
      messages: [buildTextMessage(
        'I can look up an order for you! Please reply with your **order number** (e.g. `OB-8960A36E`) and the **phone number** used at checkout.',
        { quickReplies: ['Payment Help', 'Talk to Human'] },
      )],
      contextPatch: { flow: 'order_tracking', step: 1, slots: {} },
      escalate: false,
    };
  }

  const normalizedCore = token.replace(/^(?:OB|BB)-?/i, '');
  const order = await prisma.order.findFirst({
    where: {
      OR: [
        { orderNumber: { in: [token, `OB-${normalizedCore}`, `BB-${normalizedCore}`, normalizedCore] } },
        { id: normalizedCore },
      ],
    },
    include: { user: { select: { id: true, phone: true, email: true } } },
  });
  if (!order) {
    return {
      messages: [buildTextMessage(`I could not find order **${token}**. Please check the order number and try again.`, { quickReplies: ['Track Order', 'Talk to Human'] })],
      contextPatch: { flow: 'order_tracking', step: 1, slots: {} },
      escalate: false,
    };
  }
  const phoneInText = (`${rawText} ${remembered}`.match(/(?:\+?88)?01[0-9]{9}/) || [])[0] || '';
  const ownerOk = isAuth && order.user?.id === userId;
  const phoneOk = Boolean(phoneInText && order.user?.phone && order.user.phone.replace(/\D/g, '').endsWith(phoneInText.replace(/\D/g, '').slice(-10)));
  if (!ownerOk && !phoneOk) {
    return {
      messages: [buildTextMessage(
        isAuth
          ? 'That order is not on this account. Reply with the phone number used at checkout if you are checking a guest order.'
          : `Thanks! I found **${token}**. Please reply with the **phone number** used at checkout so I can verify it.`,
        { quickReplies: ['Talk to Human'] },
      )],
      contextPatch: { flow: 'order_tracking', step: 1, slots: { orderNumber: token } },
      escalate: false,
    };
  }
  return {
    messages: [
      buildTypedMessage(
        `Order **${order.orderNumber}** is currently **${order.status.replace(/_/g, ' ')}**.`,
        'order_card',
        {
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          total: toNum(order.total),
          trackingNumber: order.trackingNumber?.trim() || undefined,
          timeline: orderTimeline(order.status),
        },
        { quickReplies: ['Return Item', 'Browse Products', 'Talk to Human'] },
      ),
    ],
    contextPatch: { flow: null, step: 0, slots: { orderId: order.id, orderNumber: order.orderNumber } },
    escalate: false,
    clearFlow: true,
  };
}

async function handleReturnRefund(
  userId: string,
  isAuth: boolean,
  ctx: BotContext,
  text: string,
  intent: ChatIntent,
): Promise<EngineResult> {
  if (!isAuth) {
    return {
      messages: [
        buildTextMessage(
          'Returns are accepted within **7 days** of delivery. Sign in or open our Returns page to submit a return request.',
          { quickReplies: ['Track Order', 'Talk to Human'] },
        ),
        buildTypedMessage('Start a return', 'system_action', { action: 'open_returns', label: 'Open Returns Page', url: '/en/returns' }),
      ],
      contextPatch: { flow: 'return_refund', step: 1, slots: {} },
      escalate: false,
    };
  }

  // Always check if user just tapped or typed an order number (whether step 0 or step 1)
  const token = text.match(/\b(?:OB|BB)-?[A-Z0-9]{4,16}\b/i)?.[0]?.toUpperCase() || '';
  if (ctx.step === 0 || !ctx.slots.orderId || token) {
    if (token) {
      const core = token.replace(/^(?:OB|BB)-?/i, '');
      const picked = await prisma.order.findFirst({
        where: {
          userId,
          OR: [
            { orderNumber: { in: [token, `OB-${core}`, `BB-${core}`, core] } },
            { id: core },
          ],
        },
      });
      if (!picked) {
        return {
          messages: [buildTextMessage(`I could not find order **${token}** on your account. Please tap one of your orders or check the number.`, { quickReplies: ['Return Item', 'Talk to Human'] })],
          contextPatch: { flow: 'return_refund', step: 1, slots: {} },
          escalate: false,
        };
      }
      return {
        messages: [buildTextMessage(
          `Got it! Starting a return for **${picked.orderNumber}** (৳${toNum(picked.total).toLocaleString()}).\n\nWhat is the reason for returning this item?`,
          { quickReplies: ['Damaged item', 'Wrong item', 'Missing item', 'Changed mind'] },
        )],
        contextPatch: { flow: 'return_refund', step: 2, slots: { orderId: picked.id, orderNumber: picked.orderNumber } },
        escalate: false,
      };
    }

    const recent = await prisma.order.findMany({
      where: { userId, status: { in: ['delivered', 'shipped', 'out_for_delivery', 'completed'] } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { orderNumber: true, status: true },
    });
    if (!recent.length) {
      return {
        messages: [
          buildTextMessage('You do not have any delivered or shipped orders eligible for return yet. Returns are accepted within **7 days** of delivery.', { quickReplies: ['Track Order', 'Talk to Human'] }),
          buildTypedMessage('Open returns', 'system_action', { action: 'open_returns', label: 'Open Returns Page', url: '/en/returns' }),
        ],
        contextPatch: { flow: null, step: 0, slots: {} },
        escalate: false,
        clearFlow: true,
      };
    }
    return {
      messages: [buildTextMessage(
        `Pick an order to return:\n${recent.map((o) => `• **${o.orderNumber}** — ${o.status.replace(/_/g, ' ')}`).join('\n')}`,
        { quickReplies: recent.map((o) => o.orderNumber) },
      )],
      contextPatch: { flow: 'return_refund', step: 1, slots: {} },
      escalate: false,
    };
  }

  // Step 2: Reason received — create return_request + support ticket
  const reason = text.trim();
  const orderId = (ctx.slots.orderId as string) || undefined;
  const order = orderId
    ? await prisma.order.findFirst({ where: { id: orderId, userId }, include: { items: true } })
    : await prisma.order.findFirst({ where: { userId, status: { in: ['delivered', 'shipped', 'out_for_delivery'] } }, orderBy: { createdAt: 'desc' }, include: { items: true } });

  if (!order) {
    return {
      messages: [buildTextMessage('No eligible order found for return. Orders must be delivered within 7 days.', { quickReplies: ['Talk to Human'] })],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: false,
      clearFlow: true,
    };
  }

  const daysSince = (Date.now() - order.createdAt.getTime()) / (1000 * 60 * 60 * 24);
  if (daysSince > 30) {
    return {
      messages: [buildTextMessage('This order is outside the 7-day return window. I am connecting you with a human support agent to review it.', { quickReplies: [] })],
      contextPatch: {},
      escalate: true,
      escalateReason: 'Return window expired',
    };
  }

  const existing = await (prisma as any).return_requests.findFirst({ where: { order_id: order.id, user_id: userId } });
  if (!existing) {
    await (prisma as any).return_requests.create({
      data: {
        id: uuidv4(),
        order_id: order.id,
        user_id: userId,
        reason,
        reason_category: intent === 'refund_request' ? 'refund' : 'return',
        description: reason,
        items: JSON.stringify(
          (order.items || []).map((i) => ({
            productId: i.productId,
            title: i.productTitle,
            quantity: i.quantity,
            unitPrice: toNum(i.unitPrice),
          })),
        ),
        status: 'pending',
        timeline: JSON.stringify([{ status: 'pending', timestamp: new Date().toISOString(), actor: 'customer', note: reason }]),
      },
    });
  }

  const ticket = await prisma.ticket.create({
    data: {
      id: generateEntityId(),
      userId,
      orderId: order.id,
      subject: `${intent === 'refund_request' ? 'Refund' : 'Return'} request — ${order.orderNumber}`,
      category: 'other',
      priority: 'medium',
      messages: { create: { senderType: 'customer', senderId: userId, message: reason, attachments: [] } },
    },
  });
  emitToRoom('admin:chat', 'ticket:new', { ticket });

  return {
    messages: [
      buildTypedMessage(
        `Your ${intent === 'refund_request' ? 'refund' : 'return'} request for **${order.orderNumber}** has been submitted!\nReason: **${reason}**\nSupport Ticket: **#${ticket.id}**\n\nOur team will review it shortly and update you.`,
        'system_action',
        { action: 'open_returns', label: 'Track Return Status', url: '/en/returns' },
        { quickReplies: ['Track Order', 'Browse Products', 'Talk to Human'] },
      ),
    ],
    contextPatch: { flow: null, step: 0, slots: {} },
    escalate: false,
    clearFlow: true,
  };
}

function buildPaymentHelpResult(): EngineResult {
  return {
    messages: [
      buildTypedMessage(
        `Here is how payment works at **Blooming Buy**:\n\n` +
          `• **Cash on Delivery (COD):** Available nationwide across Bangladesh — inspect your parcel on arrival and pay cash to the rider.\n` +
          `• **Delivery Charge:** Calculated automatically at checkout from your District & City. Orders **৳1,500+** qualify for **Free Shipping**!\n` +
          `• **Promo Codes & Bloom Points:** Apply any active coupon code in the checkout promo box & redeem Bloom Points for instant discounts.\n` +
          `• **bKash / Nagad / Cards:** Online payment options are coming soon!`,
        'system_action',
        { action: 'open_checkout', label: 'Go to Checkout', url: '/en/checkout' },
        { quickReplies: ['My Cart', 'Track Order', 'Browse Products', 'Talk to Human'] },
      ),
    ],
    contextPatch: { flow: null, step: 0, slots: {} },
    escalate: false,
    clearFlow: true,
  };
}

export async function runIntentHandler(opts: {
  intent: ChatIntent;
  text: string;
  entities: ExtractedEntities;
  ctx: BotContext;
  userId: string;
  isAuthenticated: boolean;
  userName?: string;
}): Promise<EngineResult> {
  const { intent, text, entities, ctx, userId, isAuthenticated, userName } = opts;

  if (intent === 'human_handoff') {
    return {
      messages: [buildTextMessage('Connecting you with a human support agent now. Someone from our team will join shortly! 🙏', { quickReplies: ['Track Order', 'Browse Products'] })],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: true,
      escalateReason: 'Customer requested human agent',
      clearFlow: true,
    };
  }

  if (intent === 'product_search' || intent === 'product_recommendation') {
    const query = entities.productQuery || (ctx.slots.productQuery as string) || text;
    const budget = entities.budget || (ctx.slots.budget as number | undefined);
    const isGenericBrowse = /^(browse|browse products|products|shop|search)$/i.test(query.trim());

    if (isGenericBrowse) {
      const cats = await prisma.category.findMany({
        where: { parentId: null },
        orderBy: { sortOrder: 'asc' },
        take: 6,
        select: { nameEn: true },
      });
      const suggestions = cats.map((c) => c.nameEn).filter(Boolean);
      return {
        messages: [buildTextMessage(
          'What are you looking for? Type a product name like **serum**, **sheet mask**, or **nails**, or tap a category below:',
          { quickReplies: suggestions.length ? suggestions : ['Skin Care', 'Ornaments', 'Hair Care'] },
        )],
        contextPatch: { flow: 'product_discovery', step: 1, slots: {} },
        escalate: false,
      };
    }

    const cards = intent === 'product_recommendation'
      ? await searchProducts('', budget, 5)
      : await searchProducts(query, budget, 6);

    if (!cards.length) {
      const cats = await prisma.category.findMany({
        where: { parentId: null },
        orderBy: { sortOrder: 'asc' },
        take: 4,
        select: { nameEn: true },
      });
      const catChips = cats.map((c) => c.nameEn).filter(Boolean);
      return {
        messages: [
          buildTypedMessage(
            `I couldn't find an exact match for **"${query}"**. Try another keyword, tap a category below, or browse our full catalog:`,
            'system_action',
            { action: 'open_products', label: 'Browse All Products', url: '/en/products' },
            { quickReplies: [...catChips, 'Talk to Human'] },
          ),
        ],
        contextPatch: { flow: 'product_discovery', step: 1, slots: {} },
        escalate: false,
      };
    }

    return {
      messages: [
        buildTypedMessage(
          `${acknowledge(userName)} Here ${cards.length === 1 ? 'is 1 product' : `are ${cards.length} products`} matching **${query}**:`,
          'product_card',
          cards,
          { quickReplies: ['Browse Products', 'My Cart', 'Talk to Human'] },
        ),
      ],
      contextPatch: { flow: null, step: 0, slots: { productQuery: query, budget: budget ?? null } },
      escalate: false,
      clearFlow: true,
    };
  }

  if (intent === 'cart_management') {
    if (!isAuthenticated) {
      return {
        messages: [buildTypedMessage(
          'Your cart is saved in this browser. Open checkout to review items, quantities, and your total.',
          'system_action',
          { action: 'open_cart', label: 'View Cart & Checkout', url: '/en/checkout' },
          { quickReplies: ['Browse Products', 'Payment Help'] },
        )],
        contextPatch: { flow: null, step: 0, slots: {} },
        escalate: false,
        clearFlow: true,
      };
    }
    const summary = await getCartSummary(userId);
    if (!summary) {
      const picks = await searchProducts('', undefined, 3);
      return {
        messages: [
          buildTextMessage('Your cart is empty right now. Here are a few popular picks to start with:', { quickReplies: ['Browse Products', 'Payment Help'] }),
          ...(picks.length ? [buildTypedMessage('Top picks for you', 'product_card', picks)] : []),
        ],
        contextPatch: { flow: null, step: 0, slots: {} },
        escalate: false,
        clearFlow: true,
      };
    }
    const lines = summary.lines.map((l) => `• ${l.title} × ${l.quantity} — ৳${l.unitPrice.toLocaleString()}`).join('\n');
    return {
      messages: [
        buildTypedMessage(
          `Your cart (${summary.itemCount} item${summary.itemCount === 1 ? '' : 's'}):\n${lines}\n\n**Subtotal: ৳${summary.total.toLocaleString()}**`,
          'system_action',
          { action: 'checkout', label: 'Proceed to Checkout', url: '/en/checkout', payload: { lines: summary.lines, total: summary.total } },
          { quickReplies: ['Browse Products', 'Payment Help'] },
        ),
      ],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: false,
      clearFlow: true,
    };
  }

  if (intent === 'checkout_flow') {
    return {
      messages: [
        buildTypedMessage(
          'Ready to complete your order? Cash on Delivery is available across Bangladesh with Free Shipping on orders ৳1,500+.',
          'system_action',
          { action: 'checkout', label: 'Go to Checkout', url: '/en/checkout' },
          { quickReplies: ['My Cart', 'Payment Help', 'Talk to Human'] },
        ),
      ],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: false,
      clearFlow: true,
    };
  }

  if (intent === 'order_tracking') return trackOrder(userId, entities, isAuthenticated, text, String(ctx.slots.orderNumber || ''));
  if (intent === 'return_request' || intent === 'refund_request') return handleReturnRefund(userId, isAuthenticated, ctx, text, intent);

  if (intent === 'cancel_order') {
    if (!isAuthenticated) return { messages: [buildTextMessage('Please sign in to cancel an order.', { quickReplies: ['Talk to Human'] })], contextPatch: {}, escalate: false };
    const order = await prisma.order.findFirst({ where: { userId, status: { in: ['pending', 'confirmed', 'processing'] } }, orderBy: { createdAt: 'desc' } });
    if (!order) return { messages: [buildTextMessage('No cancellable orders found. Shipped or delivered orders can be returned using **Return Item**.', { quickReplies: ['Return Item', 'Track Order', 'Talk to Human'] })], contextPatch: {}, escalate: false };
    return {
      messages: [buildTypedMessage(`Would you like to cancel order **${order.orderNumber}**?`, 'system_action', { action: 'cancel_order', label: 'Cancel Order', payload: { orderId: order.id } }, { quickReplies: ['Track Order', 'Talk to Human'] })],
      contextPatch: { slots: { orderId: order.id } },
      escalate: false,
    };
  }

  if (['account_login', 'signup', 'password_reset', 'account_recovery'].includes(intent)) {
    const urls: Record<string, string> = {
      account_login: '/en/auth/login',
      signup: '/en/auth/register',
      password_reset: '/en/auth/forgot-password',
      account_recovery: '/en/tickets',
    };
    const labels: Record<string, string> = {
      account_login: 'Go to Sign In',
      signup: 'Create Account',
      password_reset: 'Reset Password',
      account_recovery: 'Open Support Ticket',
    };
    return {
      messages: [
        buildTypedMessage('I can guide you right there:', 'system_action', { action: intent, label: labels[intent], url: urls[intent] }, { quickReplies: ['Talk to Human'] }),
      ],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: intent === 'account_recovery',
      escalateReason: intent === 'account_recovery' ? 'Account recovery requested' : undefined,
      clearFlow: true,
    };
  }

  if (intent === 'wholesale_application') {
    if (!isAuthenticated) {
      return { messages: [buildTextMessage('Please sign in first to apply for Blooming Buy Wholesale access.', { quickReplies: ['Talk to Human'] })], contextPatch: { flow: 'wholesale', step: 0, slots: {} }, escalate: false };
    }
    if (ctx.step === 0) {
      return { messages: [buildTextMessage('What is your business name?')], contextPatch: { flow: 'wholesale', step: 1, slots: {} }, escalate: false };
    }
    if (ctx.step === 1) {
      return { messages: [buildTextMessage('Please share your trade license number.')], contextPatch: { flow: 'wholesale', step: 2, slots: { businessName: text } }, escalate: false };
    }
    if (ctx.step === 2) {
      return { messages: [buildTextMessage('What is your business address?')], contextPatch: { flow: 'wholesale', step: 3, slots: { ...ctx.slots, tradeLicense: text } }, escalate: false };
    }
    const prismaAny = prisma as any;
    const existing = await prismaAny.wholesale_applications.findFirst({ where: { user_id: userId, status: { in: ['pending', 'approved'] } } });
    if (existing) {
      return { messages: [buildTextMessage('You already have a wholesale application on file.')], contextPatch: { flow: null, step: 0, slots: {} }, escalate: false, clearFlow: true };
    }
    await prismaAny.wholesale_applications.create({
      data: {
        id: generateEntityId(),
        user_id: userId,
        business_name: String(ctx.slots.businessName),
        tax_id: String(ctx.slots.tradeLicense),
        business_description: text,
        status: 'pending',
      },
    });
    return {
      messages: [buildTextMessage('Wholesale application submitted! Our team will review it within 2 business days.', { quickReplies: DEFAULT_QUICK_REPLIES })],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: false,
      clearFlow: true,
    };
  }

  if (intent === 'contact_support' || intent === 'ticket_creation') {
    if (!isAuthenticated) {
      return { messages: [buildTextMessage('Sign in to open a support ticket, or tap **Talk to Human** to chat with an agent now.', { quickReplies: ['Talk to Human'] })], contextPatch: { flow: 'contact', step: 0, slots: {} }, escalate: false };
    }
    if (ctx.step === 0) {
      return { messages: [buildTextMessage('Briefly describe your issue and I will create a priority support ticket for you:')], contextPatch: { flow: 'contact', step: 1, slots: {} }, escalate: false };
    }
    const ticket = await prisma.ticket.create({
      data: {
        id: generateEntityId(),
        userId,
        subject: text.slice(0, 200) || 'Support request from chat',
        category: 'other',
        priority: 'medium',
        messages: { create: { senderType: 'customer', senderId: userId, message: text, attachments: [] } },
      },
    });
    emitToRoom('admin:chat', 'ticket:new', { ticket });
    return {
      messages: [buildTypedMessage(`Support Ticket **#${ticket.id}** created! Our team will respond shortly.`, 'system_action', { action: 'view_ticket', label: 'View Support Tickets', url: '/en/tickets' }, { quickReplies: ['Track Order', 'Talk to Human'] })],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: false,
      clearFlow: true,
    };
  }

  if (intent === 'faq_handling') {
    const n = text.toLowerCase();
    if (n.includes('payment') || n.includes('cod') || n.includes('cash on delivery') || n.includes('bkash') || n.includes('nagad')) {
      return buildPaymentHelpResult();
    }
    if (n.includes('shipping') || n.includes('delivery')) {
      return {
        messages: [buildTextMessage(
          'Standard delivery: **Inside Dhaka 1–2 days**, **Outside Dhaka 2–4 days** via Steadfast Courier. Orders **৳1,500+** get **Free Shipping**!',
          { quickReplies: ['Track Order', 'Payment Help', 'Browse Products'] },
        )],
        contextPatch: {},
        escalate: false,
      };
    }
    if (n.includes('coupon') || n.includes('promo') || n.includes('discount') || n.includes('bloom point')) {
      return {
        messages: [buildTextMessage(
          'Apply promo codes in the **Promo Code** box at checkout! Signed-in members also earn **Bloom Points** on every delivered order and unlock exclusive member coupons.',
          { quickReplies: ['My Cart', 'Browse Products', 'Payment Help'] },
        )],
        contextPatch: {},
        escalate: false,
      };
    }
    return {
      messages: [buildTextMessage(greeting(userName), { quickReplies: DEFAULT_QUICK_REPLIES })],
      contextPatch: {},
      escalate: false,
    };
  }

  return {
    messages: [buildTextMessage(fallback(userName), { quickReplies: DEFAULT_QUICK_REPLIES })],
    contextPatch: {},
    escalate: false,
  };
}

export async function runActionHandler(opts: {
  action: string;
  payload?: Record<string, unknown>;
  userId: string;
  isAuthenticated: boolean;
  userName?: string;
}): Promise<EngineResult> {
  const { action, payload, userId, isAuthenticated, userName } = opts;

  if (action === 'talk_to_human' || action === 'human') {
    return {
      messages: [buildTextMessage("I'm connecting you with a human support agent now. Someone from our team will join shortly! 🙏", { quickReplies: ['Track Order', 'Browse Products'] })],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: true,
      escalateReason: 'Quick action: human handoff',
      clearFlow: true,
    };
  }

  if (action === 'add_to_cart' && payload?.productId) {
    if (!isAuthenticated) {
      return {
        messages: [buildTypedMessage('Sign in or open the product page to add items to your cart.', 'system_action', { action: 'open_product', label: 'View Product', url: `/en/product/${payload.productId}` })],
        contextPatch: {},
        escalate: false,
      };
    }
    const qty = Number(payload.quantity || 1);
    const result = await addToCart(userId, String(payload.productId), qty);
    return {
      messages: [
        buildTypedMessage(
          result.message,
          'system_action',
          { action: 'checkout', label: 'Go to Checkout', url: '/en/checkout' },
          { quickReplies: ['My Cart', 'Browse Products'] },
        ),
      ],
      contextPatch: {},
      escalate: false,
    };
  }

  if (action === 'cancel_order' && payload?.orderId && isAuthenticated) {
    const order = await prisma.order.findFirst({
      where: { id: String(payload.orderId), userId, status: { in: ['pending', 'confirmed', 'processing'] } },
    });
    if (!order) {
      return {
        messages: [buildTextMessage('This order can no longer be cancelled directly. Please use **Return Item** or **Talk to Human**.', { quickReplies: ['Return Item', 'Talk to Human'] })],
        contextPatch: {},
        escalate: false,
      };
    }
    await prisma.order.update({ where: { id: order.id }, data: { status: 'cancelled' } });
    await prisma.orderTimeline.create({
      data: { orderId: order.id, status: 'cancelled', note: 'Cancelled by customer via Live Chat', actorType: 'customer', actorId: userId },
    });
    return {
      messages: [buildTextMessage(`Order **${order.orderNumber}** has been cancelled.`, { quickReplies: ['Browse Products', 'Talk to Human'] })],
      contextPatch: { flow: null, step: 0, slots: {} },
      escalate: false,
      clearFlow: true,
    };
  }

  if (action === 'track_order') {
    return trackOrder(userId, { orderNumber: payload?.orderNumber as string | undefined }, isAuthenticated, String(payload?.orderNumber || ''));
  }

  if (action === 'browse_products') {
    const cats = await prisma.category.findMany({
      where: { parentId: null },
      orderBy: { sortOrder: 'asc' },
      take: 6,
      select: { nameEn: true },
    });
    const suggestions = cats.map((c) => c.nameEn).filter(Boolean);
    return {
      messages: [buildTextMessage(
        'What are you looking for? Type a product name like **serum**, **sheet mask**, or **nails**, or tap a category below:',
        { quickReplies: suggestions.length ? suggestions : ['Skin Care', 'Ornaments', 'Hair Care'] },
      )],
      contextPatch: { flow: 'product_discovery', step: 1, slots: {} },
      escalate: false,
    };
  }

  if (action === 'view_cart' || action === 'my_cart') {
    return runIntentHandler({ intent: 'cart_management', text: 'cart', entities: {}, ctx: { memory: [], flow: null, step: 0, slots: {} }, userId, isAuthenticated, userName });
  }

  if (action === 'start_return' || action === 'return_item') {
    return runIntentHandler({
      intent: 'return_request',
      text: String(payload?.orderNumber || 'return'),
      entities: {},
      ctx: { memory: [], flow: 'return_refund', step: 0, slots: (payload || {}) as Record<string, string | number | boolean | null> },
      userId,
      isAuthenticated,
      userName,
    });
  }

  if (action === 'payment_help') {
    return buildPaymentHelpResult();
  }

  return {
    messages: [buildTextMessage('How can I help you today?', { quickReplies: DEFAULT_QUICK_REPLIES })],
    contextPatch: {},
    escalate: false,
  };
}
