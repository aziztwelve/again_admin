<template>
  <section class="pochta-ship">
    <div v-if="loading" class="pochta-ship__muted">Загружаю данные отправления…</div>

    <template v-else-if="shipment">
      <div class="pochta-ship__head">
        <h4>Отправление в Почте России</h4>
        <span class="pochta-ship__chip" :class="stateClass">{{ stateLabel }}</span>
      </div>

      <dl class="pochta-ship__facts">
        <div>
          <dt>ШПИ (трек)</dt>
          <dd>
            <template v-if="shipment.barcode">
              {{ shipment.barcode }}
              <button type="button" class="pochta-ship__link" @click="copy(shipment.barcode)">копировать</button>
            </template>
            <template v-else>будет присвоен при формировании партии</template>
          </dd>
        </div>
        <div>
          <dt>Вид и вес</dt>
          <dd>{{ shipment.type_name || mailTypeName(shipment.mail_type) }}, {{ shipment.mass }} г<template v-if="shipment.declared_value > 0">, ценность {{ money(shipment.declared_value) }}</template></dd>
        </div>
        <div v-if="shipment.post_operation">
          <dt>Последняя операция</dt>
          <dd>{{ shipment.post_operation }}<template v-if="shipment.post_operation_at">, {{ new Date(shipment.post_operation_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) }}</template></dd>
        </div>
        <div v-if="shipment.batch_name">
          <dt>Партия</dt>
          <dd>№ {{ shipment.batch_name }}</dd>
        </div>
      </dl>

      <p v-if="shipment.last_error" class="pochta-ship__warn">{{ shipment.last_error }}</p>

      <p class="pochta-ship__hint">
        <template v-if="shipment.state === 'created'">
          Заказ лежит в «Новых» кабинета Почты. Пока партия не собрана, отправление можно удалить. Партию собирают на
          странице <router-link to="/orders/pochta" class="pochta-ship__link">«Почта России»</router-link>.
        </template>
        <template v-else-if="shipment.state === 'in_batch'">
          Партия сформирована. Как только отделение примет её, трек появится в заказе и у клиента, а заказ станет «Отгружен».
        </template>
        <template v-else>Партию приняли в отделении: трек передан в заказ.</template>
      </p>

      <div class="pochta-ship__actions">
        <button type="button" class="pochta-ship__btn" :disabled="busy" @click="openForms">Ярлык (PDF)</button>
        <button v-if="shipment.deletable" type="button" class="pochta-ship__btn pochta-ship__btn--danger" :disabled="busy" @click="removeShipment">
          Удалить из Почты
        </button>
      </div>
    </template>

    <template v-else-if="isPochta">
      <div class="pochta-ship__head">
        <h4>Отправить Почтой России</h4>
      </div>

      <p v-if="blocker" class="pochta-ship__warn">{{ blocker }}</p>

      <form v-else-if="form" class="pochta-ship__form" @submit.prevent="submit">
        <p class="pochta-ship__hint">
          Проверьте данные и нажмите «Создать отправление»: заказ появится в «Новых» кабинета Почты России. Пока он там,
          его можно удалить. Партию и документы собирают отдельным действием.
        </p>

        <p v-if="draft.shipping_point" class="pochta-ship__muted">
          Точка сдачи: {{ draft.shipping_point.index }}<template v-if="draft.shipping_point.address">, {{ draft.shipping_point.address }}</template>
        </p>
        <p v-else class="pochta-ship__warn">Не удалось получить точку сдачи из кабинета Почты, попробуйте обновить страницу.</p>

        <div class="pochta-ship__grid">
          <label>
            <span>Вид отправления</span>
            <select v-model="form.mail_type">
              <option v-for="product in panelTypes" :key="product.mail_type" :value="product.mail_type">
                {{ product.name }}<template v-if="product.max_mass"> (до {{ product.max_mass }} г)</template>
              </option>
            </select>
          </label>
          <label>
            <span>Вес, г</span>
            <input v-model.number="form.mass" type="number" min="1" step="1" />
          </label>
          <label v-if="withDeclared">
            <span>Объявленная ценность, ₽</span>
            <input v-model.number="form.declared_value" type="number" min="0" step="0.01" />
          </label>
        </div>

        <fieldset>
          <legend>Получатель</legend>
          <div class="pochta-ship__grid">
            <label><span>Фамилия</span><input v-model="form.recipient.surname" type="text" /></label>
            <label><span>Имя</span><input v-model="form.recipient.given_name" type="text" /></label>
            <label><span>Отчество</span><input v-model="form.recipient.middle_name" type="text" /></label>
            <label><span>Телефон</span><input v-model="form.recipient.phone" type="text" /></label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Адрес{{ isPostamat ? ' (постамат Почты)' : isOffice ? ' (отделение Почты)' : '' }}</legend>
          <p v-if="draft.address.line" class="pochta-ship__muted">В заказе: {{ draft.address.country }}, {{ draft.address.city }}, {{ draft.address.line }}</p>

          <p v-if="isPostamat && !form.address.index" class="pochta-ship__warn">Постамат не выбран. Выберите его на странице «Почта России»: карандаш в строке этого заказа.</p>

          <div v-if="!draft.international && !isPostamat" class="pochta-ship__row">
            <button type="button" class="pochta-ship__btn" :disabled="checking" @click="checkAddress()">
              {{ checking ? 'Проверяю…' : 'Проверить адрес в Почте' }}
            </button>
            <span v-if="addressState === 'ok'" class="pochta-ship__chip pochta-ship__chip--ok">Адрес подтверждён Почтой</span>
            <span v-else-if="addressState === 'unsure'" class="pochta-ship__chip pochta-ship__chip--warn">Почта не уверена в адресе: проверьте индекс и улицу</span>
            <span v-else-if="addressState === 'error'" class="pochta-ship__chip pochta-ship__chip--warn">Проверка недоступна, заполните поля вручную</span>
          </div>

          <div class="pochta-ship__grid">
            <label v-if="draft.international">
              <span>Код страны (ISO, например DE)</span>
              <input v-model="form.address.country_code" type="text" maxlength="2" class="uppercase" />
            </label>
            <label>
              <span>Индекс</span>
              <input v-model="form.address.index" type="text" :readonly="isOffice" />
            </label>
            <label><span>Регион</span><input v-model="form.address.region" type="text" /></label>
            <label><span>Населённый пункт</span><input v-model="form.address.city" type="text" /></label>
            <template v-if="!isOffice">
              <label><span>Улица{{ draft.international ? ' и дом' : '' }}</span><input v-model="form.address.street" type="text" /></label>
              <label><span>Дом</span><input v-model="form.address.house" type="text" /></label>
              <label><span>Квартира / офис</span><input v-model="form.address.room" type="text" /></label>
              <template v-if="!draft.international">
                <label><span>Корпус</span><input v-model="form.address.corpus" type="text" /></label>
                <label><span>Строение</span><input v-model="form.address.building" type="text" /></label>
                <label><span>Литера</span><input v-model="form.address.letter" type="text" /></label>
              </template>
            </template>
          </div>
        </fieldset>

        <fieldset v-if="draft.international && form.customs">
          <legend>Таможенная декларация</legend>
          <label class="pochta-ship__inline">
            <span>Категория вложения</span>
            <select v-model="form.customs.entries_type">
              <option v-for="(label, value) in ENTRIES_TYPES" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>

          <div class="pochta-ship__customs">
            <div class="pochta-ship__customs-head">
              <span>Наименование</span><span>Код ТН ВЭД</span><span>Кол-во</span><span>Вес, г</span><span>Цена за ед., ₽</span><span>Страна произв.</span><span></span>
            </div>
            <div v-for="(entry, index) in form.customs.entries" :key="index" class="pochta-ship__customs-row">
              <input v-model="entry.description" type="text" placeholder="Наименование товара" />
              <input v-model="entry.tnved_code" type="text" placeholder="6–10 цифр" />
              <input v-model.number="entry.amount" type="number" min="1" />
              <input v-model.number="entry.weight" type="number" min="1" />
              <input v-model.number="entry.value" type="number" min="0" step="0.01" />
              <input v-model="entry.country_code" type="text" maxlength="2" class="uppercase" />
              <button type="button" class="pochta-ship__link" title="Убрать позицию" @click="form.customs.entries.splice(index, 1)">убрать</button>
            </div>
          </div>
          <button type="button" class="pochta-ship__link" @click="addEntry">+ добавить позицию</button>
          <p class="pochta-ship__muted">Код ТН ВЭД в каталоге товаров не хранится: впишите его по каждой позиции.</p>
        </fieldset>

        <ul v-if="problems.length" class="pochta-ship__problems">
          <li v-for="problem in problems" :key="problem">{{ problem }}</li>
        </ul>

        <div class="pochta-ship__actions">
          <button type="submit" class="pochta-ship__btn pochta-ship__btn--primary" :disabled="busy">
            {{ busy ? 'Создаю…' : 'Создать отправление' }}
          </button>
        </div>
      </form>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import axios from "axios";
