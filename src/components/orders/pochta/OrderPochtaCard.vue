<template>
  <div v-if="isLoading" class="flex justify-center py-20">
    <Loader />
  </div>

  <div v-else-if="!order" class="mx-auto max-w-3xl px-4 py-10 text-center text-sm text-gray-500">
    Заказ не найден.
  </div>

  <div v-else class="pochta-order">
    <div class="pochta-order__nav">
      <div class="pochta-order__brand">
        <span class="pochta-order__brand-mark"></span>
        ПОЧТА РОССИИ
      </div>
      <div class="pochta-order__nav-right">
        <router-link :to="`/order/${order.id}`" class="pochta-order__back">
          ← К заказу №{{ orderNumber }}
        </router-link>
        <a
          v-if="trackingUrl"
          :href="trackingUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="pochta-order__link"
        >Отследить на pochta.ru <ExternalLink :size="13" class="inline-block" /></a>
        <a
          href="https://otpravka.pochta.ru/"
          target="_blank"
          rel="noopener noreferrer"
          class="pochta-order__link"
        >Кабинет отправки <ExternalLink :size="13" class="inline-block" /></a>
      </div>
    </div>

    <div class="pochta-order__banner">
      <div>
        <h3>ВАШ ЗАКАЗ<br>№{{ orderNumber }}</h3>
        <p v-if="trackNumber" class="pochta-order__banner-sub">
          Трек-номер: {{ trackNumber }}
        </p>
      </div>
      <Package class="pochta-order__banner-ico" :size="130" :stroke-width="1.1" />
    </div>

    <div class="pochta-order__body">
      <template v-if="isPochta">
        <div class="pochta-order__statusbar">
          <div class="pochta-status">
            <span class="pochta-status__label">Способ доставки</span>
            <span class="pochta-status__value">{{ methodName || "—" }}</span>
          </div>
          <div class="pochta-status">
            <span class="pochta-status__label">Отправление</span>
            <span class="pochta-status__value">
              <span class="pochta-badge" :class="trackNumber ? 'pochta-badge--created' : ''">
                {{ trackNumber ? "Трек-номер указан" : "Трек-номер не указан" }}
              </span>
            </span>
          </div>
          <div class="pochta-status">
            <span class="pochta-status__label">Трек-номер</span>
            <span class="pochta-status__value pochta-order__mono">{{ trackNumber || "—" }}</span>
          </div>
        </div>

        <h4>Товары в заказе</h4>

        <div class="pochta-order__table-wrap">
          <table class="pochta-table">
            <thead>
              <tr>
                <th class="pochta-table__num">№</th>
                <th>Фото</th>
                <th>Артикул</th>
                <th>Наименование</th>
                <th class="pochta-table__right">Вес, г</th>
                <th class="pochta-table__right">Кол-во</th>
                <th class="pochta-table__right">Цена</th>
                <th class="pochta-table__right">Сумма</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, i) in orderItems" :key="item.id || i">
                <td class="pochta-table__num">{{ i + 1 }}</td>
                <td>
                  <img
                    v-if="itemImage(item)"
                    :src="itemImage(item)"
                    alt=""
                    class="pochta-table__thumb"
                  />
                  <div v-else class="pochta-table__thumb pochta-table__thumb--empty"></div>
                </td>
                <td>{{ itemSku(item) }}</td>
                <td>
                  <div class="pochta-table__name">
                    {{ itemName(item) }}
                    <span v-if="item.is_gift" class="pochta-table__gift">Подарок</span>
                  </div>
                  <div v-if="variantLabel(item)" class="pochta-table__variant">
                    <span
                      v-if="variantColor(item)"
                      class="pochta-table__dot"
                      :style="{ background: variantColor(item) }"
                    ></span>
                    {{ variantLabel(item) }}
                  </div>
                </td>
                <td class="pochta-table__right">{{ formatNumber(itemWeightValue(item)) }}</td>
                <td class="pochta-table__right">{{ itemQty(item) }}</td>
                <td class="pochta-table__right">
                  <span v-if="item.is_gift" class="pochta-table__free">Бесплатно</span>
                  <template v-else>{{ formatRub(itemUnitPrice(item)) }}</template>
                </td>
                <td class="pochta-table__right pochta-table__strong">
                  <span v-if="item.is_gift" class="pochta-table__free">Бесплатно</span>
                  <template v-else>{{ formatRub(itemUnitPrice(item) * itemQty(item)) }}</template>
                </td>
              </tr>
              <tr v-if="!orderItems.length">
                <td colspan="8" class="pochta-table__empty">Позиций нет.</td>
              </tr>
            </tbody>
            <tfoot v-if="orderItems.length">
              <tr>
                <td colspan="4" class="pochta-table__strong">Итого</td>
                <td class="pochta-table__right">{{ formatNumber(totalWeight) }}</td>
                <td class="pochta-table__right">{{ totalQty }}</td>
                <td></td>
                <td class="pochta-table__right pochta-table__strong">{{ formatRub(totalSum) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p class="pochta-table__note">
          Вес — по карточкам товаров, а где он не указан, 500 г на позицию. Объявленная ценность для отправления —
          сумма платных позиций.
        </p>

        <h4>Данные для отправления</h4>

        <div class="bot-flex">
          <div class="bot-flex__col">
            <p class="bot-flex__title">Получатель</p>
            <p class="info-line">
              <User class="info-line__ico" :size="18" />
              <span>
                {{ recipientName || "—" }}
                <button v-if="recipientName" type="button" class="pochta-copy" title="Копировать" @click="copy(recipientName)"><Copy :size="14" /></button>
              </span>
            </p>
            <p class="info-line">
              <Phone class="info-line__ico" :size="18" />
              <span>
                {{ recipientPhone || "—" }}
                <button v-if="recipientPhone" type="button" class="pochta-copy" title="Копировать" @click="copy(recipientPhone)"><Copy :size="14" /></button>
              </span>
            </p>
            <p v-if="order.email" class="info-line">
              <Mail class="info-line__ico" :size="18" />
              <span>{{ order.email }}</span>
            </p>
          </div>
          <div class="bot-flex__col">
            <p class="bot-flex__title">Оплата</p>
            <p class="info-line">
              <Banknote class="info-line__ico" :size="18" />
              <span>Стоимость доставки<br><span class="pochta-sum">{{ formatRub(deliveryPrice) }}</span></span>
            </p>
            <p class="info-line">
              <Wallet class="info-line__ico" :size="18" />
              <span>{{ paymentLabel || "—" }}</span>
            </p>
            <p class="info-line">
              <Scale class="info-line__ico" :size="18" />
              <span>Вес: {{ formatNumber(totalWeight) }} г<br>Объявленная ценность: {{ formatRub(totalSum) }}</span>
            </p>
          </div>
        </div>

        <div class="bot-flex">
          <div class="bot-flex__col">
            <p class="bot-flex__title">{{ isPostamat ? "Постамат Почты России" : isOfficeDelivery ? "Отделение Почты России" : "Адрес доставки" }}</p>
            <p v-if="postalIndex" class="info-line">
              <Hash class="info-line__ico" :size="18" />
              <span>
                Индекс: <b class="pochta-order__mono">{{ postalIndex }}</b>
                <button type="button" class="pochta-copy" title="Копировать" @click="copy(postalIndex)"><Copy :size="14" /></button>
              </span>
            </p>
            <p class="info-line">
              <MapPin class="info-line__ico" :size="18" />
              <span>
                {{ addressLine || "—" }}
                <button v-if="addressLine" type="button" class="pochta-copy" title="Копировать" @click="copy(addressLine)"><Copy :size="14" /></button>
                <template v-if="isOfficeDelivery && pvzLine"><br><b>{{ isPostamat ? "Постамат" : "Отделение" }}</b>: {{ pvzLine }}</template>
              </span>
            </p>
          </div>
          <div class="bot-flex__col">
            <p class="bot-flex__title">Тариф</p>
            <p class="info-line">
              <Route class="info-line__ico" :size="18" />
              <span>{{ tariffLine }}</span>
            </p>
            <p v-if="periodLine" class="info-line">
              <CalendarClock class="info-line__ico" :size="18" />
              <span>Срок: {{ periodLine }}</span>
            </p>
            <p v-if="deliveryTypeLabel" class="info-line">
              <Truck class="info-line__ico" :size="18" />
              <span>{{ deliveryTypeLabel }}</span>
            </p>
          </div>
        </div>

        <hr class="mid-line" />

        <PochtaShipmentPanel :order-id="order.id" @changed="fetchOrder(order.id, { silent: true })" />
      </template>

      <section v-else class="pochta-empty pochta-order__notpochta">
        Для этого заказа не выбрана доставка Почтой России
        <span v-if="methodName"> (текущий способ: {{ methodName }})</span>.
      </section>
    </div>

    <div class="pochta-order__footer">
      <div class="pochta-order__footer-logo"><span class="pochta-order__footer-mark"></span>ПОЧТА РОССИИ</div>
      <p class="pochta-order__footer-text">Доставка — Почта России</p>
    </div>
  </div>
</template>

<script setup>
import { firstPositive, toGrams } from "@/lib/weight";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import axios from "axios";
import Loader from "@/components/common/Loader.vue";
import { toast } from "vue-sonner";
import { useOrderPaymentMethods } from "@/composables/orders/useOrderPaymentMethods";
import PochtaShipmentPanel from "@/components/orders/pochta/PochtaShipmentPanel.vue";
import {
  Banknote,
  CalendarClock,
  Copy,
  ExternalLink,
  Hash,
  Mail,
  MapPin,
  Package,
  Phone,
  Route,
  Scale,
  Truck,
  User,
  Wallet,
} from "lucide-vue-next";

const route = useRoute();
const isLoading = ref(true);
const order = ref(null);
const paymentOptions = ref([]);

const { fetchPaymentMethods } = useOrderPaymentMethods();

const DEFAULT_ITEM_WEIGHT = 500;

const delivery = computed(() => order.value?.delivery_data || {});
const methodCode = computed(() => String(order.value?.delivery_method?.code || order.value?.deliveryMethod?.code || ""));
const methodName = computed(() => order.value?.delivery_method?.name || order.value?.deliveryMethod?.name || "");
const isPochta = computed(() =>
  delivery.value?.provider === "pochta"
  || methodCode.value.startsWith("russian_post")
  || methodCode.value.startsWith("international_"),
);
const orderNumber = computed(() => order.value?.order_number || order.value?.id);
const orderItems = computed(() => order.value?.items || []);

const MAIL_TYPES = {
  ONLINE_PARCEL: "Посылка онлайн",
  ONLINE_COURIER: "Курьер онлайн",
  SMALL_PACKET: "Мелкий пакет",
  POSTAL_PARCEL: "Посылка",
  EMS: "EMS",
};
const DELIVERY_TYPES = {
  office: "Доставка в отделение",
  postamat: "Доставка в постамат",
  courier: "Курьер до двери",
  international_pickup: "Международная, в пункт выдачи",
  international_courier: "Международная, курьер",
};

const isPostamat = computed(() => delivery.value?.delivery_type === "postamat");
const isOfficeDelivery = computed(() => ["office", "postamat", "international_pickup"].includes(delivery.value?.delivery_type));
const deliveryTypeLabel = computed(() => DELIVERY_TYPES[delivery.value?.delivery_type] || null);

const trackNumber = computed(() => {
  const legacy = order.value?.legacy_meta || {};
  const track = legacy.russian_post_tracking_number || legacy.russian_post_track || order.value?.tracking_number;
  return track ? String(track).trim() : "";
});
const trackingUrl = computed(() => (trackNumber.value ? `https://www.pochta.ru/tracking#${encodeURIComponent(trackNumber.value)}` : null));

const tariffLine = computed(() => {
  const d = delivery.value;
  const code = d.mail_type || d.tariff_code;
  return d.display_name || d.tariff_name || MAIL_TYPES[code] || (code ? `Код тарифа ${code}` : "—");
});
const periodLine = computed(() => {
  const period = delivery.value?.period;
  if (!period) return null;
  if (typeof period === "string") return period;
  const min = Number(period.min);
  const max = Number(period.max);
  if (min && max) return min === max ? `${min} дн.` : `${min}–${max} дн.`;
  return max ? `${max} дн.` : null;
});
const deliveryPrice = computed(() => delivery.value?.price ?? order.value?.delivery_cost ?? null);

const postalIndex = computed(() => delivery.value?.destination?.index || order.value?.address?.postal_code || "");
const pvzLine = computed(() => {
  const pvz = delivery.value?.pvz;
  return pvz ? [pvz.code, pvz.address].filter(Boolean).join(", ") : "";
});
const addressLine = computed(() => {
  const a = order.value?.address || {};
  const parts = [a.country, a.region, a.city || a.settlement, a.street || a.address, a.house, a.apartment ? `кв. ${a.apartment}` : null];
  return parts.filter(Boolean).join(", ") || delivery.value?.destination?.address || "";
});

const recipientName = computed(() => {
  const o = order.value || {};
  const addr = o.address || {};
  const c = o.client || {};
  return [addr.recipient_last_name, addr.recipient_first_name, addr.recipient_middle_name].filter(Boolean).join(" ")
    || [c.last_name, c.first_name, c.middle_name].filter(Boolean).join(" ")
    || c.name
    || [c.profile?.last_name, c.profile?.first_name, c.profile?.middle_name].filter(Boolean).join(" ")
    || [o.last_name, o.first_name].filter(Boolean).join(" ")
    || null;
});
const recipientPhone = computed(() => {
  const o = order.value || {};
  return o.address?.recipient_phone || o.client?.profile?.phone || o.client?.phone || o.phone || null;
});
const paymentLabel = computed(() => {
  const value = order.value?.payment_method;
  if (!value) return null;
  return paymentOptions.value.find((option) => option.value === value)?.label || value;
});

const itemSku = (item) =>
  item?.variant?.sku || item?.product?.code || item?.legacy_sku || item?.product?.sku || item?.id || "—";
const variantLabel = (item) => {
  const color = item?.color?.name || item?.variant?.table_color?.name || item?.variant?.color?.name;
  return [color, item?.variant?.name].filter(Boolean).join(" / ") || null;
};
const variantColor = (item) =>
  item?.color?.code || item?.variant?.table_color?.code || item?.variant?.color?.code || null;
const itemImage = (item) => {
  const image = item?.variant?.images?.[0] || item?.product?.images?.[0];
  if (!image) return null;
  if (image.path?.startsWith("image_")) return `/api/product/image/lg_${encodeURIComponent(image.path)}`;
  return image.url || (image.path ? `/storage/${encodeURIComponent(image.path)}` : null);
};
const itemName = (item) => item?.product?.name || item?.legacy_name || item?.name || "—";
const itemUnitPrice = (item) => {
  if (item?.is_gift) return 0;
  const n = Number(item?.price ?? item?.unit_price ?? item?.price_per_unit ?? 0);
  return Number.isNaN(n) ? 0 : n;
};
const itemQty = (item) => Number(item?.quantity || 0);
const itemWeightValue = (item) =>
  toGrams(firstPositive(item?.variant?.weight, item?.product?.weight)) ?? DEFAULT_ITEM_WEIGHT;

const totalQty = computed(() => orderItems.value.reduce((sum, item) => sum + itemQty(item), 0));
const totalSum = computed(() => orderItems.value.reduce((sum, item) => sum + itemUnitPrice(item) * itemQty(item), 0));
const totalWeight = computed(() => orderItems.value.reduce((sum, item) => sum + itemWeightValue(item) * itemQty(item), 0));

const formatNumber = (value) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(value || 0));
const formatRub = (value) => `${formatNumber(value)} РУБ.`;

const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(String(text));
    toast.success("Скопировано");
  } catch {
    toast.error("Не удалось скопировать");
  }
};

