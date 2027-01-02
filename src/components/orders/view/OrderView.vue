<template>
  <Loader v-if="isLoading" />
  <div v-else-if="!order" class="p-6 text-sm text-gray-500">Заказ не найден</div>
  <div v-else class="space-y-6">
    <OrderHeader
      :order="order"
      :neighbors="neighbors"
      :view-order-url="viewOrderUrl"
      :copying="isCopying"
      @copy="onCopy"
    />

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <!-- Основная колонка -->
      <div class="space-y-6 lg:col-span-2">
        <OrderStatuses :order="order" :balance="paymentBalance" @update="onStatusUpdate" @refresh="fetchOrder(order.id)" />
        <OrderRedEnvelope :order-id="order.id" @changed="fetchOrder(order.id)" />
        <OrderActions
          :order="order"
          :locked="compositionLocked"
          :saving-discount="isSavingDiscount"
          @add-position="onAddPosition"
          @add-gift="onAddGift"
          @coupon-select="onCouponSelected"
          @discount-select="onDiscountSelected"
          @manual-discount-add="onManualDiscountAdd"
        />

        <div
          v-if="appliedCouponCode"
          class="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3"
        >
          <div class="text-sm text-emerald-800">
            Применён купон:
            <span class="font-semibold">{{ appliedCouponCode }}</span>
            <span v-if="couponSavings > 0">
              · скидка по промокоду {{ formatPrice(couponSavings) }}
            </span>
            <span
              v-if="couponNotApplicableCount > 0"
              class="ml-2 text-amber-700"
            >
              ({{ couponNotApplicableCount }}
              {{ pluralizeProducts(couponNotApplicableCount) }} без скидки)
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="text-emerald-700 hover:text-emerald-900"
            :disabled="isSavingCoupon"
            @click="clearCoupon"
          >
            Снять
          </Button>
        </div>

        <!-- Все применённые скидки: auto (от привязки Product↔Discount) + ручные (admin add) -->
        <div
          v-if="combinedDiscounts.length"
          class="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3"
        >
          <div class="mb-2 flex items-center justify-between gap-3">
            <div class="text-sm font-semibold text-blue-900">
              Применённые скидки ({{ combinedDiscounts.length }})
            </div>
            <Button
              v-if="visibleManualDiscounts.length + oneOffDiscounts.length > 1 && !compositionLocked"
              type="button"
              variant="ghost"
              size="sm"
              class="text-blue-700 hover:text-blue-900"
              :disabled="isSavingDiscount"
              @click="clearAllDiscounts"
            >
              Снять все ручные
            </Button>
          </div>
          <ul class="space-y-1.5">
            <li
              v-for="discount in combinedDiscounts"
              :key="`${discount.kind}-${discount.id}`"
              :class="[
                'flex items-center justify-between gap-3 rounded border border-blue-100 px-3 py-2 text-sm',
                Number(discount.applied_amount) <= 0
                  ? 'bg-gray-50 text-gray-500 italic'
                  : 'bg-white/60 text-blue-800',
              ]"
            >
              <div class="flex items-center gap-2">
                <span
                  v-if="discount.kind === 'auto'"
                  class="rounded bg-blue-200/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-900"
                  title="Применяется автоматически из карточки товара"
                >
                  авто
                </span>
                <span
                  v-if="discount.kind === 'tier'"
                  class="rounded bg-emerald-200/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-900"
                  title="Ступенчатая акция: процент зависит от количества товаров и зафиксирован при оформлении заказа"
                >
                  акция
                </span>
                <span
                  v-if="Number(discount.applied_amount) <= 0"
                  class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800"
                  :title="discount.kind === 'auto'
                    ? 'Скидка есть у товара в каталоге, но позиция в заказе без неё (например, добавлена по полной или ручной цене, или скидку перекрыл промокод). Реальная экономия — 0 ₽.'
                    : 'Скидка прицеплена к заказу, но не подходит ни к одной позиции (например, привязана к другим товарам, или перекрыта промокодом). Реальная экономия — 0 ₽.'"
                >
                  не применена
                </span>
                <span
                  v-if="discount.kind === 'oneoff'"
                  class="rounded bg-violet-200/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-900"
                  title="Разовая скидка: задана менеджером и действует только в этом заказе"
                >
                  ручная
                </span>
                <span class="font-medium">{{ discount.name }}</span>
                <span
                  v-if="discount.type === 'percentage'"
                  :class="[
                    'text-xs',
                    Number(discount.applied_amount) <= 0
                      ? 'text-gray-400'
                      : 'text-blue-600',
                  ]"
                >
                  {{ formatDiscountTypeLabel(discount) }}
                </span>
                <span
                  v-if="Number(discount.applied_amount) > 0"
                  class="text-xs text-blue-700"
                >
                  | −{{ formatPrice(discount.applied_amount) }}
                </span>
              </div>
              <Button
                v-if="(discount.kind === 'manual' || discount.kind === 'oneoff') && !compositionLocked"
                type="button"
                variant="ghost"
                size="sm"
                class="text-blue-700 hover:text-blue-900"
                :disabled="isSavingDiscount"
                @click="discount.kind === 'oneoff' ? removeManualDiscount(discount.id) : clearDiscount(discount.id)"
              >
                Снять
              </Button>
            </li>
          </ul>
        </div>

        <OrderItemsTable
          :items="order.items || []"
          :summary="summary"
          :saving="isSavingItems"
          :locked="compositionLocked"
          @save="onItemsSave"
        />
        <OrderDeliveryRow
          :delivery-term="deliveryTerm"
          :order="order"
          :saving="isSavingDelivery"
          @save="onDeliverySave"
          @refresh="fetchOrder(order.id)"
        />
        <!-- Комментарий клиента: сразу под блоком «Доставка» -->
        <OrderComments :order="order" />
        <OrderTotals :order="order" :summary="summary" />
        <OrderPaymentBalance
          :balance="paymentBalance"
          :order-id="order.id"
          :refundable-payments="refundablePayments"
          :locked="compositionLocked"
          :topup="topup"
          @refresh="fetchOrder(order.id)"
        />
        <OrderCustomFields
          :fields="customFields"
          :saving="isSavingCustomFields"
          @save="onCustomFieldsSave"
        />
        <OrderSellerComment
          :order="order"
          :saving="isSavingSellerComment"
          @save="onSellerCommentSave"
        />
        <OrderHistory :history="history" />
        <OrderSimilarClients :clients="similarClients" />
      </div>

      <!-- Боковая колонка -->
      <aside class="space-y-6">
        <div class="flex items-center justify-between px-1">
          <span class="text-sm font-medium text-gray-600">Информация</span>
          <button type="button" class="text-xs text-blue-600 hover:text-blue-800" @click="isSidebarEditing = !isSidebarEditing">
            {{ isSidebarEditing ? 'Готово' : 'Настроить порядок' }}
          </button>
        </div>

        <div
          v-for="(card, index) in orderedSideCards"
          :key="card.id"
          :draggable="isSidebarEditing"
          :class="isSidebarEditing ? 'rounded-lg border border-dashed border-blue-300 bg-blue-50/30 p-1' : ''"
          @dragstart="onSideCardDragStart(card.id)"
          @dragover.prevent
          @drop="onSideCardDrop(card.id)"
        >
          <div v-if="isSidebarEditing" class="mb-1 flex items-center justify-between px-2 text-xs text-gray-500">
            <span class="cursor-grab select-none">⋮⋮ {{ card.label }}</span>
            <span class="flex gap-1">
              <button type="button" class="rounded px-1 hover:bg-blue-100 disabled:opacity-40" :disabled="index === 0" title="Переместить выше" @click="moveSideCard(index, -1)">↑</button>
              <button type="button" class="rounded px-1 hover:bg-blue-100 disabled:opacity-40" :disabled="index === orderedSideCards.length - 1" title="Переместить ниже" @click="moveSideCard(index, 1)">↓</button>
            </span>
          </div>
          <component :is="card.component" v-bind="card.props" v-on="card.listeners" />
        </div>

        <button v-if="isSidebarEditing" type="button" class="w-full text-xs text-gray-500 hover:text-gray-800" @click="resetSideCardOrder">Сбросить порядок</button>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import axios from "axios";

