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

      <!-- Возврат отправлен в банк: деньги клиенту ещё не вернулись -->
      <p v-if="Number(balance.refund_pending) > 0" class="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
        Возврат {{ formatPrice(balance.refund_pending) }} отправлен в банк и ещё не подтверждён. Статус обновится сам
        (по СБП это может занять несколько часов). Клиенту сообщение уйдёт, когда деньги вернутся.
      </p>

      <!-- Банк отказал: деньги клиенту не вернулись, возврат нужно повторить -->
      <div v-if="declined" class="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
        <p>
          <strong>Банк отклонил возврат {{ formatPrice(declined.amount) }}</strong><template v-if="declined.reason"> — {{ declined.reason }}</template>.
          Деньги клиенту не вернулись.
        </p>
        <p v-if="declined.retry_available">
          Повторите возврат{{ canRetryDeclined ? " кнопкой ниже" : " (кнопка «Вернуть деньги клиенту»)" }} или сделайте его в кабинете CloudPayments:
          он появится здесь сам по уведомлению.
        </p>
        <Button v-if="canRetryDeclined" type="button" variant="outline" size="sm" :disabled="retrying" @click="retryDeclined">
          {{ retrying ? "Отправляю..." : "Повторить возврат" }}
        </Button>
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

      <!-- Доплата: клиенту уходит ссылка на оплату остатка (то же письмо/мессенджер, что и «Оплата получена») -->
      <div v-if="balance.state === 'to_pay'" class="pt-2">
        <div v-if="topup?.open" class="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
          <p class="text-xs text-amber-800">
            Ссылка на доплату отправлена{{ topupSentAt ? " " + topupSentAt : "" }}. Клиент платит {{ formatPrice(balance.balance) }}
            на странице заказа тем же способом оплаты.
            <span v-if="topup.pending_payment">Платёж начат, ждём оплату.</span>
          </p>
          <div class="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" :disabled="topupBusy" @click="sendTopup">Отправить ещё раз</Button>
            <Button type="button" variant="ghost" size="sm" :disabled="topupBusy" @click="cancelTopup">Отозвать ссылку</Button>
          </div>
        </div>

        <div v-else-if="topup?.can_request">
          <Button v-if="!topupOpenForm" type="button" size="sm" @click="topupOpenForm = true">
            Отправить ссылку на доплату {{ formatPrice(balance.balance) }}
          </Button>
          <div v-else class="space-y-3 rounded-md border border-gray-200 bg-gray-50 p-3">
            <div class="space-y-1">
              <label class="text-xs text-gray-500">Что изменилось (клиент увидит в сообщении, необязательно)</label>
              <Input v-model="topupReason" type="text" maxlength="255" class="h-8" placeholder="Добавили товар по вашей просьбе" />
            </div>
            <p class="text-xs text-gray-500">
              Клиент получит сообщение со ссылкой на заказ и оплатит остаток {{ formatPrice(balance.balance) }}. Деньги сами не списываются.
            </p>
            <div class="flex items-center gap-2">
              <Button type="button" size="sm" :disabled="topupBusy" @click="sendTopup">
                {{ topupBusy ? "Отправляю..." : "Отправить клиенту" }}
              </Button>
              <Button type="button" variant="ghost" size="sm" :disabled="topupBusy" @click="topupOpenForm = false">Отмена</Button>
            </div>
          </div>
        </div>

        <p v-else-if="topup?.blocked_reason" class="text-xs text-amber-700">{{ topup.blocked_reason }}</p>
      </div>

      <p v-if="balance.outside_system" class="pt-1 text-xs text-gray-400">
        Оплата принята вне платёжной системы (платежей в карточке нет): считаем, что оплачено полностью.
      </p>
      <p v-else-if="balance.state === 'to_pay'" class="pt-1 text-xs text-gray-400">
        Сумма заказа выросла после оплаты. Деньги сами не списываются: клиент доплачивает по ссылке.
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
  // Состояние доплаты: { requested, requested_at, open, amount_due, can_request, blocked_reason, pending_payment }
  topup: { type: Object, default: null },
});

// Последний отказ банка по возврату, после которого новой попытки не было.
const declined = computed(() => props.balance?.refund_declined || null);

// У закрытого заказа («Возврат оплаты») обычной кнопки возврата нет: повторяем тем же запросом, что и «Отменить оплату».
const canRetryDeclined = computed(() => Boolean(declined.value?.retry_available) && props.balance?.state === "none");

const retrying = ref(false);

const canRefund = computed(
  () =>
    props.refundablePayments.length > 0 &&
    (props.balance?.state === "to_refund" || (props.locked && props.balance?.state === "settled")),
);

// Компенсация: у отгруженного заказа расчёты сошлись, а клиенту что-то возвращают (например, забытый промокод).
const isCompensation = computed(() => props.balance?.state !== "to_refund");

const emit = defineEmits(["refresh"]);

// === Доплата ===
const topupOpenForm = ref(false);
const topupBusy = ref(false);
const topupReason = ref("");

const topupSentAt = computed(() => {
  const value = props.topup?.requested_at;
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
});

const sendTopup = async () => {
  if (!props.orderId || topupBusy.value) return;
  topupBusy.value = true;
  try {
    await axios.post(`/orders/${props.orderId}/topup`, { reason: topupReason.value.trim() || null });
    topupOpenForm.value = false;
    topupReason.value = "";
    emit("refresh");
  } catch (error) {
    window.alert(error?.response?.data?.message || "Не удалось отправить ссылку на доплату");
  } finally {
    topupBusy.value = false;
  }
};

const cancelTopup = async () => {
  if (!props.orderId || topupBusy.value) return;
  if (!window.confirm("Отозвать ссылку на доплату? Страница заказа перестанет предлагать оплату остатка.")) return;
  topupBusy.value = true;
  try {
    await axios.delete(`/orders/${props.orderId}/topup`);
    emit("refresh");
  } catch (error) {
    window.alert(error?.response?.data?.message || "Не удалось отозвать ссылку");
  } finally {
    topupBusy.value = false;
  }
};

const retryDeclined = async () => {
  if (!props.orderId || retrying.value) return;
  const amount = formatPrice(declined.value.amount);
  if (!window.confirm(`Повторить возврат ${amount} клиенту через платёжную систему? Деньги уйдут клиенту, отменить это нельзя.`)) return;

  retrying.value = true;
  try {
    const { data } = await axios.post(`/orders/${props.orderId}/refund-payment`);
    if (data?.refund_status === "pending") window.alert(data.message);
    emit("refresh");
  } catch (error) {
    window.alert(error?.response?.data?.message || "Не удалось повторить возврат");
  } finally {
    retrying.value = false;
  }
};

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
    const { data } = await axios.post(`/orders/${props.orderId}/refunds`, {
      payment_id: payment.id,
      amount: Number(refundAmount.value),
      reason: refundReason.value || null,
      manual,
    });
    refundOpen.value = false;
    // Банк мог принять возврат, но ещё не подтвердить его (СБП): менеджер должен знать, что деньги пока не у клиента.
    if (data?.refund_status === "pending") window.alert(data.message);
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
      if (props.balance?.refund_declined) return "Возврат отклонён банком";
      if (Number(props.balance?.refund_pending) > 0) return "Возврат в обработке банком";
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
      if (props.balance?.refund_declined) return "text-red-700";
      if (Number(props.balance?.refund_pending) > 0) return "text-amber-700";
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