const fetchOrder = async (id, { silent = false } = {}) => {
  if (!silent) isLoading.value = true;
  try {
    const { data } = await axios.get(`/orders/${id}/view`);
    order.value = data?.order ?? null;
  } catch {
    order.value = null;
    toast.error("Не удалось загрузить данные заказа");
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  fetchOrder(route.params.id);
  fetchPaymentMethods().then((options) => {
    paymentOptions.value = options || [];
  });
});
watch(
  () => route.params.id,
  (id) => id && fetchOrder(id),
);
</script>

<style scoped>
.pochta-order {
  max-width: 1100px;
  margin: 0 auto 40px;
  font-family: Arial, Helvetica, sans-serif;
  color: #050505;
}

.pochta-order__nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #fff;
  border: 1px solid #e7e7e7;
  border-radius: 8px;
  padding: 12px 20px;
  margin-bottom: 12px;
}

.pochta-order__brand {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #0055a5;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.pochta-order__brand-mark {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: #0055a5;
}

.pochta-order__nav-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
}

.pochta-order__back {
  color: #5a6b7b;
  font-size: 14px;
  text-decoration: none;
}

.pochta-order__back:hover {
  color: #0c5ba0;
  text-decoration: underline;
}

.pochta-order__link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #0c5ba0;
  font-size: 14px;
  text-decoration: none;
}