import Loader from "@/components/common/Loader.vue";
import Button from "@/components/ui/button/Button.vue";
import { toast } from "vue-sonner";

import OrderHeader from "./partials/OrderHeader.vue";
import OrderStatuses from "./partials/OrderStatuses.vue";
import OrderActions from "./partials/OrderActions.vue";
import OrderItemsTable from "./partials/OrderItemsTable.vue";
import OrderDeliveryRow from "./partials/OrderDeliveryRow.vue";
import OrderTotals from "./partials/OrderTotals.vue";
import OrderPaymentBalance from "./partials/OrderPaymentBalance.vue";
import OrderCustomFields from "./partials/OrderCustomFields.vue";
import OrderComments from "./partials/OrderComments.vue";
import OrderRedEnvelope from "./partials/OrderRedEnvelope.vue";
import OrderSellerComment from "./partials/OrderSellerComment.vue";
import OrderHistory from "./partials/OrderHistory.vue";
import OrderSimilarClients from "./partials/OrderSimilarClients.vue";

import SideApps from "./partials/side/SideApps.vue";
import SideDelivery from "./partials/side/SideDelivery.vue";
import SideClient from "./partials/side/SideClient.vue";
import SideTasks from "./partials/side/SideTasks.vue";
import SideCdek from "./partials/side/SideCdek.vue";
import SideSource from "./partials/side/SideSource.vue";
import SideViewedProducts from "./partials/side/SideViewedProducts.vue";
import SidePaymentWidgets from "./partials/side/SidePaymentWidgets.vue";
import SideMoySklad from "./partials/side/SideMoySklad.vue";

