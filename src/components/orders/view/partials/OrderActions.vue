<template>
  <section class="flex flex-wrap items-center gap-2 rounded-lg bg-white p-4 shadow-sm ring-1 ring-gray-900/5">
    <template v-if="!locked">
      <OrderProductPickerModal @select="onAddPosition" />
      <OrderProductPickerModal
        gift
        trigger-label="Подарок"
        title="Добавить подарок от магазина"
        description="Выберите товар: он будет в заказе за 0 ₽ и спишется со склада. Причину подарка нужно указать."
        @select="onGiftSelect"
      />
      <PromoCodeListModal
        trigger-label="Промокод"
        :client-id="order.client?.id ?? order.client_id ?? null"
        @select="onCouponSelect"
      />
      <DiscountListModal
        trigger-label="Скидка"
        :client-id="order.client?.id ?? order.client_id ?? null"
        @select="onDiscountSelect"
      />
      <Button type="button" variant="outline" class="gap-2" @click="showManualDiscountForm = true">
        <BadgePercent class="h-4 w-4" />
        Ручная скидка
      </Button>
    </template>
    <span v-else class="text-xs text-amber-700">
      Товары, промокод и скидки не меняются со статуса «Отгружен»
    </span>

    <ManualDiscountForm
      v-if="showManualDiscountForm && !locked"
      class="basis-full"
      :saving="savingDiscount"
      @add="emit('manual-discount-add', $event)"
      @cancel="showManualDiscountForm = false"
    />

    <!-- Подарок от магазина: сначала причина (она попадёт в историю заказа), потом добавление -->
    <div
      v-if="pendingGifts.length"
      class="basis-full space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3"
    >
      <p class="text-sm font-medium text-emerald-900">
        Подарок от магазина (0 ₽): {{ pendingGiftNames }}
      </p>
      <p v-if="duplicateGiftNames" class="text-xs text-red-700">
        {{ duplicateGiftNames }}: этот товар уже лежит в заказе платной позицией. МойСклад склеит строки, и в чеке
        не будет 0 ₽. Выберите для подарка другой товар, размер или цвет.
      </p>
      <Input
        v-model="giftReason"
        type="text"
        maxlength="255"
        placeholder="Причина подарка (обязательно): компенсация, акция магазина..."
        class="h-8 bg-white"
      />
      <div class="flex items-center gap-2">
        <Button type="button" size="sm" :disabled="!giftReason.trim() || !!duplicateGiftNames" @click="confirmGift">
          Добавить подарок
        </Button>
        <Button type="button" variant="ghost" size="sm" @click="cancelGift">Отмена</Button>
      </div>
    </div>
    <span class="ml-auto flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        type="button"
        :disabled="!order?.id"
        @click="onPrint"
      >
        <Printer class="mr-2 h-4 w-4" /> Печать
      </Button>
      <Button
        variant="outline"
        size="sm"
        type="button"
        :disabled="!clientEmail || isSendingEmail"
        :title="clientEmail ? `Отправить письмо на ${clientEmail}` : 'У клиента не указан email'"
        @click="onSendEmail"
      >
        <Mail class="mr-2 h-4 w-4" />
        {{ isSendingEmail ? "Отправка..." : "Письмо" }}
      </Button>
      <OrderChat
        :client-id="order.client?.id ?? order.client_id ?? null"
        :order-id="order?.id ?? null"
      />
    </span>
  </section>
</template>

<script setup>
import { ref, computed } from "vue";
import { useRouter } from "vue-router";
import axios from "axios";
import { BadgePercent, Printer, Mail } from "lucide-vue-next";
import Button from "@/components/ui/button/Button.vue";
import { Input } from "@/components/ui/input";
import OrderProductPickerModal from "@/components/orders/modals/OrderProductPickerModal.vue";
import PromoCodeListModal from "@/components/orders/modals/PromoCodeListModal.vue";
import DiscountListModal from "@/components/orders/modals/DiscountListModal.vue";
import ManualDiscountForm from "@/components/orders/modals/ManualDiscountForm.vue";
import OrderChat from "@/components/orders/view/partials/OrderChat.vue";
import { useToast } from "@/components/ui/toast/use-toast";