.pochta-order__link:hover {
  text-decoration: underline;
}

.pochta-order__banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  border-radius: 8px;
  overflow: hidden;
  padding: 38px 40px;
  background: linear-gradient(115deg, #003f80 0%, #1f7ae0 100%);
}

.pochta-order__banner h3 {
  margin: 0;
  color: #fff;
  font-size: 38px;
  line-height: 1.25;
  font-weight: 700;
}

.pochta-order__banner-sub {
  margin: 12px 0 0;
  color: rgba(255, 255, 255, 0.85);
  font-size: 15px;
}

.pochta-order__banner-ico {
  color: rgba(255, 255, 255, 0.25);
  flex-shrink: 0;
}

.pochta-order__body {
  background: #fff;
  border: 1px solid #e7e7e7;
  border-radius: 8px;
  padding: 20px 28px 28px;
}

.pochta-order__body h4 {
  margin: 22px 0 14px;
  color: #0055a5;
  font-size: 21px;
  font-weight: 700;
}

.pochta-order__statusbar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 40px;
  padding: 4px 0 16px;
  border-bottom: 1px solid #ebebeb;
}

.pochta-status__label {
  display: block;
  color: #8a8a8a;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.pochta-status__value {
  display: block;
  margin-top: 3px;
  font-size: 14px;
  color: #333;
}