import { useOrderInlineEdit } from "@/composables/orders/useOrderInlineEdit";

const route = useRoute();
const router = useRouter();

const isLoading = ref(true);
const order = ref(null);
const summary = ref(null);
const clientStats = ref(null);
const history = ref([]);
const payments = ref([]);
const paymentBalance = ref(null);
const pochtaShipment = ref(null);
const deliveryTerm = ref(null);
const refundablePayments = ref([]);
const topup = ref(null);
const compositionLocked = ref(false);
const tasks = ref([]);
const customFields = ref([]);
const viewedProducts = ref([]);
const source = ref({});
const neighbors = ref({ prev_id: null, next_id: null });
const similarClients = ref([]);
const viewOrderUrl = ref(null);

const { saveOrderPatch } = useOrderInlineEdit();

const isSavingItems = ref(false);
const isSavingDelivery = ref(false);
const isSavingClient = ref(false);
const isSavingCoupon = ref(false);
const isSavingCustomFields = ref(false);
const isSavingDiscount = ref(false);
const isSavingSellerComment = ref(false);

const sideCardStorageKey = "again:order-side-card-order";
const defaultSideCardOrder = ["apps", "delivery", "client", "tasks", "cdek", "source", "viewed-products", "payments", "moysklad"];
const sideCardOrder = ref([...defaultSideCardOrder]);
const isSidebarEditing = ref(false);
const draggedSideCardId = ref(null);

const sideCardMap = computed(() => ({
  apps: {id: "apps", label: "Приложения", component: SideApps, props: {order: order.value}, listeners: {}},
  delivery: {id: "delivery", label: "Доставка", component: SideDelivery, props: {order: order.value, saving: isSavingDelivery.value, pochtaShipment: pochtaShipment.value, deliveryTerm: deliveryTerm.value}, listeners: {save: onDeliverySave, refresh: () => fetchOrder(order.value.id)}},
  client: {id: "client", label: "Клиент", component: SideClient, props: {client: order.value?.client, order: order.value, stats: clientStats.value, saving: isSavingClient.value}, listeners: {save: onClientSave}},
  tasks: {id: "tasks", label: "Задачи", component: SideTasks, props: {orderId: order.value?.id, tasks: tasks.value}, listeners: {refresh: () => fetchOrder(order.value.id)}},
  cdek: {id: "cdek", label: "СДЭК", component: SideCdek, props: {order: order.value}, listeners: {refresh: () => fetchOrder(order.value.id)}},
  source: {id: "source", label: "Источник", component: SideSource, props: {source: source.value}, listeners: {}},
  "viewed-products": {id: "viewed-products", label: "Просмотренные товары", component: SideViewedProducts, props: {products: viewedProducts.value}, listeners: {}},
  payments: {id: "payments", label: "Платежи", component: SidePaymentWidgets, props: {payments: payments.value}, listeners: {}},
  moysklad: {id: "moysklad", label: "МойСклад", component: SideMoySklad, props: {order: order.value}, listeners: {refresh: () => fetchOrder(order.value.id)}},
}));

