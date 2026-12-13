import { prisma } from '../lib/prisma';

type CartLineInput = {
  productId: string;
  quantity: number;
  variantId?: string | null;
};

function cleanId(value: unknown): string {
  return String(value ?? '').trim();
}

export class CartError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function loadProduct(productId: string) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      pricing: true,
      productAssets: { orderBy: { sortOrder: 'asc' } },
      variants: true,
    },
  });
  if (!product || (product.status !== 'active' && product.status !== 'published')) {
    throw new CartError(404, 'Product not found');
  }
  return product;
}

function retailUnitPrice(product: Awaited<ReturnType<typeof loadProduct>>, variantId: string | null): number {
  const variant = variantId ? product.variants.find((v) => v.id === variantId) : null;
  if (variant?.priceOverride != null) return Number(variant.priceOverride);
  const retail = product.pricing.find((p) => p.customerType === 'retail');
  return retail ? Number(retail.price) : 0;
}

async function ensureCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

function serialize(
  cartId: number,
  rows: Array<{
    id: number;
    productId: string;
    variantId: string | null;
    quantity: number;
    unitPrice: number;
    title: string;
    image: string | null;
    stock: number;
    moq: number;
    variantLabel: string | null;
  }>,
) {
  const items = rows
    .filter((row) => row.quantity > 0)
    .map((row) => ({
      id: row.id,
      productId: row.productId,
      variantId: row.variantId,
      variantLabel: row.variantLabel,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      price: row.unitPrice,
      title: row.title,
      image: row.image,
      lineTotal: row.unitPrice * row.quantity,
      product: {
        id: row.productId,
        title: row.title,
        titleEn: row.title,
        image: row.image,
        stock: row.stock,
        moq: row.moq,
      },
    }));
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    cartId,
    items,
    subtotal,
    discount: 0,
    gst: 0,
    shippingFee: 0,
    serviceFee: 0,
    obDiscount: 0,
    total: subtotal,
    itemCount,
    codAllowed: true,
    retailQuantityOrder: true,
  };
}

async function readCart(userId: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          product: { include: { productAssets: { orderBy: { sortOrder: 'asc' } } } },
          variant: true,
        },
      },
    },
  });
  if (!cart) return serialize(0, []);
  const rows = cart.items.map((item) => {
    const assets = item.product?.productAssets ?? [];
    const image = assets.find((a) => a.isPrimary)?.url ?? assets[0]?.url ?? null;
    const title = item.product?.titleEn ?? 'Product';
    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      title,
      image,
      stock: item.variant?.stock ?? item.product?.stock ?? 0,
      moq: item.product?.moq ?? 1,
      variantLabel: item.variant?.nameEn ?? null,
    };
  });
  return serialize(cart.id, rows);
}

export async function getStorefrontCart(userId: string) {
  return readCart(userId);
}

export async function addStorefrontCartItem(userId: string, input: CartLineInput) {
  const productId = cleanId(input.productId);
  const quantity = Math.max(1, Math.floor(Number(input.quantity) || 1));
  const variantId = cleanId(input.variantId) || null;
  if (!productId) throw new CartError(400, 'productId required');

  const product = await loadProduct(productId);
  if (variantId) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant || variant.isActive === false) throw new CartError(400, 'This option is unavailable');
  }
  const stock = variantId
    ? product.variants.find((v) => v.id === variantId)?.stock ?? product.stock
    : product.stock;
  const cart = await ensureCart(userId);
  const existing = await prisma.cartItem.findFirst({
    where: { cartId: cart.id, productId, variantId },
  });
  const nextQty = (existing?.quantity ?? 0) + quantity;
  if (stock > 0 && nextQty > stock) {
    throw new CartError(400, `Only ${stock} units in stock for this option.`);
  }
  const unitPrice = retailUnitPrice(product, variantId);
  if (existing) {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: nextQty, unitPrice, customerType: 'retail' },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        productId,
        variantId,
        quantity: nextQty,
        unitPrice,
        customerType: 'retail',
      },
    });
  }
  return readCart(userId);
}

export async function updateStorefrontCartItem(userId: string, input: CartLineInput) {
  const productId = cleanId(input.productId);
  const quantity = Math.floor(Number(input.quantity) || 0);
  const variantId = cleanId(input.variantId) || null;
  if (!productId) throw new CartError(400, 'productId required');
  if (quantity <= 0) return removeStorefrontCartItem(userId, productId, variantId);

  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) throw new CartError(404, 'Cart not found');
  const existing = await prisma.cartItem.findFirst({
    where: { cartId: cart.id, productId, variantId },
  });
  if (!existing) throw new CartError(404, 'Item not in cart');
  const product = await loadProduct(productId);
  const stock = variantId
    ? product.variants.find((v) => v.id === variantId)?.stock ?? product.stock
    : product.stock;
  if (stock > 0 && quantity > stock) {
    throw new CartError(400, `Only ${stock} units in stock for this option.`);
  }
  await prisma.cartItem.update({
    where: { id: existing.id },
    data: { quantity, unitPrice: retailUnitPrice(product, variantId) },
  });
  return readCart(userId);
}

export async function removeStorefrontCartItem(userId: string, productId: string, variantId?: string | null) {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) return serialize(0, []);
  const variant = cleanId(variantId) || null;
  if (variant) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId, variantId: variant } });
  } else {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
  }
  return readCart(userId);
}
