<template>
  <div class="pochta-page">
    <div class="pochta-page__top">
      <DynamicTitle title="Почта России" variant="primary" />
      <a href="https://otpravka.pochta.ru/" target="_blank" rel="noopener noreferrer" class="pochta-page__link">Кабинет отправки ↗</a>
    </div>

    <div class="pochta-page__tabs" role="tablist">
      <button v-for="item in TABS" :key="item.id" type="button" role="tab" :aria-selected="tab === item.id" :class="{ 'is-active': tab === item.id }" @click="setTab(item.id)">
        {{ item.label }}<span v-if="counts[item.id] != null" class="pochta-page__count">{{ counts[item.id] }}</span>
      </button>
    </div>

    <div v-if="loading" class="pochta-page__empty">Загружаю…</div>

    <!-- К отправке -->
    <template v-else-if="tab === 'pending'">
      <div class="pochta-page__bar">
        <span class="pochta-page__muted">
          Оплаченные заказы с доставкой Почтой России. Отправление создаётся в карточке заказа, партия собирается здесь из тех, что уже в «Новых».
        </span>
        <span class="pochta-page__bar-actions">
          <label class="pochta-page__date">
            Сдача в отделение
            <input v-model="sendingDate" type="date" :min="today" />
          </label>
          <button type="button" class="pochta-page__btn pochta-page__btn--primary" :disabled="!selectedShipmentIds.length || busy" @click="createBatch">
            Собрать партию ({{ selectedShipmentIds.length }})
          </button>
        </span>
      </div>

      <div v-if="!rows.length" class="pochta-page__empty">Нет заказов к отправке.</div>
      <table v-else class="pochta-page__table">
        <thead>
          <tr><th></th><th>Заказ</th><th>Получатель и адрес</th><th>Способ</th><th>Вес / ценность</th><th>Состояние</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.order_id">
            <td>
              <input v-model="selected" type="checkbox" :value="row.order_id" :disabled="!row.shipment || row.shipment.state !== 'created'" :title="row.shipment ? '' : 'Сначала создайте отправление в карточке заказа'" />
            </td>
            <td>
              <router-link :to="`/order/${row.order_id}/pochta`" class="pochta-page__link">№{{ row.order_number }}</router-link>
              <div class="pochta-page__muted">{{ row.status_label }}</div>
            </td>
            <td>
              {{ row.recipient || '—' }}
              <div class="pochta-page__muted">{{ [row.country, row.city, row.address].filter(Boolean).join(', ') }}</div>
            </td>
            <td>{{ row.method_name }}<span v-if="row.international" class="pochta-page__chip pochta-page__chip--info">международная</span></td>
            <td>{{ row.mass }} г<div class="pochta-page__muted">{{ money(row.declared_value) }}</div></td>
            <td>
              <span v-if="row.shipment" class="pochta-page__chip pochta-page__chip--warn">Создано в Почте</span>
              <span v-else class="pochta-page__chip">Не создано</span>
              <div v-if="row.shipment?.last_error" class="pochta-page__warn">{{ row.shipment.last_error }}</div>
            </td>
            <td class="pochta-page__right">
              <router-link :to="`/order/${row.order_id}/pochta`" class="pochta-page__btn">{{ row.shipment ? 'Открыть' : 'Создать отправление' }}</router-link>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <!-- Партии -->
    <template v-else-if="tab === 'batches'">
      <div v-if="!rows.length" class="pochta-page__empty">Партий пока нет.</div>
      <div v-for="batch in rows" :key="batch.id" class="pochta-page__batch">
        <div class="pochta-page__batch-head">
          <strong>Партия № {{ batch.name }}</strong>
          <span class="pochta-page__chip" :class="batchChip(batch.status)">{{ batchStatus(batch.status) }}</span>
          <span class="pochta-page__muted">{{ mailType(batch.mail_type) }}, заказов: {{ batch.shipments_count || batch.shipments.length }}</span>
          <span v-if="batch.f103_sent_at" class="pochta-page__chip pochta-page__chip--ok">Электронная Ф103 отправлена</span>
        </div>

        <div class="pochta-page__batch-row">
          <span v-if="batch.sending_date">Сдача в отделение: {{ formatDate(batch.sending_date) }}</span>
          <template v-if="!batch.handed_over">
            <input v-model="dates[batch.name]" type="date" :min="today" />
            <button type="button" class="pochta-page__btn" :disabled="busy || !dates[batch.name]" @click="changeDate(batch)">Изменить дату</button>
          </template>
        </div>

        <ul class="pochta-page__orders">
          <li v-for="item in batch.shipments" :key="item.order_id">
            <router-link :to="`/order/${item.order_id}/pochta`" class="pochta-page__link">№{{ item.order_number }}</router-link>
            <span v-if="item.barcode"> · {{ item.barcode }}</span>
            <span class="pochta-page__chip">{{ item.state === 'shipped' ? 'принято' : 'в партии' }}</span>
            <span v-if="item.last_error" class="pochta-page__warn">{{ item.last_error }}</span>
          </li>
        </ul>
        <p v-if="batch.last_error" class="pochta-page__warn">{{ batch.last_error }}</p>

        <div class="pochta-page__batch-actions">
          <button type="button" class="pochta-page__btn" :disabled="busy" @click="refresh(batch)">Обновить</button>
          <button type="button" class="pochta-page__btn" :disabled="busy" @click="openFile(`/pochta/batches/${batch.name}/f103`)">Ф103 (PDF)</button>
          <button type="button" class="pochta-page__btn" :disabled="busy" @click="openFile(`/pochta/batches/${batch.name}/package`, { download: true, filename: `pochta-${batch.name}.zip` })">Документы (ZIP)</button>
          <button v-if="!batch.handed_over && !batch.f103_sent_at" type="button" class="pochta-page__btn" :disabled="busy" @click="checkin(batch)">Электронная Ф103</button>
        </div>
      </div>
    </template>

    <!-- Отправлено -->
    <template v-else>
      <div v-if="!rows.length" class="pochta-page__empty">Пока ничего не отправлено.</div>
      <table v-else class="pochta-page__table">
        <thead><tr><th>Заказ</th><th>Получатель</th><th>ШПИ</th><th>Партия</th><th>Состояние</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td><router-link :to="`/order/${row.order_id}/pochta`" class="pochta-page__link">№{{ row.order_number }}</router-link></td>
            <td>{{ row.recipient || '—' }}<div class="pochta-page__muted">{{ [row.country, row.city].filter(Boolean).join(', ') }}</div></td>
            <td>
              <template v-if="row.barcode">
                <a :href="`https://www.pochta.ru/tracking#${encodeURIComponent(row.barcode)}`" target="_blank" rel="noopener noreferrer" class="pochta-page__link">{{ row.barcode }}</a>
              </template>
              <template v-else>—</template>
            </td>
            <td>№ {{ row.batch_name || '—' }}<div class="pochta-page__muted">{{ batchStatus(row.batch_status) }}</div></td>
            <td>
              <span class="pochta-page__chip" :class="row.state === 'shipped' ? 'pochta-page__chip--ok' : 'pochta-page__chip--info'">
                {{ row.state === 'shipped' ? 'Принято, трек у клиента' : 'В партии' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <div v-if="!loading && meta.last_page > 1" class="pochta-page__pager">
      <button type="button" class="pochta-page__btn" :disabled="meta.current_page <= 1" @click="load(meta.current_page - 1)">← Назад</button>
      <span>{{ meta.current_page }} / {{ meta.last_page }}</span>
      <button type="button" class="pochta-page__btn" :disabled="meta.current_page >= meta.last_page" @click="load(meta.current_page + 1)">Вперёд →</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import axios from "axios";
import { toast } from "vue-sonner";
import DynamicTitle from "@/components/dynamics/DynamicTitle.vue";
import { errorMessage, openPochtaFile } from "@/composables/pochta/usePochtaFile";

const TABS = [
  { id: "pending", label: "К отправке" },
  { id: "batches", label: "Партии" },
  { id: "shipped", label: "Отправлено" },
];
const BATCH_STATUSES = {
  CREATED: ["Создана", "pochta-page__chip--warn"],
  FROZEN: ["Принимается в отделении", "pochta-page__chip--info"],
  ACCEPTED: ["Принята в отделении", "pochta-page__chip--ok"],
  SENT: ["Передана в доставку", "pochta-page__chip--ok"],
  ARCHIVED: ["В архиве", ""],
};
const MAIL_TYPES = { ONLINE_PARCEL: "Посылка онлайн", ONLINE_COURIER: "Курьер онлайн", SMALL_PACKET: "Мелкий пакет", POSTAL_PARCEL: "Посылка", EMS: "EMS" };

const tab = ref("pending");
const loading = ref(true);
const busy = ref(false);
const rows = ref([]);
const meta = ref({ current_page: 1, last_page: 1 });
const counts = reactive({ pending: null, batches: null, shipped: null });
const selected = ref([]);
const dates = reactive({});
const today = new Date().toISOString().slice(0, 10);
const sendingDate = ref(today);

const money = (value) => `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(value || 0))} ₽`;
const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString("ru-RU") : "");
const mailType = (code) => MAIL_TYPES[code] || code || "";
const batchStatus = (code) => BATCH_STATUSES[code]?.[0] || code || "";
const batchChip = (code) => BATCH_STATUSES[code]?.[1] || "";

// id отправлений (не заказов), которые можно собрать в партию: они в «Новых» кабинета Почты.
const selectedShipmentIds = computed(() =>
  rows.value.filter((row) => selected.value.includes(row.order_id) && row.shipment?.state === "created").map((row) => row.shipment.id),
);

const load = async (page = 1) => {
  loading.value = true;
  try {
    const url = tab.value === "batches" ? "/pochta/batches" : "/pochta/shipments";
    const { data } = await axios.get(url, { params: { tab: tab.value, page } });
    rows.value = data.rows || [];
    meta.value = data.meta || { current_page: 1, last_page: 1 };
    counts[tab.value] = meta.value.total ?? rows.value.length;
    selected.value = [];
  } catch (e) {
    rows.value = [];
    toast.error(errorMessage(e, "Не удалось загрузить данные Почты России"));
  } finally {
    loading.value = false;
  }
};

const setTab = (id) => {
  if (tab.value === id) return;
  tab.value = id;
  load();
};

const createBatch = async () => {
  const count = selectedShipmentIds.value.length;
  if (!window.confirm(`Собрать партию из ${count} отправл. на ${formatDate(sendingDate.value)}? Почта не отменяет партии: после этого заказы нельзя убрать из неё через админку.`)) return;

  busy.value = true;
  try {
    const { data } = await axios.post("/pochta/batches", { shipment_ids: selectedShipmentIds.value, sending_date: sendingDate.value, confirm: true });
    toast.success(data.message || "Партия сформирована");
    if (data.errors?.length) toast.warning("Почта вернула замечания", { description: data.errors.join(" ") });
    tab.value = "batches";
    await load();
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось собрать партию"));
  } finally {
    busy.value = false;
  }
};

const replaceBatch = (batch) => {
  const index = rows.value.findIndex((row) => row.id === batch.id);
  if (index >= 0) rows.value.splice(index, 1, batch);
};

const changeDate = async (batch) => {
  busy.value = true;
  try {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/sending-date`, { sending_date: dates[batch.name] });
    replaceBatch(data.batch);
    toast.success("Дата сдачи изменена");
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось изменить дату"));
  } finally {
    busy.value = false;
  }
};

const refresh = async (batch) => {
  busy.value = true;
  try {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/refresh`);
    replaceBatch(data.batch);
    toast.success(data.message || "Партия обновлена");
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось обновить партию"));
  } finally {
    busy.value = false;
  }
};