const orderedSideCards = computed(() => sideCardOrder.value.map((id) => sideCardMap.value[id]).filter(Boolean));
const persistSideCardOrder = () => localStorage.setItem(sideCardStorageKey, JSON.stringify(sideCardOrder.value));
const moveSideCard = (index, direction) => {
  const target = index + direction;
  if (target < 0 || target >= sideCardOrder.value.length) return;
  const order = [...sideCardOrder.value];
  [order[index], order[target]] = [order[target], order[index]];
  sideCardOrder.value = order;
  persistSideCardOrder();
};
const onSideCardDragStart = (id) => { draggedSideCardId.value = id; };
const onSideCardDrop = (targetId) => {
  const sourceId = draggedSideCardId.value;
  draggedSideCardId.value = null;
  if (!sourceId || sourceId === targetId) return;
  const order = sideCardOrder.value.filter((id) => id !== sourceId);
  order.splice(order.indexOf(targetId), 0, sourceId);
  sideCardOrder.value = order;
  persistSideCardOrder();
};
const resetSideCardOrder = () => {
  sideCardOrder.value = [...defaultSideCardOrder];
  persistSideCardOrder();
};

// Состояние купона
const appliedCouponCode = ref("");
const couponSavings = ref(0);
const couponNotApplicableCount = ref(0);

// Состояние скидок:
//  - autoDiscounts:    скидки от привязки Product↔Discount (применяются автоматически).
//                       Считаются бэком в OrderDiscountService::getAutoDiscountsSummary.
//                       В UI помечены как «авто», без кнопки «Снять».
//  - appliedDiscounts: ручные скидки, добавленные админом (pivot order_applied_discounts).
//                       Стекаются поверх auto, можно снять по одной.
// Каждая запись: { id, name, type, value, discount_type, applied_amount }.
const autoDiscounts = ref([]);
// Ступенчатые акции («3 товара — 10%»): процент зафиксирован при оформлении, снять нельзя.
const tierDiscounts = ref([]);
const appliedDiscounts = ref([]);
// Разовые скидки этого заказа (название, % или ₽): в общем списке скидок их нет.
const oneOffDiscounts = ref([]);

// Объединённый список для рендера: auto идут первыми (как они «срабатывают»),
// затем ручные в порядке pivot.position.
//
// Дедупликация по discount.id: если та же скидка пришла и в auto, и в
// applied_discounts (в БД одна и та же Discount привязана и к Product, и к
// Order через pivot), показываем её один раз — как auto. На бэке такой дубль
// уже фильтруется в OrderViewController, но защищаемся ещё и здесь, чтобы
// другие эндпоинты (например, ответы /orders/{id}/discount после attach/
// detach) не нарисовали лишнюю строку.
const combinedDiscounts = computed(() => {
  const autoIds = new Set(autoDiscounts.value.map((d) => Number(d.id)));
  return [
    ...autoDiscounts.value.map((d) => ({ ...d, kind: "auto" })),
    ...tierDiscounts.value.map((d) => ({ ...d, kind: "tier" })),
    ...appliedDiscounts.value
      .filter((d) => !autoIds.has(Number(d.id)))
      .map((d) => ({ ...d, kind: "manual" })),
    ...oneOffDiscounts.value.map((d) => ({ ...d, kind: "oneoff" })),
  ];
});

// Список ручных скидок без дублей с auto — нужен, чтобы кнопка
// «Снять все ручные» / условие на её показ не учитывали уже-auto-записи.
const visibleManualDiscounts = computed(() => {
  const autoIds = new Set(autoDiscounts.value.map((d) => Number(d.id)));
  return appliedDiscounts.value.filter((d) => !autoIds.has(Number(d.id)));
});