.pochta-badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: #f0f0f0;
  color: #555;
}

.pochta-badge--invalid {
  background: #fde8e8;
  color: #b42318;
}

.pochta-badge--created,
.pochta-badge--successful,
.pochta-badge--valid {
  background: #e6f6ea;
  color: #0b6b25;
}

.pochta-order__table-wrap {
  overflow-x: auto;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.pochta-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  color: #374151;
  min-width: 980px;
}

.pochta-table th {
  padding: 9px 12px;
  background: #f9fafb;
  color: #6b7280;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  text-align: left;
  white-space: nowrap;
}

.pochta-table td {
  padding: 10px 12px;
  border-top: 1px solid #f3f4f6;
  vertical-align: middle;
}

.pochta-table tfoot td {
  border-top: 1px solid #e5e7eb;
  background: #f9fafb;
  padding: 10px 12px;
}

.pochta-table__right {
  text-align: right;
  white-space: nowrap;
}

.pochta-table__num {
  width: 34px;
  color: #9ca3af;
}

.pochta-table__strong {
  font-weight: 600;
  color: #111827;
}

.pochta-table__thumb {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  object-fit: cover;
  display: block;
}

.pochta-table__thumb--empty {
  background: #f3f4f6;
}

.pochta-table__name {
  color: #111827;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pochta-table__variant {
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6b7280;
}

