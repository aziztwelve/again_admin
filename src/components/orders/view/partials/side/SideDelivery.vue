<template>
  <section class="rounded-lg bg-white p-4 shadow-sm ring-1 ring-gray-900/5">
    <div class="flex items-center justify-between">
      <h3 class="text-sm font-semibold text-gray-900">Доставка</h3>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        :disabled="saving"
        @click="openEdit"
      >
        <Pencil class="mr-1 h-3.5 w-3.5" />
        Изменить
      </Button>
    </div>
    <dl class="mt-3 space-y-2 text-sm">
      <div>
        <dt class="text-xs uppercase text-gray-500">Получатель</dt>
        <dd class="text-gray-900">{{ recipientName || "—" }}</dd>
      </div>
      <div>
        <dt class="text-xs uppercase text-gray-500">Телефон</dt>
        <dd class="text-gray-900">{{ recipientPhone || "—" }}</dd>
      </div>
      <div>
        <dt class="text-xs uppercase text-gray-500">Адрес</dt>
        <dd class="text-gray-900">{{ address }}</dd>
      </div>
      <!-- У заказа с тарифом Почты индекс уже есть ниже, в её блоке -->
      <div v-if="showPostalIndex && !pochta">
        <dt class="text-xs uppercase text-gray-500">Индекс</dt>
        <dd class="text-gray-900">{{ postalIndex || "Не указан" }}</dd>
      </div>
      <div v-if="deliveryTerm?.days">
        <dt class="text-xs uppercase text-gray-500">Срок доставки</dt>
        <dd class="text-gray-900">{{ deliveryTerm.days }}</dd>
      </div>
      <div v-if="!deliveryTerm?.days || deliverySchedule">
        <dt class="text-xs uppercase text-gray-500">Дата и время доставки</dt>
        <dd class="text-gray-900">{{ deliverySchedule || "—" }}</dd>
      </div>
    </dl>

    <div v-if="pochta || pochtaShipment" class="mt-4 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
      <div class="font-medium text-blue-900">Почта России</div>
      <dl v-if="pochtaShipment" class="mt-2 space-y-2 text-blue-950">
        <div>
          <dt class="text-xs uppercase text-blue-700">Трек-номер</dt>
          <dd>
            <a v-if="pochtaShipment.barcode" :href="`https://www.pochta.ru/tracking#${encodeURIComponent(pochtaShipment.barcode)}`" target="_blank" rel="noopener noreferrer" class="underline">{{ pochtaShipment.barcode }}</a>
            <template v-else>ещё не присвоен</template>
          </dd>
        </div>
        <div>
          <dt class="text-xs uppercase text-blue-700">Статус в Почте</dt>
          <dd>{{ pochtaShipment.post_status_label }}<div v-if="pochtaShipment.post_operation" class="text-xs text-blue-800">{{ pochtaShipment.post_operation }}</div></dd>
        </div>
      </dl>
      <dl v-if="pochta" class="mt-2 space-y-2 text-blue-950">
        <div v-if="pochta.tariff_name">
          <dt class="text-xs uppercase text-blue-700">Вид отправления</dt>
          <dd>{{ pochta.tariff_name }}<span v-if="pochta.period?.max">, до {{ pochta.period.max }} дн.</span></dd>
        </div>
        <div v-if="pochta.pvz?.address">
          <dt class="text-xs uppercase text-blue-700">{{ pochta.delivery_type === 'postamat' ? 'Постамат' : 'Отделение' }}</dt>
          <dd>{{ pochta.pvz.address }}</dd>
        </div>
        <div>
          <dt class="text-xs uppercase text-blue-700">Индекс</dt>
          <dd v-if="postalIndex">{{ postalIndex }}</dd>
          <dd v-else-if="!isPochtaInternational" class="text-red-700">Не указан. Впишите его: «Изменить» → «Почтовый индекс».</dd>
          <dd v-else>—</dd>
        </div>
      </dl>
    </div>
    <div v-if="isYandexDelivery" class="mt-4 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm">
      <div class="font-medium text-yellow-900">Яндекс.Доставка</div>
      <div class="mt-1 text-yellow-800">
        {{ yandexOrder?.internal_status ? yandexStatusLabel(yandexOrder.internal_status) : 'Заявка ещё не создана' }}
      </div>
      <div v-if="yandexOrder?.claim_id" class="mt-3 rounded border border-yellow-200 bg-white/70 p-3">
        <dl class="space-y-2 text-xs">
          <div>
            <dt class="font-semibold uppercase tracking-wide text-yellow-900">Точный статус Яндекса</dt>
            <dd class="mt-0.5 text-yellow-950">
              {{ yandexProviderStatusLabel(yandexOrder.status) }}
              <code v-if="yandexOrder.status" class="ml-1 break-all text-[11px] text-yellow-700">{{ yandexOrder.status }}</code>
            </dd>
          </div>
          <div>
            <dt class="font-semibold uppercase tracking-wide text-yellow-900">Внутренний этап</dt>
            <dd class="mt-0.5 text-yellow-950">
              {{ yandexStatusLabel(yandexOrder.internal_status) }}
              <code v-if="yandexOrder.internal_status" class="ml-1 text-[11px] text-yellow-700">{{ yandexOrder.internal_status }}</code>
            </dd>
          </div>
        </dl>

        <div class="mt-4 text-xs font-semibold uppercase tracking-wide text-yellow-900">Внутренняя цепочка</div>
        <ol class="mt-3 space-y-3">
          <li v-for="(stage, index) in yandexDeliveryStages" :key="stage.code" class="relative flex gap-3">
            <span
              class="relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold"
              :class="yandexStageClass(stage.code, index)"
            >
              <span v-if="yandexStageState(stage.code, index) === 'done'">✓</span>
              <span v-else-if="yandexStageState(stage.code, index) === 'active'" class="h-1.5 w-1.5 rounded-full bg-current" />
            </span>
            <span v-if="index < yandexDeliveryStages.length - 1" class="absolute left-[9px] top-5 h-4 w-px bg-yellow-200" />
            <span class="leading-5" :class="yandexStageState(stage.code, index) === 'active' ? 'font-semibold text-yellow-950' : 'text-yellow-800'">
              {{ stage.label }}
            </span>
          </li>
        </ol>

        <div class="mt-3 border-t border-yellow-200 pt-3">
          <div class="text-xs text-yellow-800">Другие финальные статусы</div>
          <div class="mt-2 flex flex-wrap gap-2">
            <span
              v-for="stage in yandexTerminalStages"
              :key="stage.code"
              class="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs"
              :class="isCurrentYandexStatus(stage.code) ? 'border-yellow-500 bg-yellow-100 font-semibold text-yellow-950' : 'border-yellow-200 bg-white text-yellow-800'"
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="isCurrentYandexStatus(stage.code) ? 'bg-yellow-600' : 'bg-yellow-300'" />
              {{ stage.label }}
            </span>
          </div>
        </div>
      </div>
      <div v-if="yandexOrder?.claim_id" class="mt-1 break-all text-xs text-yellow-700">
        Номер заявки Яндекс.Доставки: {{ yandexOrder.claim_id }}
      </div>
      <div v-if="yandexOrder?.tracking_number" class="mt-1 break-all text-xs text-yellow-700">
        Трек-номер Яндекс.Доставки: {{ yandexOrder.tracking_number }}
      </div>
      <a v-if="yandexOrder?.tracking_url" :href="yandexOrder.tracking_url" target="_blank" rel="noopener noreferrer" class="mt-2 inline-block text-xs font-medium underline">
        Открыть отслеживание
      </a>
      <div class="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" :disabled="yandexLoading" @click="createOrSyncYandex">
          {{ yandexOrder?.claim_id ? 'Обновить статус' : 'Создать заявку' }}
        </Button>
        <Button v-if="canCancelYandex" variant="destructive" size="sm" :disabled="yandexLoading" @click="cancelYandex">
          Отменить доставку
        </Button>
        <span v-else-if="isYandexCancellationRequested" class="inline-flex items-center rounded-md border border-yellow-300 bg-yellow-100 px-3 py-2 text-xs font-medium text-yellow-900">
          Отмена запрошена в Яндексе
        </span>
        <span v-else-if="isYandexCancellationFinal" class="inline-flex items-center rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-xs font-medium text-gray-700">
          Доставка отменена
        </span>
      </div>
      <button type="button" class="mt-3 text-xs text-yellow-800 underline" @click="exportYandex">
        Скачать экспорт доставок CSV
      </button>
    </div>

    <Dialog v-model:open="dialogOpen">
      <DialogContent class="flex max-h-[95vh] w-full flex-col overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Редактирование доставки</DialogTitle>
          <DialogDescription>
            Заполните любые поля — необязательные оставьте пустыми. Сохранены будут
            переданные значения.
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-6">
          <div class="-mx-4 px-4 py-6 ring-1 ring-gray-900/5 sm:mx-0 sm:rounded-lg sm:px-6">
            <h3 class="text-sm/6 font-medium text-gray-900">Способ доставки</h3>
            <div class="mt-3">
              <Label for="side_delivery_method">Способ доставки</Label>
              <Select
                id="side_delivery_method"
                v-model="draftDeliveryMethodId"
                :options="deliveryMethodOptions"
                option-label="name"
                option-value="id"
                placeholder="Выберите способ доставки"
                searchable
                search-placeholder="Поиск по способам доставки..."
              />
            </div>
            <DeliveryCostField
              id="side_delivery_cost"
              :cost="draftDeliveryCost"
              @update:cost="setDeliveryCost"
              v-model:manual="draftDeliveryCostManual"
              class="mt-3"
            />

          </div>

          <OrderRecipientDetails v-model:recipient="draftRecipient" />

          <OrderDeliveryDetails v-model:delivery-address="draftAddress" />

          <div v-if="pvzProvider" class="-mx-4 px-4 py-6 ring-1 ring-gray-900/5 sm:mx-0 sm:rounded-lg sm:px-6">
            <h3 class="text-sm/6 font-medium text-gray-900">Пункт выдачи</h3>
            <div class="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="outline" type="button" @click="pvzModalOpen = true">
                <MapPin class="mr-2 h-4 w-4" />
                Выбрать на карте
              </Button>
              <span v-if="draftPvz" class="text-sm text-gray-700">
                <b>{{ draftPvz.name }}</b> — {{ draftPvz.address }}
              </span>
            </div>
            <PvzMapModal
              :open="pvzModalOpen"
              :provider="pvzProvider"
              :city-name="draftAddress.city || props.order?.delivery_address?.city || ''"
              :country-name="draftAddress.country || props.order?.delivery_address?.country || ''"
              cdek-point-type="PVZ"
              @close="pvzModalOpen = false"
              @select="onDraftPvzPicked"
            />
          </div>
        </div>

        <DialogFooter class="gap-2 sm:gap-2">
          <Button
            variant="outline"
            type="button"
            :disabled="saving"
            @click="dialogOpen = false"
          >
            Отмена
          </Button>
          <Button
            variant="default"
            type="button"
            :disabled="saving"
            @click="save"
          >
            {{ saving ? "Сохранение..." : "Сохранить" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>

<script setup>
import { recipientNames } from "@/composables/orders/recipientNames";
import { ref, computed, onMounted, watch } from "vue";
import axios from "axios";
import { MapPin, Pencil } from "lucide-vue-next";
import PvzMapModal from "@/components/orders/create/PvzMapModal.vue";

import Button from "@/components/ui/button/Button.vue";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Select from "@/components/dynamics/Dropdown/Select.vue";
import OrderRecipientDetails from "@/components/orders/create/OrderRecipientDetails.vue";
import OrderDeliveryDetails from "@/components/orders/create/OrderDeliveryDetails.vue";
import DeliveryCostField from "@/components/orders/view/partials/DeliveryCostField.vue";
import { useDeliveryCostDraft } from "@/composables/orders/useDeliveryCostDraft";
import { usePostalIndex } from "@/composables/orders/usePostalIndex";

const props = defineProps({
  order: { type: Object, required: true },
  saving: { type: Boolean, default: false },
  // Отправление в кабинете Почты: { barcode, post_status_label, post_operation }
  pochtaShipment: { type: Object, default: null },
  // Срок из чекаута: { days: «5–6 дней», interval: { from, to } }
  deliveryTerm: { type: Object, default: null },
});

const emit = defineEmits(["save", "refresh"]);

const dialogOpen = ref(false);
const deliveryMethodOptions = ref([]);

const addressObj = computed(() => props.order?.delivery_address || null);
const isYandexDelivery = computed(() => String(props.order?.delivery_method?.code || props.order?.deliveryMethod?.code || '').startsWith('yandex_'));
const yandexOrder = computed(() => props.order?.yandex_order || props.order?.yandexOrder || null);

// Данные доставки Почты России из заказа (тариф, отделение, индекс).
const pochta = computed(() => (props.order?.delivery_data?.provider === 'pochta' ? props.order.delivery_data : null));
const { postalIndex, showPostalIndex } = usePostalIndex(() => props.order);
const isPochtaInternational = computed(() => String(pochta.value?.delivery_type || '').startsWith('international'));
const yandexLoading = ref(false);

const yandexStatusLabel = (status) => ({
  created: 'Заявка создана', courier_assigned: 'Курьер назначен', picked_up: 'Заказ передан в доставку',
  delivered: 'Заказ доставлен', returning: 'Оформляется возврат', cancelled: 'Доставка отменена',
  cancelled_paid: 'Доставка отменена (платно)', failed: 'Ошибка доставки',
}[status] || status);

const yandexProviderStatusLabel = (status) => ({
  DRAFT: 'Заказ создан',
  VALIDATING: 'Заявка проверяется',
  VALIDATING_ERROR: 'Заявка не подтверждена сортировочным центром',
  CREATED: 'Заказ создан и подтверждён',
  DELIVERY_PROCESSING_STARTED: 'Заказ создаётся в сортировочном центре',
  DELIVERY_TRACK_RECIEVED: 'Заказ создан в системе службы доставки',
  SORTING_CENTER_PROCESSING_STARTED: 'Заказ начал обрабатываться в сортировочном центре',
  SORTING_CENTER_TRACK_RECEIVED: 'Заказ обработан в сортировочном центре',
  SORTING_CENTER_TRACK_LOADED: 'Заказ создан в сортировочном центре',
  DELIVERY_LOADED: 'Заказ добавлен в текущую отгрузку',
  SORTING_CENTER_LOADED: 'Заказ подтверждён сортировочным центром',
  SORTING_CENTER_AT_START: 'Заказ поступил в сортировочный центр',
  SORTING_CENTER_PREPARED: 'Заказ готов к отправке в службу доставки',
  SORTING_CENTER_TRANSMITTED: 'Заказ передан на последнюю милю',
  DELIVERY_AT_START: 'Заказ в городе получателя и готовится к отправке курьером',
  DELIVERY_AT_START_SORT: 'Заказ в городе получателя и готовится к отправке курьером',
  DELIVERY_TRANSPORTATION_RECIPIENT: 'Заказ едет к получателю',
  DELIVERY_DELIVERED: 'Заказ доставлен получателю',
  CANCELLED: 'Заказ отменён',
  SORTING_CENTER_RETURN_PREPARING: 'Заказ готовится к возврату',
  SORTING_CENTER_RETURN_PREPARING_SENDER: 'Заказ готов к отправке отправителю',
  SORTING_CENTER_RETURN_ARRIVED: 'Заказ доставлен в пункт отправителя',
  SORTING_CENTER_RETURN_RETURNED: 'Заказ возвращён отправителю',
  RETURN_PREPARING: 'Возврат обрабатывается на складе сортировочного центра',
  RETURN_TRANSPORTATION_STARTED: 'Возврат едет в точку выдачи',
  RETURN_ARRIVED_DELIVERY: 'Возврат доставлен на склад',
  RETURN_TRANSMITTED_FULFILMENT: 'Возврат передан на единый склад',
  RETURN_READY_FOR_PICKUP: 'Возврат готов для передачи магазину',
  RETURN_RETURNED: 'Возврат передан в магазин',
  DELIVERY_TIME_INTERVALS_UPDATED: 'Интервал доставки изменён',
}[String(status || '').toUpperCase()] || status || '—');

const yandexDeliveryStages = [
  { code: 'created', label: 'Заявка создана' },
  { code: 'courier_assigned', label: 'Курьер назначен' },
  { code: 'picked_up', label: 'Заказ забран у отправителя' },
  { code: 'delivered', label: 'Заказ доставлен' },
];

const yandexTerminalStages = [
  { code: 'returning', label: 'Возврат' },
  { code: 'cancelled', label: 'Отменена' },
  { code: 'cancelled_paid', label: 'Отменена платно' },
  { code: 'failed', label: 'Ошибка доставки' },
];

const currentYandexStatus = computed(() => yandexOrder.value?.internal_status || null);
const isYandexCancellationFinal = computed(() => ['cancelled', 'cancelled_paid'].includes(currentYandexStatus.value));
const isYandexCancellationRequested = computed(() => yandexOrder.value?.cancel_state === 'requested'
  && !isYandexCancellationFinal.value);
const canCancelYandex = computed(() => Boolean(yandexOrder.value?.claim_id)
  && !isYandexCancellationRequested.value
  && !isYandexCancellationFinal.value);
const currentYandexStageIndex = computed(() => yandexDeliveryStages.findIndex(
  (stage) => stage.code === currentYandexStatus.value,
));

const isCurrentYandexStatus = (status) => currentYandexStatus.value === status;

const yandexStageState = (status, index) => {
  if (isCurrentYandexStatus(status)) return 'active';
  if (currentYandexStageIndex.value > index) return 'done';
  return 'pending';
};

const yandexStageClass = (status, index) => ({
  done: 'border-yellow-600 bg-yellow-600 text-white',
  active: 'border-yellow-600 bg-yellow-100 text-yellow-700',
  pending: 'border-yellow-200 bg-white text-transparent',
}[yandexStageState(status, index)]);

const createOrSyncYandex = async () => {
  yandexLoading.value = true;
  try {
    await axios.post(`/orders/${props.order.id}/yandex-delivery/create`);
    emit('refresh');
  } finally {
    yandexLoading.value = false;
  }
};

const cancelYandex = async () => {
  if (!window.confirm('Отменить заявку в Яндекс.Доставке?')) return;
  yandexLoading.value = true;
  try {
    await axios.post(`/orders/${props.order.id}/yandex-delivery/cancel`);
    emit('refresh');
  } catch (error) {
    if (error?.response?.status === 409 && window.confirm('Курьер уже назначен. Подтверждаете возможную платную отмену?')) {
      await axios.post(`/orders/${props.order.id}/yandex-delivery/cancel`, { force: true });
      emit('refresh');
    } else {
      throw error;
    }
  } finally {
    yandexLoading.value = false;
  }
};

const exportYandex = async () => {
  const { data } = await axios.get('/orders/yandex-delivery/export', { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'yandex-delivery.csv';
  link.click();
  URL.revokeObjectURL(url);
};

const recipientName = computed(() => {
  const a = addressObj.value;
  if (!a) return null;
  return [a.recipient_last_name, a.recipient_first_name, a.recipient_middle_name]
    .filter(Boolean)
    .join(" ");
});

const recipientPhone = computed(() => addressObj.value?.recipient_phone || null);

const deliverySchedule = computed(() => {
  const interval = props.deliveryTerm?.interval;
  const intervalStart = interval?.from;
  const intervalEnd = interval?.to;
  if (intervalStart && intervalEnd) {
    const start = new Date(intervalStart);
    const end = new Date(intervalEnd);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const date = start.toLocaleDateString('ru-RU', {
        day: '2-digit', month: 'long', year: 'numeric',
      });
      const time = (value) => value.toLocaleTimeString('ru-RU', {
        hour: '2-digit', minute: '2-digit',
      });
      return `${date}, ${time(start)}–${time(end)}`;
    }
  }

  const date = props.order?.delivery_date
    || addressObj.value?.delivery_date
    || props.order?.delivery_data?.scheduled_time;
  if (!date) return null;

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return null;
  // Ровно 00:00 (сервер отдаёт московское время без пояса) — дата, которую сервер сам ставит заказу с сайта. Рядом со сроком она только путает;
  // дату, вписанную менеджером (со временем), показываем.
  if (props.deliveryTerm?.days && /[T ]00:00(:00(\.0+)?)?$/.test(String(date))) return null;

  return parsed.toLocaleString('ru-RU', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
});

const address = computed(() => {
  const a = addressObj.value;
  if (!a) return "—";
  return [a.country, a.region, a.city, a.address].filter(Boolean).join(", ") || "—";
});

const deliveryMethodId = computed(
  () =>
    props.order?.delivery_method?.id ||
    props.order?.deliveryMethod?.id ||
    props.order?.delivery_method_id ||
    null,
);

const createEmptyAddress = () => ({
  country: "",
  region: "",
  city: "",
  postal_code: "",
  address: "",
  entrance: "",
  floor: "",
  delivery_comment: "",
  delivery_date: "",
  buyer_comment: "",
});

const createEmptyRecipient = () => ({
  first_name: "",
  last_name: "",
  middle_name: "",
  phone: "",
});

const draftAddress = ref(createEmptyAddress());
const draftRecipient = ref(createEmptyRecipient());
const draftDeliveryMethodId = ref(null);
const {
  cost: draftDeliveryCost,
  manual: draftDeliveryCostManual,
  setCost: setDeliveryCost,
  reset: resetDeliveryCost,
  patch: deliveryCostPatch,
} = useDeliveryCostDraft();

// Пункт выдачи, выбранный на карте в этом диалоге (сохраняется вместе с заказом).
const pvzModalOpen = ref(false);
const draftPvz = ref(null);
// Карта пунктов доступна только для СДЭК-ПВЗ и Яндекс.Доставки (код способа из списка).
const pvzProvider = computed(() => {
  const code = deliveryMethodOptions.value.find((m) => m.id === draftDeliveryMethodId.value)?.code;
  if (code === "cdek_pickup") return "cdek";
  if (code === "yandex_pickup") return "yandex";
  return null;
});
const onDraftPvzPicked = (point) => {
  draftPvz.value = point;
  // Адрес пункта становится адресом доставки заказа.
  draftAddress.value.address = point.address;
};
watch(draftDeliveryMethodId, () => {
  draftPvz.value = null;
});

const formatDateTimeLocal = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fetchDeliveryMethods = async () => {
  try {
    const { data } = await axios.get("/delivery/methods/admin", {
      params: { active: 1 },
    });
    const items = Array.isArray(data?.data) ? data.data : [];
    deliveryMethodOptions.value = items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description ?? "",
      code: item.delivery_type_code ?? item.code ?? null,
    }));
  } catch {
    deliveryMethodOptions.value = [];
  }
};

const openEdit = () => {
  const a = props.order?.delivery_address || {};
  const empty = createEmptyAddress();
  draftAddress.value = {
    country: a.country || empty.country,
    region: a.region || empty.region,
    city: a.city || empty.city,
    postal_code: a.postal_code || empty.postal_code,
    address: a.address || props.order?.delivery_target?.name || empty.address,
    entrance: a.entrance || empty.entrance,
    floor: a.floor || empty.floor,
    delivery_comment: a.delivery_comment || empty.delivery_comment,
    buyer_comment: a.buyer_comment || empty.buyer_comment,
    delivery_date: formatDateTimeLocal(
      a.delivery_date || props.order?.delivery_date,
    ),
  };

  const client = props.order?.client || {};
  const profile = client?.profile || {};
  draftRecipient.value = {
    ...recipientNames(a, client),
    phone: a.recipient_phone || profile.phone || client.phone || "",
  };

  draftDeliveryMethodId.value = deliveryMethodId.value;
  resetDeliveryCost(props.order);
  dialogOpen.value = true;
};

const save = () => {
  emit("save", {
    recipient: { ...draftRecipient.value },
    delivery_address: { ...draftAddress.value },
    delivery_date: draftAddress.value.delivery_date || null,
    delivery_method_id: draftDeliveryMethodId.value || null,
    ...deliveryCostPatch(),
    ...(draftPvz.value
      ? {
          pvz_provider: draftPvz.value.provider,
          pvz_code: draftPvz.value.code,
          pvz_address: draftPvz.value.address,
          pvz_coordinates: draftPvz.value.coordinates,
          pvz_type: draftPvz.value.pointType,
        }
      : {}),
    onSuccess: () => {
      dialogOpen.value = false;
    },
  });
};

onMounted(() => {
  fetchDeliveryMethods();
});
</script>