const fetchOrder = async (id) => {
  isLoading.value = true;
  try {
    const { data } = await axios.get(`/orders/${id}/view`);
    order.value = data?.order ?? null;
    summary.value = data?.summary ?? null;
    clientStats.value = data?.client_stats ?? null;
    history.value = data?.history ?? [];
    payments.value = data?.payments ?? [];
    paymentBalance.value = data?.payment_balance ?? null;
    pochtaShipment.value = data?.pochta_shipment ?? null;
    deliveryTerm.value = data?.delivery_term ?? null;
    refundablePayments.value = data?.refundable_payments ?? [];
    topup.value = data?.topup ?? null;
    compositionLocked.value = Boolean(data?.composition_locked);
    tasks.value = data?.tasks ?? [];
    customFields.value = data?.custom_fields ?? [];
    viewedProducts.value = data?.viewed_products ?? [];
    source.value = data?.source ?? {};
    neighbors.value = data?.neighbors ?? { prev_id: null, next_id: null };
    similarClients.value = Array.isArray(data?.similar_clients)
      ? data.similar_clients
      : [];
    viewOrderUrl.value = data?.view_order_url ?? null;

    // Синхронизируем состояние купона с заказом
    appliedCouponCode.value = order.value?.promo_code?.code || "";
    couponSavings.value = Number(order.value?.total_promo_discount || 0);

    // Синхронизируем список ручных скидок.
    // Бэк отдаёт order.applied_discounts — массив Discount c pivot.applied_amount.
    const appliedList = Array.isArray(order.value?.applied_discounts)
      ? order.value.applied_discounts
      : [];
    appliedDiscounts.value = appliedList.map((d) => ({
      id: d.id,
      name: d.name || "Скидка",
      type: d.type,
      value: d.value,
      discount_type: d.discount_type,
      applied_amount: Number(d.pivot?.applied_amount ?? 0),
      position: Number(d.pivot?.position ?? 0),
    }));

    oneOffDiscounts.value = (order.value?.manual_discounts ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      value: d.value,
      applied_amount: Number(d.applied_amount ?? 0),
    }));

    tierDiscounts.value = (order.value?.tier_discounts ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      type: "percentage",
      value: d.percent,
      applied_amount: Number(d.applied_amount ?? 0),
    }));

    // Авто-скидки (Product↔Discount) — посчитаны бэком, приходят в order.auto_discounts.
    const autoList = Array.isArray(order.value?.auto_discounts)
      ? order.value.auto_discounts
      : [];
    autoDiscounts.value = autoList.map((d) => ({
      id: d.id,
      name: d.name || "Скидка",
      type: d.type,
      value: d.value,
      discount_type: d.discount_type,
      applied_amount: Number(d.applied_amount ?? 0),
    }));
  } catch (e) {
    console.error("Failed to load order view", e);
    order.value = null;
  } finally {
    isLoading.value = false;
  }
};

/**
 * Универсальный сейв: применяет patch к текущему order и шлёт PUT /orders/{id}.
 * После успешного сохранения перечитывает заказ.
 */
const applyPatch = async (patch, savingRef) => {
  if (!order.value || !route.params.id) return false;
  if (savingRef) savingRef.value = true;
  try {
    await saveOrderPatch(route.params.id, order.value, patch);
    await fetchOrder(route.params.id);
    return true;
  } catch (e) {
    console.error("Failed to save order patch", e);
    return false;
  } finally {
    if (savingRef) savingRef.value = false;
  }
};

// === Хендлеры секций ===

// Статусы и менеджер: auto-save при выборе
const onStatusUpdate = async (patch) => {
  if (!await applyPatch(patch)) {
    await fetchOrder(route.params.id);
  }
};

// Позиции: сохранение через явную кнопку Сохранить
const onItemsSave = async (newItems) => {
  await applyPatch({ items: newItems }, isSavingItems);
};

