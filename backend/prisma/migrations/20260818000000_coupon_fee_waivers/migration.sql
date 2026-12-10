-- New coupon types: waive delivery, service charge, VAT/GST, or all extra charges.
ALTER TYPE "CouponType" ADD VALUE IF NOT EXISTS 'free_service';
ALTER TYPE "CouponType" ADD VALUE IF NOT EXISTS 'free_vat';
ALTER TYPE "CouponType" ADD VALUE IF NOT EXISTS 'free_fees';