import { toast } from "vue-sonner";
import { errorDetails, errorMessage, openPochtaFile } from "@/composables/pochta/usePochtaFile";

const props = defineProps({ orderId: { type: [Number, String], required: true } });
const emit = defineEmits(["changed"]);

const ENTRIES_TYPES = {
  SALE_OF_GOODS: "Продажа товара",
  GIFT: "Подарок",
  COMMERCIAL_SAMPLE: "Коммерческий образец",
  DOCUMENT: "Документы",
  OTHER: "Прочее",
};
const MAIL_TYPES = {
  ONLINE_PARCEL: "Посылка онлайн",
  ONLINE_COURIER: "Курьер онлайн",
  SMALL_PACKET: "Мелкий пакет",
  POSTAL_PARCEL: "Посылка",
  EMS: "EMS",
};
const STATES = {
  created: { label: "В «Новых» кабинета Почты", cls: "pochta-ship__chip--warn" },
  in_batch: { label: "В партии", cls: "pochta-ship__chip--info" },
  shipped: { label: "Принято в отделении", cls: "pochta-ship__chip--ok" },
};

const loading = ref(true);
const busy = ref(false);
const checking = ref(false);
const isPochta = ref(false);
const shipment = ref(null);
const draft = ref(null);
const blocker = ref(null);
const form = ref(null);
const problems = ref([]);
const addressState = ref(null);

