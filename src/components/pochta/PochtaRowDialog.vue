<template>
  <div class="pochta-dialog" role="dialog" aria-modal="true" @keydown.esc="$emit('close')">
    <div class="pochta-dialog__backdrop" @click="$emit('close')"></div>
    <form class="pochta-dialog__box" @submit.prevent="save">
      <header class="pochta-dialog__head">
        <h3>Заказ № {{ row.order_number }}</h3>
        <button type="button" class="pochta-dialog__close" aria-label="Закрыть" @click="$emit('close')">×</button>
      </header>

      <div class="pochta-dialog__body">
        <fieldset v-if="options.length">
          <legend>Опции отправления «{{ productName }}»</legend>
          <div class="pochta-dialog__options">
            <label v-for="option in options" :key="option">
              <input v-model="form.options" type="checkbox" :value="option" />
              {{ OPTION_LABELS[option] || option }}
            </label>
          </div>
          <p class="pochta-dialog__muted">Список зависит от типа отправления. СМС, «Осторожно» и проверка комплектности могут увеличить тариф.</p>
        </fieldset>

        <fieldset>
          <legend>Получатель</legend>
          <div class="pochta-dialog__grid">
            <label><span>Фамилия</span><input v-model="form.recipient.surname" type="text" /></label>
            <label><span>Имя</span><input v-model="form.recipient.given_name" type="text" /></label>
            <label><span>Отчество</span><input v-model="form.recipient.middle_name" type="text" /></label>
            <label><span>Телефон</span><input v-model="form.recipient.phone" type="text" /></label>
          </div>
        </fieldset>

        <fieldset>
          <legend>{{ isPostamat ? 'Постамат' : isOffice ? 'Отделение Почты' : 'Адрес доставки' }}</legend>
          <p v-if="draft.address.line" class="pochta-dialog__muted">В заказе: {{ [draft.address.country, draft.address.city, draft.address.line].filter(Boolean).join(', ') }}</p>

          <template v-if="isPostamat">
            <p v-if="form.address.index" class="pochta-dialog__ok">Выбран: {{ [form.address.index, form.address.city, form.address.line].filter(Boolean).join(', ') }}</p>
            <div class="pochta-dialog__row">
              <label class="pochta-dialog__wide">
                <span>Искать рядом с адресом</span>
                <input v-model="near" type="text" placeholder="Москва, Тверская 7" @keydown.enter.prevent="searchPostamats" />
              </label>
              <button type="button" class="pochta-dialog__btn" :disabled="searching || !near.trim()" @click="searchPostamats">{{ searching ? 'Ищу…' : 'Найти' }}</button>
            </div>
            <p v-if="searchError" class="pochta-dialog__warn">{{ searchError }}</p>
            <ul v-if="postamats.length" class="pochta-dialog__lockers">
              <li v-for="item in postamats" :key="item.code">
                <label>
                  <input type="radio" name="postamat" :value="item.code" :checked="form.address.index === item.code" @change="choosePostamat(item)" />
                  <span>
                    {{ [item.city, item.address].filter(Boolean).join(', ') }}
                    <small>{{ [item.code, item.distance_km != null ? `${item.distance_km} км` : '', item.hours].filter(Boolean).join(' · ') }}</small>
                  </span>
                </label>
              </li>
            </ul>
            <label class="pochta-dialog__inline">
              <span>Размер ячейки</span>
              <select v-model="form.dimension_type">
                <option value="" disabled>Выберите размер</option>
                <option v-for="(label, code) in LOCKER_SIZES" :key="code" :value="code">{{ label }}</option>
              </select>
            </label>
          </template>

          <div v-if="!draft.international && form.to === 'address'" class="pochta-dialog__row">
            <label class="pochta-dialog__wide">
              <span>Адрес одной строкой</span>
              <input v-model="form.address.line" type="text" @input="addr = 'edited'" />
            </label>
            <button type="button" class="pochta-dialog__btn" :disabled="checking" @click="check">{{ checking ? 'Проверяю…' : 'Проверить в Почте' }}</button>
          </div>
          <p v-if="addr === 'ok'" class="pochta-dialog__ok">Почта подтвердила адрес и разобрала его на части.</p>
          <p v-else-if="addr === 'unsure'" class="pochta-dialog__warn">Почта не уверена в адресе: проверьте индекс, улицу и дом.</p>
          <p v-else-if="addr === 'error'" class="pochta-dialog__warn">Проверка недоступна, заполните поля вручную.</p>
          <p v-else-if="addr === 'edited'" class="pochta-dialog__warn">Адрес изменён: проверьте его в Почте ещё раз. Отправляются поля ниже.</p>

          <div v-if="!isPostamat" class="pochta-dialog__grid" @input="edited">
            <label v-if="draft.international">
              <span>Код страны (ISO, например DE)</span>
              <input v-model="form.address.country_code" type="text" maxlength="2" class="pochta-dialog__upper" />
            </label>
            <label><span>Индекс</span><input v-model="form.address.index" type="text" :readonly="isOffice && draft.delivery_type === 'office'" /></label>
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
          <p class="pochta-dialog__muted">За границу Почта принимает имя получателя и наименования товаров только латиницей.</p>
          <label class="pochta-dialog__inline">
            <span>Категория вложения</span>
            <select v-model="form.customs.entries_type">
              <option v-for="(label, code) in ENTRIES_TYPES" :key="code" :value="code">{{ label }}</option>
            </select>
          </label>
          <div class="pochta-dialog__customs">
            <div class="pochta-dialog__customs-head">
              <span>Наименование</span><span>ТН ВЭД</span><span>Кол-во</span><span>Вес, г</span><span>Цена за шт., ₽</span><span>Страна</span><span></span>
            </div>
            <div v-for="(entry, index) in form.customs.entries" :key="index" class="pochta-dialog__customs-row">
              <input v-model="entry.description" type="text" placeholder="Women cotton underwear" />
              <input v-model="entry.tnved_code" type="text" placeholder="10 цифр" />
              <input v-model.number="entry.amount" type="number" min="1" step="1" />
              <input v-model.number="entry.weight" type="number" min="1" step="1" />
              <input v-model.number="entry.value" type="number" min="0" step="0.01" />
              <input v-model="entry.country_code" type="text" maxlength="2" class="pochta-dialog__upper" />
              <button type="button" class="pochta-dialog__link" @click="form.customs.entries.splice(index, 1)">убрать</button>
            </div>
            <button type="button" class="pochta-dialog__link" @click="addEntry">+ позиция</button>
          </div>
        </fieldset>
      </div>

      <footer class="pochta-dialog__foot">
        <button type="button" class="pochta-dialog__btn" @click="$emit('close')">Отмена</button>
        <button type="submit" class="pochta-dialog__btn pochta-dialog__btn--primary">Сохранить</button>
      </footer>
    </form>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { ENTRIES_TYPES, LOCKER_SIZES, OPTION_LABELS, allowedOptions, checkPochtaAddress, cloneForm, fetchPostamats } from "@/composables/pochta/pochtaDraft";