.pochta-table__dot {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  border: 1px solid #d1d5db;
  flex-shrink: 0;
}

.pochta-table__gift {
  padding: 1px 8px;
  border-radius: 999px;
  background: #d1fae5;
  color: #047857;
  font-size: 11px;
  font-weight: 600;
}

.pochta-table__free {
  color: #059669;
  font-weight: 600;
}

.pochta-table__empty {
  padding: 22px 12px;
  text-align: center;
  color: #9ca3af;
}

.pochta-table__muted {
  color: #9ca3af;
}

.pochta-table__note {
  margin: 8px 0 0;
  color: #9ca3af;
  font-size: 12px;
}

.mid-line {
  border: 0;
  border-top: 1px solid #e0e0e0;
  margin: 14px 0;
}

.bot-flex {
  display: flex;
  flex-wrap: wrap;
  gap: 24px 48px;
  margin-bottom: 22px;
}

.bot-flex__col {
  flex: 1 1 320px;
}

.bot-flex__title {
  margin: 0 0 10px;
  font-size: 15px;
  font-weight: 700;
}

.info-line {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 7px 0;
  font-size: 14px;
  line-height: 1.5;
  color: #333;
}

.info-line__ico {
  color: #0c5ba0;
  flex-shrink: 0;
  margin-top: 2px;
}