// Добавление позиции: сразу аппендим в items и сохраняем
// Принимает либо {product, variant} (новая модалка с выбором вариантов),
// либо просто product (на случай старого вызова).
const onAddPosition = async (payload) => {
  const product = payload?.product ?? payload;
  const variant = payload?.variant ?? null;
  if (!product?.id) return;

  const variantId = variant?.id ?? null;
  const price = Number(variant?.price ?? product?.price ?? 0);
  const stockQty = variant
    ? Number(variant.stock_quantity ?? variant.inventory_balance ?? 0)
    : Number(product.stock_quantity ?? 0);

  const existingItems = Array.isArray(order.value?.items)
    ? order.value.items.map((it) => ({ ...it }))
    : [];

  // Если такая позиция уже есть — увеличим количество
  // Подарок (акции или от магазина) не наращиваем: новая платная позиция идёт своей строкой.
  const existing = existingItems.find(
    (it) =>
      !it.is_gift &&
      `${it.product_id ?? it.product?.id ?? ""}` === `${product.id}` &&
      `${it.variant_id ?? it.product_variant_id ?? it.variant?.id ?? ""}` ===
        `${variantId ?? ""}`,
  );

  if (existing) {
    existing.quantity = Number(existing.quantity || 0) + 1;
  } else {
    existingItems.push({
      product_id: product.id,
      variant_id: variantId,
      product_variant_id: variantId,
      color_id: variant?.color?.id ?? null,
      quantity: 1,
      unit_price: price,
      price,
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        weight: product.weight ?? null,
        stock_quantity: product.stock_quantity ?? 0,
        images: product.images ?? [],
      },
      variant: variant
        ? {
            id: variant.id,
            name: variant.name,
            sku: variant.sku,
            price: variant.price,
            stock_quantity: stockQty,
          }
        : null,
    });
  }

  await applyPatch({ items: existingItems });
};

// Подарок от магазина: строка за 0 ₽ с причиной. Сервер списывает остаток и пишет причину в историю заказа.
const onAddGift = async ({ entries, reason }) => {
  const existingItems = Array.isArray(order.value?.items)
    ? order.value.items.map((it) => ({ ...it }))
    : [];

  for (const entry of entries || []) {
    const product = entry?.product ?? entry;
    const variant = entry?.variant ?? null;
    if (!product?.id) continue;
    const variantId = variant?.id ?? null;
    const price = Number(variant?.price ?? product?.price ?? 0);

    existingItems.push({
      product_id: product.id,
      variant_id: variantId,
      product_variant_id: variantId,
      color_id: variant?.color?.id ?? null,
      quantity: 1,
      unit_price: price,
      price,
      is_gift: true,
      gift_reason: reason,
      product: { id: product.id, name: product.name, sku: product.sku },
      variant: variant ? { id: variant.id, name: variant.name, sku: variant.sku } : null,
    });
  }

  await applyPatch({ items: existingItems });
};

// Доставка
const onDeliverySave = async (payload) => {
  const { onSuccess, ...patch } = payload || {};
  const ok = await applyPatch(patch, isSavingDelivery);
  if (ok && typeof onSuccess === "function") onSuccess();
  // Сумму без галочки обнулило правило бесплатной доставки: говорим об этом, а не молчим.
  if (ok && patch.delivery_cost > 0 && !patch.delivery_cost_manual && order.value?.free_shipping_rule_id) {
    toast.warning(
      "Доставка осталась бесплатной по акции. Чтобы взять сумму с клиента, отметьте галочку под стоимостью и сохраните ещё раз.",
      { duration: 10000 },
    );
  }
};

// Клиент
const onClientSave = async (payload) => {
  const { onSuccess, ...patch } = payload || {};
  const ok = await applyPatch(patch, isSavingClient);
  if (ok && typeof onSuccess === "function") onSuccess();
};

// Поля заказа (кастомные поля)
const onCustomFieldsSave = async (payload) => {
  const { onSuccess, ...patch } = payload || {};
  const ok = await applyPatch(patch, isSavingCustomFields);
  if (ok && typeof onSuccess === "function") onSuccess();
};

// Комментарий продавца (внутренний)
const onSellerCommentSave = async (payload) => {
  const { onSuccess, ...patch } = payload || {};
  const ok = await applyPatch(patch, isSavingSellerComment);
  if (ok && typeof onSuccess === "function") onSuccess();
};

// Купон: валидация, применение и снятие.
// Логика повторяет OrderCreate, но применяется к существующему заказу через PUT.
const formatPrice = (value) => {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 2,
  }).format(amount);
};

const pluralizeProducts = (count) => {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "товар";
  if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100))
    return "товара";
  return "товаров";
};

