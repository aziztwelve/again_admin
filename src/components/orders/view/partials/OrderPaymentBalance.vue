<template>
  <section
    v-if="visible"
    class="rounded-lg bg-white p-6 shadow-sm ring-1 ring-gray-900/5"
  >
    <h3 class="mb-4 text-sm font-semibold text-gray-900">Расчёты</h3>

    <div class="space-y-2 text-sm">
      <div class="flex items-center justify-between">
        <span class="text-gray-500">Итог заказа</span>
        <span class="text-gray-900">{{ formatPrice(balance.total) }}</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-gray-500">Оплачено</span>
        <span class="text-gray-900">{{ formatPrice(balance.paid) }}</span>
      </div>
      <div v-if="balance.refunded > 0" class="flex items-center justify-between">
        <span class="text-gray-500">Возвращено</span>
        <span class="text-gray-900">−{{ formatPrice(balance.refunded) }}</span>
      </div>
      <div v-if="balance.compensated > 0" class="flex items-center justify-between">
        <span class="text-gray-500">Компенсация клиенту</span>
        <span class="text-gray-900">−{{ formatPrice(balance.compensated) }}</span>
      </div>

      <div class="border-t border-gray-200 pt-2" />

      <div class="flex items-center justify-between">
        <span class="text-sm font-semibold" :class="resultClass">{{ resultLabel }}</span>
        <span v-if="balance.state === 'to_pay' || balance.state === 'to_refund'" class="text-lg font-semibold" :class="resultClass">
          {{ formatPrice(Math.abs(balance.balance)) }}
        </span>
      </div>

      <!-- Возврат: при «К возврату», а у отгруженного заказа (сумму уже не поменять) и как компенсация -->
      <div v-if="canRefund" class="pt-2">
        <Button
          v-if="!refundOpen"
          type="button"
          variant="outline"
          size="sm"
          @click="openRefund"
        >
          {{ isCompensation ? "Компенсация клиенту" : "Вернуть деньги клиенту" }}
        </Button>

        <div v-else class="space-y-3 rounded-md border border-gray-200 bg-gray-50 p-3">
          <div v-if="refundablePayments.length > 1" class="space-y-1">
            <label class="text-xs text-gray-500">Платёж</label>
            <select
              v-model.number="selectedPaymentId"
              class="h-8 w-full rounded-md border border-gray-300 bg-white px-2 text-sm"
              @change="resetAmount"
            >
              <option v-for="payment in refundablePayments" :key="payment.id" :value="payment.id">
                {{ payment.provider_label }} · оплачено {{ formatPrice(payment.amount) }} · можно вернуть {{ formatPrice(payment.refundable) }}
              </option>
            </select>
          </div>
          <p v-else-if="selectedPayment" class="text-xs text-gray-500">
            {{ selectedPayment.provider_label }} · оплачено {{ formatPrice(selectedPayment.amount) }} · можно вернуть {{ formatPrice(selectedPayment.refundable) }}
          </p>

          <div class="space-y-1">
            <label class="text-xs text-gray-500">Сумма возврата, ₽</label>
            <Input v-model.number="refundAmount" type="number" min="0.01" step="0.01" class="h-8 w-40" />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-gray-500">
              {{ isCompensation ? "Причина компенсации (обязательно, попадёт в историю заказа)" : "Причина (попадёт в историю заказа)" }}
            </label>
            <Input
              v-model="refundReason"
              type="text"
              maxlength="255"
              class="h-8"
              :placeholder="isCompensation ? 'Не применился промокод' : ''"
            />
          </div>

          <p v-if="isCompensation" class="text-xs text-gray-500">
            Сумма заказа после «Отгружен» не меняется: деньги вернутся клиенту как компенсация, долга по заказу не будет.
          </p>

          <p v-if="selectedPayment?.mode === 'manual'" class="text-xs text-amber-700">
            {{ selectedPayment.provider_label }} не возвращает часть суммы через админку. Сделайте возврат в кабинете
            {{ selectedPayment.provider_label }}, затем отметьте его здесь: сумма попадёт в расчёты и историю заказа.
          </p>
          <p v-else class="text-xs text-gray-500">
            Возврат уйдёт на карту клиента через {{ selectedPayment?.provider_label }}. Отменить его нельзя.
          </p>

          <div class="flex items-center gap-2">
            <Button type="button" size="sm" :disabled="refunding || !canSubmitRefund" @click="submitRefund">
              {{ refunding ? "Выполняю..." : selectedPayment?.mode === "manual" ? "Отметить возврат выполненным" : "Вернуть" }}
            </Button>
            <Button type="button" variant="ghost" size="sm" :disabled="refunding" @click="refundOpen = false">
              Отмена
            </Button>
          </div>
        </div>
      </div>

      <p v-if="balance.outside_system" class="pt-1 text-xs text-gray-400">
        Оплата принята вне платёжной системы (платежей в карточке нет): считаем, что оплачено полностью.
      </p>
      <p v-else-if="balance.state === 'to_pay'" class="pt-1 text-xs text-gray-400">
        Сумма заказа выросла после оплаты. Деньги сами не списываются: доплату нужно получить от клиента.
      </p>
      <p v-else-if="balance.state === 'to_refund'" class="pt-1 text-xs text-gray-400">
        Сумма заказа уменьшилась после оплаты. Деньги сами не возвращаются: возврат делает менеджер.
      </p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import axios from "axios";