// Статус как в кабинете Почты; до первого ответа Почты — по нашему действию.
const stateLabel = computed(() => shipment.value?.post_status_label || STATES[shipment.value?.state]?.label || shipment.value?.state);
const stateClass = computed(() => STATES[shipment.value?.state]?.cls || "");
const isPostamat = computed(() => draft.value?.delivery_type === "postamat");
// Отделение и постамат выбрал покупатель: индекс не правим, улица и дом получателя не нужны.
const isOffice = computed(() => ["office", "postamat"].includes(draft.value?.delivery_type));
const withDeclared = computed(() => Boolean(draft.value?.products?.find((product) => product.mail_type === form.value?.mail_type)?.declared));

// Здесь только виды с тем же местом назначения, что в заказе: сменить адрес на отделение или постамат можно на странице «Почта России».
const panelTypes = computed(() => (draft.value?.products || []).filter((product) => !product.disabled && product.to === draft.value.to));

const mailTypeName = (code) => MAIL_TYPES[code] || code;
const money = (value) => `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(value || 0))} ₽`;

const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(String(text));
    toast.success("Скопировано");
  } catch {
    toast.error("Не удалось скопировать");
  }
};

const buildForm = (d) => ({
  mail_type: d.mail_type,
  mass: d.mass,
  declared_value: d.declared_value,
  recipient: { ...d.recipient },
  address: { ...d.address },
  customs: d.customs ? { entries_type: d.customs.entries_type, entries: d.customs.entries.map((entry) => ({ ...entry })) } : null,
});