const buildPromoCheckUrl = (code) => {
  const params = new URLSearchParams();
  params.append("code", code);

  const clientId = order.value?.client?.id ?? order.value?.client_id ?? null;
  if (clientId) {
    params.append("client_id", String(clientId));
  }

  // Передаём order_id чтобы бэкенд исключил текущий заказ из проверки usages
  if (order.value?.id) {
    params.append("order_id", String(order.value.id));
  }

  const items = Array.isArray(order.value?.items) ? order.value.items : [];
  items.forEach((item) => {
    const productId = item.product_id ?? item.product?.id;
    if (!productId) return;
    const variantId =
      item.variant_id ?? item.product_variant_id ?? item.variant?.id ?? null;
    if (variantId) {
      params.append(`product_ids[${productId}][]`, String(variantId));
    } else {
      params.append(`product_ids[${productId}]`, "");
    }
    // Количества нужны для фиксированного промокода: его номинал делится на весь заказ.
    params.append(`quantities[${productId}][${variantId ?? 0}]`, String(Math.max(1, Number(item.quantity) || 1)));
  });

  return `/promo-codes/validate?${params.toString()}`;
};

const onCouponSelected = async (promoCode) => {
  if (!promoCode?.code) return;
  if (appliedCouponCode.value === promoCode.code) return;

  const clientId = order.value?.client?.id ?? order.value?.client_id ?? null;
  const items = Array.isArray(order.value?.items) ? order.value.items : [];

  if (!clientId) {
    toast.error("Купон не применён", { description: "Сначала выберите клиента для заказа." });
    return;
  }

  if (!items.length) {
    toast.error("Купон не применён", { description: "Добавьте хотя бы одну позицию в заказ." });
    return;
  }

  // Превалидация — чтобы получить читаемое сообщение и показать предполагаемую скидку.
  try {
    const url = buildPromoCheckUrl(promoCode.code);
    const { data: response } = await axios.get(url);

    if (!response?.success) {
      toast.error("Промокод не применён", { description: response?.message || "Не удалось применить промокод" });
      return;
    }

    couponNotApplicableCount.value = Array.isArray(
      response?.not_applicable_products,
    )
      ? response.not_applicable_products.length
      : 0;

    const ok = await applyPatch(
      { promo_code: promoCode.code },
      isSavingCoupon,
    );
    if (ok) {
      appliedCouponCode.value = promoCode.code;
      toast.success("Купон применён", {
        description: response.message || `Промокод ${promoCode.code} применён к заказу.`,
      });
    } else {
      toast.error("Промокод не применён", { description: "Не удалось применить промокод к заказу." });
    }
  } catch (error) {
    const message =
      error?.response?.data?.message || "Ошибка при применении промокода";
    toast.error("Промокод не применён", { description: message });
  }
};

const clearCoupon = async () => {
  if (!appliedCouponCode.value) return;
  const ok = await applyPatch({ promo_code: null }, isSavingCoupon);
  if (ok) {
    appliedCouponCode.value = "";
    couponSavings.value = 0;
    couponNotApplicableCount.value = 0;
    toast.success("Промокод снят с заказа");
  }
};

// === Скидки ===
// Описание типа скидки для подписи в списке: «−10%», «−500 ₽», «категория», ...
const formatDiscountTypeLabel = (discount) => {
  if (!discount) return "";
  if (discount.type === "percentage") {
    return `−${Number(discount.value || 0)}%`;
  }
  if (discount.type === "fixed") {
    return `−${formatPrice(discount.value || 0)}`;
  }
  return "";
};

const onDiscountSelected = async (discount) => {
  if (!discount?.id) return;
  if (!order.value?.id) return;

  isSavingDiscount.value = true;
  try {
    const { data } = await axios.post(`/orders/${order.value.id}/apply-discount`, {
      discount_id: discount.id,
    });
    if (data?.success) {
      toast.success("Скидка применена", {
        description: data.message || `Скидка «${discount.name}» применена к заказу.`,
      });
      await fetchOrder(order.value.id);
    } else {
      toast.error("Скидка не применена", { description: data?.message || "Ошибка" });
    }
  } catch (error) {
    const message = error?.response?.data?.message || "Ошибка при применении скидки";
    toast.error("Скидка не применена", { description: message });
  } finally {
    isSavingDiscount.value = false;
  }
};