const props = defineProps({
  order: { type: Object, required: true },
  locked: { type: Boolean, default: false },
  savingDiscount: { type: Boolean, default: false },
});

const emit = defineEmits(["add-position", "add-gift", "coupon-select", "discount-select", "manual-discount-add"]);

// Форма разовой скидки. После успешного добавления карточка перечитывается и форма закрывается сама.
const showManualDiscountForm = ref(false);

// === Подарок от магазина ===
// Модалка выбора товара эмитит каждый выбранный товар отдельным событием: копим их до подтверждения причины.
const pendingGifts = ref([]);
const giftReason = ref("");

const entryProduct = (entry) => entry?.product ?? entry;
const pendingGiftNames = computed(() =>
  pendingGifts.value.map((entry) => entryProduct(entry)?.name || "товар").join(", "),
);

// Товар и размер/цвет, которые уже лежат в заказе платной позицией: МойСклад склеит такие строки в одну
// со средней ценой, и в чеке не будет 0 ₽. Другой вариант того же товара можно.
const pairKey = (productId, variantId) => `${productId ?? ""}|${variantId ?? ""}`;

const duplicateGiftNames = computed(() => {
  const inOrder = new Set(
    (props.order?.items || [])
      .filter((item) => !item.is_gift)
      .map((item) =>
        pairKey(
          item.product_id ?? item.product?.id,
          item.product_variant_id ?? item.variant_id ?? item.variant?.id,
        ),
      ),
  );

  return pendingGifts.value
    .filter((entry) => {
      const product = entryProduct(entry);
      return product?.id && inOrder.has(pairKey(product.id, entry?.variant?.id));
    })
    .map((entry) => entryProduct(entry)?.name || "товар")
    .join(", ");
});

const onGiftSelect = (entry) => {
  if (entryProduct(entry)?.id) pendingGifts.value.push(entry);
};

const cancelGift = () => {
  pendingGifts.value = [];
  giftReason.value = "";
};

const confirmGift = () => {
  const reason = giftReason.value.trim();
  if (!reason || !pendingGifts.value.length || duplicateGiftNames.value) return;
  emit("add-gift", { entries: pendingGifts.value, reason });
  cancelGift();
};

const router = useRouter();
const { toast } = useToast();

const clientEmail = computed(() => props.order?.client?.email || "");

const onPrint = () => {
  const id = props.order?.id;
  if (!id) return;
  // router.resolve учитывает base ('/admin/'), поэтому открываем
  // с правильным префиксом — иначе nginx отдаёт 404 для /order/...
  const href = router.resolve({ name: "orders-print", params: { id } }).href;
  window.open(href, "_blank", "noopener");
};

const isSendingEmail = ref(false);

const onSendEmail = async () => {
  const id = props.order?.id;
  if (!id || !clientEmail.value || isSendingEmail.value) return;

  isSendingEmail.value = true;
  try {
    const { data } = await axios.post(`/orders/${id}/send-email`);
    toast({
      title: "Письмо отправлено",
      description: data?.message || `Письмо отправлено на ${clientEmail.value}`,
    });
  } catch (e) {
    const message =
      e?.response?.data?.message || "Не удалось отправить письмо";
    toast({
      title: "Ошибка отправки",
      description: message,
      variant: "destructive",
    });
  } finally {
    isSendingEmail.value = false;
  }
};

const onAddPosition = (payload) => {
  // Модалка отдаёт {product, variant} (вариант может быть null, если выбран
  // товар целиком). Пробрасываем дальше как есть — обработчики в OrderView
  // ожидают именно такой формат и сами решают, как добавлять позицию.
  const product = payload?.product ?? payload;
  if (!product?.id) return;
  emit("add-position", payload);
};

const onCouponSelect = (promoCode) => {
  if (!promoCode?.code) return;
  emit("coupon-select", promoCode);
};

const onDiscountSelect = (discount) => {
  if (!discount?.id) return;
  emit("discount-select", discount);
};
</script>