const load = async () => {
  loading.value = true;
  try {
    const { data } = await axios.get(`/orders/${props.orderId}/pochta/shipment`);
    isPochta.value = Boolean(data.is_pochta);
    shipment.value = data.shipment;
    draft.value = data.draft;
    blocker.value = data.blocker;
    form.value = data.draft ? buildForm(data.draft) : null;
    problems.value = [];
    addressState.value = null;
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось загрузить данные отправления"));
  } finally {
    loading.value = false;
  }

  // Домашний адрес из заказа Почта разбирает на улицу, дом и квартиру: тихо, без ошибок на экране.
  // Адрес постамата проверять нечего: он взят из списка Почты.
  if (draft.value && !draft.value.international && !isPostamat.value && !blocker.value && !shipment.value) {
    await checkAddress({ silent: true });
  }
};

const checkAddress = async ({ silent = false } = {}) => {
  const address = form.value?.address;
  if (!address || !address.line) {
    addressState.value = silent ? null : "error";
    return;
  }

  checking.value = true;
  try {
    const { data } = await axios.post(`/orders/${props.orderId}/pochta/address-check`, { city: address.city, address: address.line });
    const parsed = data.parsed || {};
    if (!parsed.ok) {
      addressState.value = "unsure";
      return;
    }

    addressState.value = "ok";
    if (parsed.region) address.region = parsed.region;
    if (parsed.place) address.city = parsed.place;
    if (!isOffice.value) {
      // Индекс отделения не трогаем: он выбран покупателем. Для адреса берём индекс и все части от Почты.
      if (parsed.index) address.index = parsed.index;
      ["street", "house", "room", "building", "corpus", "letter", "slash", "location", "area", "hotel"].forEach((part) => {
        address[part] = parsed[part] || "";
      });
    }
  } catch (e) {
    addressState.value = "error";
    if (!silent) toast.error(errorMessage(e, "Не удалось проверить адрес"));
  } finally {
    checking.value = false;
  }
};

const addEntry = () => {
  form.value.customs.entries.push({ description: "", amount: 1, weight: 100, value: 0, country_code: "RU", tnved_code: "" });
};

const payload = () => {
  const { line, type, country, ...address } = form.value.address; // eslint-disable-line no-unused-vars
  return {
    mail_type: form.value.mail_type,
    mass: Math.round(Number(form.value.mass) || 0),
    declared_value: withDeclared.value ? Number(form.value.declared_value) || 0 : 0,
    recipient: form.value.recipient,
    address: { ...address, country_code: (address.country_code || "").toUpperCase() },
    customs: form.value.customs
      ? {
          entries_type: form.value.customs.entries_type,
          entries: form.value.customs.entries.map((entry) => ({
            ...entry,
            amount: Math.round(Number(entry.amount) || 0),
            weight: Math.round(Number(entry.weight) || 0),
            value: Number(entry.value) || 0,
            country_code: (entry.country_code || "").toUpperCase(),
          })),
        }
      : null,
  };
};

const submit = async () => {
  if (!window.confirm("Создать отправление в Почте России? Заказ появится в «Новых» кабинета Почты; пока партия не собрана, его можно удалить.")) return;

  busy.value = true;
  problems.value = [];
  try {
    const { data } = await axios.post(`/orders/${props.orderId}/pochta/shipment`, payload());
    toast.success(data.message || "Отправление создано");
    await load();
    emit("changed");
  } catch (e) {
    problems.value = errorDetails(e);
    toast.error(errorMessage(e, "Не удалось создать отправление"));
    if (!problems.value.length && e?.response?.data?.message) problems.value = [e.response.data.message];
  } finally {
    busy.value = false;
  }
};

const removeShipment = async () => {
  if (!window.confirm("Удалить отправление из Почты России? Его можно будет создать заново.")) return;

  busy.value = true;
  try {
    await axios.delete(`/orders/${props.orderId}/pochta/shipment`);
    toast.success("Отправление удалено из Почты России");
    await load();
    emit("changed");
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось удалить отправление"));
  } finally {
    busy.value = false;
  }
};