// Разовая скидка: название, значение, % или ₽. Форма закрывается вместе с перечитыванием заказа.
const onManualDiscountAdd = async (discount) => {
  if (!order.value?.id || isSavingDiscount.value) return;
  isSavingDiscount.value = true;
  try {
    await axios.post(`/orders/${order.value.id}/manual-discounts`, discount);
    toast.success(`Скидка «${discount.name}» добавлена`);
    await fetchOrder(order.value.id);
  } catch (error) {
    toast.error("Скидка не добавлена", { description: error?.response?.data?.message || "Попробуйте ещё раз." });
  } finally {
    isSavingDiscount.value = false;
  }
};

const removeManualDiscount = async (discountId) => {
  if (!order.value?.id || isSavingDiscount.value) return;
  isSavingDiscount.value = true;
  try {
    await axios.delete(`/orders/${order.value.id}/manual-discounts/${discountId}`);
    toast.success("Скидка снята");
    await fetchOrder(order.value.id);
  } catch (error) {
    toast.error("Не удалось снять скидку", { description: error?.response?.data?.message || "Попробуйте ещё раз." });
  } finally {
    isSavingDiscount.value = false;
  }
};

// Снять одну скидку по id. Бэк понимает body { discount_id } и снимает её,
// затем пересчитывает auto + оставшиеся ручные + промокод.
const clearDiscount = async (discountId) => {
  if (!order.value?.id || !discountId) return;
  isSavingDiscount.value = true;
  try {
    const { data } = await axios.delete(`/orders/${order.value.id}/discount`, {
      data: { discount_id: discountId },
    });
    if (data?.success) {
      toast.success("Скидка снята");
      await fetchOrder(order.value.id);
    } else {
      toast.error("Не удалось снять скидку", { description: data?.message || "" });
    }
  } catch (error) {
    toast.error("Ошибка при снятии скидки");
  } finally {
    isSavingDiscount.value = false;
  }
};

// Снять все ручные скидки сразу (DELETE без discount_id).
const clearAllDiscounts = async () => {
  if (!order.value?.id) return;
  if (!appliedDiscounts.value.length && !oneOffDiscounts.value.length) return;
  isSavingDiscount.value = true;
  try {
    if (appliedDiscounts.value.length) {
      await axios.delete(`/orders/${order.value.id}/discount`);
    }
    for (const discount of oneOffDiscounts.value) {
      await axios.delete(`/orders/${order.value.id}/manual-discounts/${discount.id}`);
    }
    toast.success("Все скидки сняты");
    await fetchOrder(order.value.id);
  } catch (error) {
    toast.error("Ошибка при снятии скидок");
    await fetchOrder(order.value.id);
  } finally {
    isSavingDiscount.value = false;
  }
};

const isCopying = ref(false);

const onCopy = async () => {
  if (!confirm(`Скопировать заказ №${order.value?.order_number}? Будет создан новый заказ с теми же товарами и данными клиента.`)) {
    return;
  }

  isCopying.value = true;
  try {
    const { data } = await axios.post(`/orders/${order.value.id}/duplicate`);
    if (data?.success) {
      toast.success(`Заказ скопирован → №${data.order.order_number}`);
      // Копия без выбранного пункта выдачи: менеджер должен выбрать пункт, иначе заявку не создать.
      if (data.warning) {
        toast.warning(data.warning, { duration: 15000 });
      }
      router.push(`/order/${data.order.id}`);
    } else {
      toast.error("Ошибка при копировании заказа");
    }
  } catch (e) {
    console.error("duplicate error", e);
    toast.error("Ошибка при копировании заказа");
  } finally {
    isCopying.value = false;
  }
};

onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(sideCardStorageKey) || "[]");
    if (Array.isArray(saved) && saved.length === defaultSideCardOrder.length && saved.every((id) => defaultSideCardOrder.includes(id))) {
      sideCardOrder.value = saved;
    }
  } catch {
    // Некорректное старое значение хранилища заменяется порядком по умолчанию.
  }
  fetchOrder(route.params.id);
});

watch(
  () => route.params.id,
  (newId, oldId) => {
    if (newId && newId !== oldId) {
      fetchOrder(newId);
    }
  },
);
</script>
