import { Product } from "@/models/Product";
import { PromoSegment, parsePromoSegments } from "@/models/PromoSegment";
import { variantLabel } from "@/components/discount/Promotion/product_picker/types";

/** gift — подарок за покупку, tiered_discount — ступенчатая скидка от количества товаров. */
export type PromotionType = "gift" | "tiered_discount";

export interface PromotionTier {
  /** От скольких штук действует ступень. */
  min_quantity: number | null;
  discount_percent: number | null;
}

export class Promotion {
  id: number | undefined;
  type: PromotionType;
  /** Ступени скидки (только у ступенчатой акции). */
  tiers: PromotionTier[];
  name: string | undefined;
  description: string | null | undefined;
  startsAt: string | undefined;
  endsAt: string | undefined;
  minPurchaseAmount: number | null | undefined;
  allowPromoCodes: boolean | undefined;
  isStackable: boolean | undefined;
  isActive: boolean | undefined;
  priority: number | undefined;
  maxUses: number | null | undefined;
  timesUsed: number | undefined;
  createdAt: string | undefined;
  updatedAt: string | undefined;

  triggerProducts: Product[] | null | undefined;
  giftProducts: { product: Product; quantity: number }[] | null | undefined;

  triggerProductIds: number[];
  giftProductsData: { product_id: number; quantity: number; variant_ids?: number[] | null }[];
  /** Выбранные варианты триггеров: product_id → ID вариантов (нет записи — все). */
  triggerVariants: Record<number, number[]>;
  /** Подписи выбранных вариантов по их ID («100 мл», «S · Чёрный»). */
  variantLabels: Record<number, string>;

  /** Сегменты клиентов, к которым привязана акция (пусто — доступна всем). */
  segments: PromoSegment[];

  constructor() {
    this.id = undefined;
    this.type = "gift";
    this.tiers = [];
    this.name = undefined;
    this.description = null;
    this.startsAt = undefined;
    this.endsAt = undefined;
    this.minPurchaseAmount = null;
    this.allowPromoCodes = false;
    this.isStackable = false;
    this.isActive = true;
    this.priority = 10;
    this.maxUses = null;
    this.timesUsed = 0;
    this.createdAt = undefined;
    this.updatedAt = undefined;

    this.triggerProducts = null;
    this.giftProducts = null;
    this.triggerProductIds = [];
    this.giftProductsData = [];
    this.triggerVariants = {};
    this.variantLabels = {};
    this.segments = [];
  }

  get isTiered(): boolean {
    return this.type === "tiered_discount";
  }

  /** «от 3 шт. −10%, от 5 шт. −15%» */
  get tiersLabel(): string {
    return this.tiers
      .map((tier) => `от ${tier.min_quantity} шт. −${tier.discount_percent}%`)
      .join(", ");
  }

  get usageLabel(): string {
    const used = this.timesUsed || 0;
    const max = this.maxUses || "∞";
    return `${used} / ${max}`;
  }

  get statusLabel(): string {
    if (!this.isActive) return "Неактивна";

    const now = new Date();
    const start = this.startsAt ? new Date(this.startsAt) : null;
    const end = this.endsAt ? new Date(this.endsAt) : null;

    if (start && now < start) return "Запланирована";
    if (end && now > end) return "Завершена";

    return "Активна";
  }