.pochta-sum {
  color: #0055a5;
  font-weight: 700;
}

.pochta-order__error {
  margin: 0 0 16px;
  padding: 12px 14px;
  border-radius: 6px;
  background: #fdecea;
  color: #b42318;
  font-size: 14px;
}

.pochta-order__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 22px 0 10px;
}

.pochta-btn-main {
  background: #0b6bd0;
  color: #fff;
  border: 0;
  border-radius: 5px;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.38);
  padding: 12px 32px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

.pochta-btn-main:hover:not(:disabled) {
  background: #179431;
}

.pochta-btn-main:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.pochta-order__history h4 {
  margin-top: 26px;
}

.pochta-table--history {
  min-width: 0;
}

.pochta-history__date {
  width: 170px;
  white-space: nowrap;
}

.pochta-empty {
  color: #8a8a8a;
  font-size: 14px;
}

.pochta-order__notcdek {
  padding: 10px 0;
}

.pochta-order__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 24px;
  margin-top: 12px;
  padding: 16px;
  border-radius: 8px;
  background: #0055a5;
}

.pochta-order__footer-logo {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #fff;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.pochta-order__footer-mark {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  background: #fff;
}

.pochta-order__footer-text {
  margin: 0;
  color: rgba(255, 255, 255, 0.85);
  font-size: 13px;
}

@media (max-width: 720px) {
  .pochta-order__banner {
    padding: 26px 22px;
  }

  .pochta-order__banner h3 {
    font-size: 27px;
  }

  .pochta-order__banner-ico {
    display: none;
  }

  .pochta-order__body {
    padding: 16px 16px 20px;
  }
}

.pochta-copy {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  padding: 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #8a97a5;
  cursor: pointer;
  vertical-align: middle;
}

.pochta-copy:hover {
  color: #0055a5;
  background: #eef4fb;
}

.pochta-notice {
  margin: 4px 0 0;
  padding: 14px 16px;
  border-radius: 6px;
  background: #eef4fb;
  color: #17375e;
  font-size: 14px;
  line-height: 1.5;
}

.pochta-order__mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.3px;
}
</style>