import { errorMessage } from "@/composables/pochta/usePochtaFile";

/**
 * Карандаш у получателя и «Подтвердите адрес» в таблице «Заказы»: правка получателя, адреса и таможни для одной строки.
 * Правки остаются в черновике строки; в Почту уходят только по «Создать отправление».
 */
const props = defineProps({
  row: { type: Object, required: true },
});
const emit = defineEmits(["close", "save"]);

const draft = computed(() => props.row.draft);
const form = ref(cloneForm(props.row.form));
const isOffice = computed(() => form.value.to === "office");
const isPostamat = computed(() => form.value.to === "postamat");
const options = computed(() => allowedOptions(draft.value, form.value.mail_type));
const productName = computed(() => draft.value.products.find((product) => product.mail_type === form.value.mail_type)?.name || "");
const addr = ref(props.row.addr);
const checking = ref(false);

const check = async () => {
  checking.value = true;
  addr.value = await checkPochtaAddress(props.row.order_id, form.value.address, { office: isOffice.value });
  checking.value = false;
};

// ---- постамат: ищем рядом с адресом получателя, от ближайшего
const home = props.row.form.saved?.address;
const near = ref([draft.value.address.city, home?.street ? `${home.street} ${home.house}`.trim() : draft.value.address.line].filter(Boolean).join(", "));
const postamats = ref([]);
const searching = ref(false);
const searchError = ref("");

const searchPostamats = async () => {
  if (searching.value || !near.value.trim()) return;
  searching.value = true;
  searchError.value = "";
  try {
    postamats.value = await fetchPostamats(props.row.order_id, near.value.trim());
    if (!postamats.value.length) searchError.value = "Рядом с этим адресом постаматов Почты нет. Попробуйте другой адрес или тип отправления.";
  } catch (e) {
    postamats.value = [];
    searchError.value = errorMessage(e, "Не удалось получить список постаматов");
  } finally {
    searching.value = false;
  }
};