const openForms = async () => {
  busy.value = true;
  try {
    await openPochtaFile(`/orders/${props.orderId}/pochta/forms`);
  } finally {
    busy.value = false;
  }
};

onMounted(load);
watch(() => props.orderId, load);
</script>

<style scoped>
.pochta-ship {
  border: 1px solid #e7e7e7;
  border-radius: 8px;
  padding: 16px 20px;
  background: #fff;
  font-size: 14px;
}
.pochta-ship__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}
.pochta-ship__head h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.pochta-ship__muted {
  color: #5a6b7b;
  font-size: 13px;
  margin: 6px 0;
}
.pochta-ship__hint {
  color: #5a6b7b;
  font-size: 13px;
  line-height: 1.5;
  margin: 8px 0;
}
.pochta-ship__warn {
  background: #fff7e0;
  border: 1px solid #f0d58a;
  border-radius: 6px;
  color: #6b4e00;
  padding: 8px 12px;
  margin: 8px 0;
  font-size: 13px;
}
.pochta-ship__problems {
  background: #fdecec;
  border: 1px solid #f1b5b5;
  border-radius: 6px;
  color: #8a1c1c;
  padding: 8px 12px 8px 28px;
  margin: 10px 0;
  font-size: 13px;
}
.pochta-ship__chip {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  background: #eef1f4;
  color: #44525f;
}
.pochta-ship__chip--ok { background: #e3f5e8; color: #1c6b34; }
.pochta-ship__chip--warn { background: #fff1cf; color: #7a5600; }
.pochta-ship__chip--info { background: #e2effc; color: #0b4f8a; }
.pochta-ship__facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px 20px;
  margin: 0;
}
.pochta-ship__facts dt { color: #5a6b7b; font-size: 12px; }
.pochta-ship__facts dd { margin: 2px 0 0; font-weight: 600; }
.pochta-ship__form fieldset {
  border: 1px solid #ececec;
  border-radius: 6px;
  padding: 10px 14px 14px;
  margin: 12px 0 0;
}
.pochta-ship__form legend {
  font-size: 13px;
  font-weight: 700;
  padding: 0 6px;
}
.pochta-ship__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 10px 14px;
  margin-top: 8px;
}
.pochta-ship__grid label,
.pochta-ship__inline {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: #5a6b7b;
}
.pochta-ship__inline { max-width: 320px; margin-top: 6px; }
.pochta-ship input,
.pochta-ship select {
  height: 34px;
  border: 1px solid #d5dbe1;
  border-radius: 6px;
  padding: 0 10px;
  font-size: 14px;
  color: #050505;
  background: #fff;
  min-width: 0;
}
.pochta-ship input[readonly] { background: #f4f6f8; }
.pochta-ship .uppercase { text-transform: uppercase; }
.pochta-ship__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 8px 0 2px;
}
.pochta-ship__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
}
.pochta-ship__btn {
  height: 34px;
  padding: 0 14px;
  border: 1px solid #c8d0d8;
  border-radius: 6px;
  background: #fff;
  font-size: 14px;
  cursor: pointer;
}
.pochta-ship__btn:disabled { opacity: 0.55; cursor: default; }
.pochta-ship__btn--primary { background: #0055a5; border-color: #0055a5; color: #fff; }
.pochta-ship__btn--danger { color: #b3261e; border-color: #e0b4b0; }
.pochta-ship__link {
  background: none;
  border: none;
  padding: 0;
  color: #0055a5;
  font-size: 13px;
  cursor: pointer;
  text-decoration: underline;
}
.pochta-ship__customs { margin: 10px 0 6px; overflow-x: auto; }
.pochta-ship__customs-head,
.pochta-ship__customs-row {
  display: grid;
  grid-template-columns: minmax(180px, 2fr) minmax(110px, 1fr) 70px 80px 110px 80px 60px;
  gap: 6px;
  align-items: center;
  min-width: 720px;
}
.pochta-ship__customs-head { font-size: 12px; color: #5a6b7b; margin-bottom: 4px; }
.pochta-ship__customs-row { margin-bottom: 6px; }
</style>