  static fromJSON(json: any): Promotion {
    const promotion = new Promotion();
    promotion.id = json.id;
    promotion.type = json.type === "tiered_discount" ? "tiered_discount" : "gift";
    promotion.tiers = (json.tiers ?? []).map((tier: any) => ({
      min_quantity: Number(tier.min_quantity),
      discount_percent: Number(tier.discount_percent),
    }));
    promotion.name = json.name;
    promotion.description = json.description ?? null;
    promotion.startsAt = json.starts_at ?? undefined;
    promotion.endsAt = json.ends_at ?? undefined;
    promotion.minPurchaseAmount = json.min_purchase_amount ?? null;
    promotion.allowPromoCodes = !!json.allow_promo_codes;
    promotion.isStackable = !!json.is_stackable;
    promotion.isActive = !!json.is_active;
    promotion.priority = json.priority ?? 10;
    promotion.maxUses = json.max_uses ?? null;
    promotion.timesUsed = json.times_used ?? 0;
    promotion.createdAt = json.created_at;
    promotion.updatedAt = json.updated_at;
    promotion.segments = parsePromoSegments(json.segments);

    // Trigger products
    promotion.triggerProductIds = json.trigger_products
      ? json.trigger_products.map((item: any) => item.id || item.product_id)
      : [];
    promotion.triggerProducts = json.trigger_products
      ? json.trigger_products.map((item: any) => {
          // API returns products directly in the array, not nested under 'product'
          const productData = item.product || item;
          return productData ? Product.fromJSON(productData) : null;
        }).filter((p: any) => p !== null)
      : null;

    // Gift products
    promotion.giftProductsData = json.gift_products
      ? json.gift_products.map((item: any) => ({
          product_id: item.id || item.product_id,
          quantity: item.pivot?.quantity || item.quantity || 1,
          variant_ids: item.pivot?.variant_ids ?? item.variant_ids ?? null,
        }))
      : [];

    (json.trigger_products ?? []).forEach((item: any) => {
      const ids = item.pivot?.variant_ids;
      if (ids?.length) promotion.triggerVariants[item.id || item.product_id] = ids;
    });
    [...(json.trigger_products ?? []), ...(json.gift_products ?? [])].forEach((item: any) => {
      (item.selected_variants ?? []).forEach((v: any) => {
        promotion.variantLabels[v.id] = variantLabel(v);
      });
    });

    promotion.giftProducts = json.gift_products
      ? json.gift_products.map((item: any) => {
          // API returns products directly in the array, not nested under 'product'
          const productData = item.product || item;
          return productData ? {
            product: Product.fromJSON(productData),
            quantity: item.pivot?.quantity || item.quantity || 1,
          } : null;
        }).filter((g: any) => g !== null)
      : null;

    return promotion;
  }

  toJSON(): any {
    return {
      type: this.type,
      ...(this.isTiered ? { tiers: this.tiers } : {}),
      name: this.name ?? null,
      description: this.description ?? null,
      starts_at: this.startsAt ?? null,
      ends_at: this.endsAt ?? null,
      min_purchase_amount: this.minPurchaseAmount ?? null,
      allow_promo_codes: this.allowPromoCodes ?? false,
      is_stackable: this.isStackable ?? false,
      is_active: this.isActive ?? true,
      priority: this.priority ?? 10,
      max_uses: this.maxUses ?? null,
      trigger_product_ids: this.triggerProductIds ?? [],
      trigger_variants: this.triggerVariants ?? {},
      gift_products: this.isTiered ? [] : (this.giftProductsData ?? []),
    };
  }

  clone(): Promotion {
    const cloned = new Promotion();

    cloned.id = this.id;
    cloned.type = this.type;
    cloned.tiers = this.tiers.map((tier) => ({ ...tier }));
    cloned.name = this.name;
    cloned.description = this.description;
    cloned.startsAt = this.startsAt;
    cloned.endsAt = this.endsAt;
    cloned.minPurchaseAmount = this.minPurchaseAmount;
    cloned.allowPromoCodes = this.allowPromoCodes;
    cloned.isStackable = this.isStackable;
    cloned.isActive = this.isActive;
    cloned.priority = this.priority;
    cloned.maxUses = this.maxUses;
    cloned.timesUsed = this.timesUsed;
    cloned.createdAt = this.createdAt;
    cloned.updatedAt = this.updatedAt;
    cloned.segments = this.segments;

    cloned.triggerProductIds = this.triggerProductIds
      ? [...this.triggerProductIds]
      : [];
    cloned.giftProductsData = this.giftProductsData
      ? JSON.parse(JSON.stringify(this.giftProductsData))
      : [];

    cloned.triggerVariants = JSON.parse(JSON.stringify(this.triggerVariants ?? {}));
    cloned.variantLabels = { ...this.variantLabels };

    cloned.triggerProducts = this.triggerProducts
      ? this.triggerProducts.map((p) => p.clone())
      : null;
    cloned.giftProducts = this.giftProducts
      ? this.giftProducts.map((g) => ({
          product: g.product.clone(),
          quantity: g.quantity,
        }))
      : null;

    return cloned;
  }
}