import Button from "@/components/ui/button/Button.vue";
import { Input } from "@/components/ui/input";

const props = defineProps({
  balance: { type: Object, default: null },
  orderId: { type: [Number, String], default: null },
  // Платежи, по которым ещё можно вернуть деньги: { id, provider_label, amount, refundable, mode }
  refundablePayments: { type: Array, default: () => [] },
  // Состав и сумма закрыты («Отгружен» и дальше): возможна компенсация без изменения суммы.
  locked: { type: Boolean, default: false },
});

const canRefund = computed(
  () =>
    props.refundablePayments.length > 0 &&
    (props.balance?.state === "to_refund" || (props.locked && props.balance?.state === "settled")),
);

// Компенсация: у отгруженного заказа расчёты сошлись, а клиенту что-то возвращают (например, забытый промокод).
const isCompensation = computed(() => props.balance?.state !== "to_refund");

const emit = defineEmits(["refresh"]);

const refundOpen = ref(false);
const refunding = ref(false);
const selectedPaymentId = ref(null);
const refundAmount = ref(0);
const refundReason = ref("");

const selectedPayment = computed(
  () => props.refundablePayments.find((p) => p.id === selectedPaymentId.value) || null,
);

// Сумма по умолчанию: сколько клиенту вернуть по расчётам, но не больше, чем можно вернуть по платежу.
const resetAmount = () => {
  const limit = Number(selectedPayment.value?.refundable || 0);
  if (isCompensation.value) {
    // Сумму компенсации менеджер вводит сам.
    refundAmount.value = null;
    return;
  }
  const toRefund = Math.abs(Number(props.balance.balance));
  refundAmount.value = Math.round(Math.min(toRefund, limit) * 100) / 100;
};

const openRefund = () => {
  selectedPaymentId.value = props.refundablePayments[0]?.id ?? null;
  refundReason.value = "";
  resetAmount();
  refundOpen.value = true;
};

const canSubmitRefund = computed(() => {
  const amount = Number(refundAmount.value);
  return (
    selectedPayment.value &&
    Number.isFinite(amount) &&
    amount >= 0.01 &&
    amount <= Number(selectedPayment.value.refundable) + 0.001 &&
    (!isCompensation.value || refundReason.value.trim() !== "")
  );
});

const submitRefund = async () => {
  if (!canSubmitRefund.value || !props.orderId) return;
  const payment = selectedPayment.value;
  const manual = payment.mode === "manual";
  const amountText = formatPrice(refundAmount.value);
  const question = manual
    ? `Вы уже вернули ${amountText} клиенту в кабинете ${payment.provider_label}? Сумма будет записана в расчёты заказа.`
    : `Вернуть ${amountText} клиенту через ${payment.provider_label}? Отменить возврат нельзя.`;
  if (!window.confirm(question)) return;

  refunding.value = true;
  try {
    await axios.post(`/orders/${props.orderId}/refunds`, {
      payment_id: payment.id,
      amount: Number(refundAmount.value),
      reason: refundReason.value || null,
      manual,
    });
    refundOpen.value = false;
    emit("refresh");
  } catch (error) {
    window.alert(error?.response?.data?.message || "Не удалось выполнить возврат");
  } finally {
    refunding.value = false;
  }
};

// Пока оплаты не было, блок не нужен: у неоплаченного заказа и так видна сумма «Итого».
const visible = computed(
  () => props.balance && (props.balance.state !== "none" || Number(props.balance.paid) > 0),
);

const resultLabel = computed(() => {
  switch (props.balance?.state) {
    case "to_pay":
      return "К доплате";
    case "to_refund":
      return "К возврату клиенту";
    case "settled":
      return "Расчёты сошлись";
    default:
      return "Возврат оформлен";
  }
});

const resultClass = computed(() => {
  switch (props.balance?.state) {
    case "to_pay":
      return "text-amber-700";
    case "to_refund":
      return "text-blue-700";
    default:
      return "text-gray-900";
  }
});

const formatPrice = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 2,
  }).format(Number(value || 0));
</script>