const checkin = async (batch) => {
  if (!window.confirm(`Отправить электронную Ф103 по партии № ${batch.name} в отделение? Почта разошлёт её письмом, действие нельзя отменить.`)) return;

  busy.value = true;
  try {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/checkin`, { confirm: true });
    replaceBatch(data.batch);
    toast.success(data.message || "Электронная Ф103 отправлена");
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось отправить электронную Ф103"));
  } finally {
    busy.value = false;
  }
};

const openFile = async (url, options) => {
  busy.value = true;
  try {
    await openPochtaFile(url, options);
  } finally {
    busy.value = false;
  }
};

onMounted(load);
</script>

<style scoped>
.pochta-page { max-width: 1200px; margin: 0 auto; font-size: 14px; }
.pochta-page__top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.pochta-page__tabs { display: flex; gap: 4px; border-bottom: 1px solid #e3e7eb; margin-bottom: 14px; }
.pochta-page__tabs button { background: none; border: none; padding: 10px 16px; cursor: pointer; font-size: 14px; color: #5a6b7b; border-bottom: 2px solid transparent; }
.pochta-page__tabs button.is-active { color: #050505; font-weight: 600; border-bottom-color: #0055a5; }
.pochta-page__count { margin-left: 6px; font-size: 12px; background: #eef1f4; border-radius: 999px; padding: 1px 8px; }
.pochta-page__bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.pochta-page__bar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.pochta-page__date { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #5a6b7b; }
.pochta-page__muted { color: #5a6b7b; font-size: 12px; }
.pochta-page__empty { padding: 40px 0; text-align: center; color: #5a6b7b; }
.pochta-page__table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e7e7e7; }
.pochta-page__table th { text-align: left; font-size: 12px; color: #5a6b7b; font-weight: 500; padding: 8px 10px; background: #f6f8fa; }
.pochta-page__table td { padding: 10px; border-top: 1px solid #eef0f2; vertical-align: top; }
.pochta-page__right { text-align: right; white-space: nowrap; }
.pochta-page__chip { display: inline-block; margin-left: 6px; padding: 2px 10px; border-radius: 999px; font-size: 12px; background: #eef1f4; color: #44525f; white-space: nowrap; }
.pochta-page__chip--ok { background: #e3f5e8; color: #1c6b34; }
.pochta-page__chip--warn { background: #fff1cf; color: #7a5600; }
.pochta-page__chip--info { background: #e2effc; color: #0b4f8a; }
.pochta-page__warn { color: #8a5a00; font-size: 12px; margin-top: 4px; }
.pochta-page__btn { display: inline-flex; align-items: center; height: 32px; padding: 0 12px; border: 1px solid #c8d0d8; border-radius: 6px; background: #fff; font-size: 13px; cursor: pointer; color: #050505; text-decoration: none; }
.pochta-page__btn:disabled { opacity: 0.5; cursor: default; }
.pochta-page__btn--primary { background: #0055a5; border-color: #0055a5; color: #fff; }
.pochta-page__link { color: #0055a5; text-decoration: none; }
.pochta-page__link:hover { text-decoration: underline; }
.pochta-page__batch { background: #fff; border: 1px solid #e7e7e7; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; }
.pochta-page__batch-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.pochta-page__batch-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 8px 0; color: #44525f; }
.pochta-page__batch-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.pochta-page__orders { margin: 6px 0; padding-left: 18px; }
.pochta-page__orders li { margin-bottom: 3px; }
.pochta-page input[type='date'] { height: 32px; border: 1px solid #d5dbe1; border-radius: 6px; padding: 0 8px; }
.pochta-page__pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 14px; }
</style>