const choosePostamat = (item) => {
  Object.assign(form.value.address, { index: item.code, line: item.address, city: item.city || form.value.address.city, region: item.region || form.value.address.region });
};

onMounted(() => {
  if (isPostamat.value) searchPostamats();
});

// Правка руками снимает отметку «подтверждён Почтой».
const edited = () => {
  if (addr.value === "ok" || addr.value === "no-address") addr.value = "edited";
};

const addEntry = () => {
  form.value.customs.entries.push({ description: "", amount: 1, weight: 100, value: 0, country_code: "RU", tnved_code: "" });
};

const save = () => emit("save", { form: form.value, addr: addr.value });
</script>

<style scoped>
.pochta-dialog { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; }
.pochta-dialog__backdrop { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.45); }
.pochta-dialog__box { position: relative; background: #fff; border-radius: 10px; width: min(860px, 94vw); max-height: 90vh; display: flex; flex-direction: column; font-size: 14px; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25); }
.pochta-dialog__head { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid #eef0f2; }
.pochta-dialog__head h3 { margin: 0; font-size: 17px; font-weight: 600; }
.pochta-dialog__close { background: none; border: none; font-size: 24px; line-height: 1; cursor: pointer; color: #5a6b7b; }
.pochta-dialog__body { padding: 8px 20px 16px; overflow-y: auto; }
.pochta-dialog__foot { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 20px; border-top: 1px solid #eef0f2; }
fieldset { border: none; padding: 0; margin: 14px 0 0; min-width: 0; }
legend { font-weight: 600; margin-bottom: 8px; }
.pochta-dialog__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px 12px; }
.pochta-dialog__grid label, .pochta-dialog__wide, .pochta-dialog__inline { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #5a6b7b; }
.pochta-dialog__inline { max-width: 260px; margin-bottom: 10px; }
.pochta-dialog__row { display: flex; align-items: flex-end; gap: 10px; margin-bottom: 8px; }
.pochta-dialog__wide { flex: 1; }
input, select { height: 34px; border: 1px solid #d5dbe1; border-radius: 6px; padding: 0 8px; font-size: 14px; color: #050505; background: #fff; }
input[readonly] { background: #f6f8fa; }
.pochta-dialog__upper { text-transform: uppercase; }
.pochta-dialog__options { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px 12px; margin-bottom: 8px; }
.pochta-dialog__options label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.pochta-dialog__options input { width: 16px; height: 16px; }
.pochta-dialog__lockers { list-style: none; margin: 0 0 12px; padding: 0; max-height: 240px; overflow-y: auto; border: 1px solid #e3e7eb; border-radius: 6px; }
.pochta-dialog__lockers li + li { border-top: 1px solid #eef0f2; }
.pochta-dialog__lockers label { display: flex; align-items: flex-start; gap: 10px; padding: 8px 12px; cursor: pointer; }
.pochta-dialog__lockers label:hover { background: #f6f8fa; }
.pochta-dialog__lockers input { width: 16px; height: 16px; margin-top: 2px; flex: none; }
.pochta-dialog__lockers small { display: block; color: #5a6b7b; font-size: 12px; }
.pochta-dialog__muted { color: #5a6b7b; font-size: 12px; margin: 0 0 8px; }
.pochta-dialog__ok { color: #1c6b34; font-size: 12px; margin: 0 0 8px; }
.pochta-dialog__warn { color: #8a5a00; font-size: 12px; margin: 0 0 8px; }
.pochta-dialog__customs-head, .pochta-dialog__customs-row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 0.7fr) minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 0.6fr) 52px; gap: 6px; align-items: center; }
.pochta-dialog__customs-row input { width: 100%; min-width: 0; }
.pochta-dialog__customs-head { font-size: 12px; color: #5a6b7b; margin-bottom: 4px; }
.pochta-dialog__customs-row { margin-bottom: 6px; }
.pochta-dialog__btn { height: 34px; padding: 0 14px; border: 1px solid #c8d0d8; border-radius: 6px; background: #fff; cursor: pointer; font-size: 13px; white-space: nowrap; }
.pochta-dialog__btn:disabled { opacity: 0.5; cursor: default; }
.pochta-dialog__btn--primary { background: #2a7de1; border-color: #2a7de1; color: #fff; }
.pochta-dialog__link { background: none; border: none; color: #2a7de1; cursor: pointer; font-size: 13px; padding: 0; }
</style>
