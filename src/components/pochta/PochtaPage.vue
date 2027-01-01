<template>
  <div class="pr">
    <header class="pr__brand">
      <span class="pr__logo">ПОЧТА РОССИИ</span>
      <span class="pr__module">Модуль отправки</span>
      <a href="https://otpravka.pochta.ru/" target="_blank" rel="noopener noreferrer" class="pr__cabinet">Кабинет Почты ↗</a>
    </header>

    <nav class="pr__tabs" role="tablist">
      <button v-for="item in TABS" :key="item.id" type="button" role="tab" :aria-selected="tab === item.id" :class="{ 'is-active': tab === item.id }" @click="setTab(item.id)">
        {{ item.label }}
      </button>
    </nav>

    <!-- ЗАКАЗЫ -->
    <template v-if="tab === 'orders'">
      <div class="pr__title-row">
        <h1 class="pr__title">Заказы</h1>
        <span class="pr__info" title="Оплаченные заказы с доставкой Почтой России за 60 дней. Проверьте вид, вес и адрес, отметьте заказы и нажмите «Создать отправление»: они появятся в «Новых» кабинета Почты. Из созданных собирается партия.">i</span>
        <div class="pr__title-actions">
          <button type="button" class="pr__btn pr__btn--primary" :disabled="!toCreate.length || busy" @click="createSelected">
            Создать отправление<template v-if="toCreate.length"> ({{ toCreate.length }})</template>
          </button>
        </div>
      </div>

      <div class="pr__toolbar">
        <label class="pr__search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5Zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z" /></svg>
          <input v-model="search" type="search" placeholder="Поиск по № заказа" @input="onSearch" />
        </label>

        <div v-if="toHide.length || created.length" class="pr__selection">
          <button v-if="toHide.length" type="button" class="pr__btn" :disabled="busy" @click="hideSelected">Убрать из списка ({{ toHide.length }})</button>
          <template v-if="created.length">
            <span>Создано в Почте выбрано: {{ created.length }}</span>
            <label class="pr__date">Сдача <input v-model="sendingDate" type="date" :min="today" /></label>
            <button type="button" class="pr__btn" :disabled="busy" @click="createBatch">Сформировать партию</button>
            <button type="button" class="pr__btn pr__btn--danger" :disabled="busy" @click="removeSelected">Удалить из Почты</button>
          </template>
        </div>
      </div>

      <div v-if="loading" class="pr__empty">Загружаю…</div>
      <div v-else-if="!rows.length" class="pr__empty">{{ search ? 'Заказ не найден.' : 'Нет заказов к отправке.' }}</div>
      <div v-else class="pr__scroll">
        <table class="pr__table">
          <thead>
            <tr>
              <th class="pr__c-check"><input type="checkbox" :checked="allChecked" :indeterminate.prop="someChecked && !allChecked" aria-label="Выбрать все" @change="toggleAll" /></th>
              <th>Заказ</th>
              <th>Тип отправления</th>
              <th>Тариф (₽)<br />и срок</th>
              <th>Точка сдачи</th>
              <th>Цена в корзине,<br />тип оплаты</th>
              <th>Получатель</th>
              <th>Адрес доставки</th>
              <th></th>
              <th>Полный<br />вес (г)</th>
              <th>Объявленная<br />ценность (₽)</th>
              <th>Наложенный<br />платёж (₽)</th>
              <th class="pr__c-icon">Товар</th>
              <th class="pr__c-icon">Опции</th>
              <th class="pr__c-icon">Ошибки</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in rows" :key="row.order_id">
              <tr :class="{ 'is-created': row.shipment, 'is-busy': row.creating }">
                <td class="pr__c-check"><input v-model="selected" type="checkbox" :value="row.order_id" :disabled="!canSelect(row)" /></td>
                <td>
                  <router-link :to="`/order/${row.order_id}/pochta`" class="pr__link">{{ row.order_number }}</router-link>
                </td>

                <!-- Тип отправления -->
                <td class="pr__c-type">
                  <select v-if="row.form" v-model="row.form.mail_type" class="pr__select" @change="changeType(row)">
                    <option v-for="product in row.draft.products" :key="product.mail_type" :value="product.mail_type" :disabled="typeDisabled(product, row.form.mass)">
                      {{ typeLabel(product, row.form.mass) }}
                    </option>
                  </select>
                  <template v-else>
                    {{ typeName(row.shipment) }}
                    <div><span class="pr__chip" :class="stateChip(row.shipment)">{{ stateLabel(row.shipment) }}</span></div>
                  </template>
                </td>

                <!-- Тариф и срок -->
                <td class="pr__c-tariff">
                  <template v-if="row.form">
                    <span v-if="row.tariffState === 'loading'" class="pr__muted">…</span>
                    <template v-else-if="row.tariff">
                      <strong>{{ money(row.tariff.price) }}</strong>
                      <div class="pr__muted">{{ days(row.tariff.period) }}</div>
                    </template>
                    <span v-else class="pr__muted" :title="row.tariffError">—</span>
                  </template>
                  <span v-else-if="row.shipment?.barcode" class="pr__muted">{{ row.shipment.barcode }}</span>
                  <span v-else class="pr__muted">—</span>
                </td>

                <td class="pr__muted-dark" :title="point?.address || ''">{{ point?.index || '—' }}</td>

                <td :title="`Доставка, оплаченная клиентом. Сумма заказа: ${money(row.total)}`">
                  <strong>{{ money(row.delivery_cost) }}</strong>
                  <div class="pr__muted">{{ row.payment_label }}</div>
                </td>

                <!-- Получатель -->
                <td class="pr__c-recipient">
                  <div class="pr__recipient">
                    <span>
                      {{ recipientName(row) || '—' }}
                      <div class="pr__muted">{{ row.form?.recipient.phone || row.phone }}</div>
                    </span>
                    <button v-if="row.form" type="button" class="pr__icon-btn" title="Изменить получателя и адрес" @click="openDialog(row)">
                      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25Zm17.7-10.2a1 1 0 0 0 0-1.42l-2.33-2.33a1 1 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.83-1.83Z" /></svg>
                    </button>
                  </div>
                </td>

                <!-- Адрес -->
                <td class="pr__c-address">
                  {{ addressText(row) }}
                  <div v-if="row.form && ADDRESS_ACTIONS[row.addr]">
                    <button type="button" class="pr__confirm" @click="openDialog(row)">{{ ADDRESS_ACTIONS[row.addr] }}</button>
                  </div>
                </td>
                <td class="pr__c-quality">
                  <template v-if="row.form">
                    <span v-if="row.addr === 'checking'" class="pr__muted">…</span>
                    <span v-else-if="row.addr === 'ok'" class="pr__ok" title="Адрес подтверждён Почтой">✓</span>
                    <span v-else-if="row.addr === 'filled'" class="pr__filled" title="Индекс указан. Зарубежные адреса, отделения и почтоматы Почта здесь не проверяет">✓</span>
                    <span v-else class="pr__unsure" title="Почта не подтвердила адрес">?</span>
                  </template>
                </td>

                <!-- Вес / ценность / наложенный платёж -->
                <td>
                  <input v-if="row.form" v-model.number="row.form.mass" type="number" min="1" step="1" class="pr__num" @input="queueTariff(row, 700)" />
                  <span v-else>{{ row.mass }}</span>
                </td>
                <td>
                  <template v-if="row.form">
                    <input v-if="hasDeclared(row.draft, row.form.mail_type)" v-model.number="row.form.declared_value" type="number" min="0" step="1" class="pr__num" @input="queueTariff(row, 700)" />
                    <span v-else class="pr__muted">—</span>
                  </template>
                  <span v-else>{{ row.declared_value > 0 ? number(row.declared_value) : '—' }}</span>
                </td>
                <td>
                  <input v-if="!row.international" type="text" value="0" class="pr__num" disabled title="Наложенный платёж не используется: заказы оплачены" />
                  <span v-else class="pr__muted">—</span>
                </td>

                <!-- Товар / Опции / Ошибки -->
                <td class="pr__c-icon">
                  <button type="button" class="pr__icon-btn" :class="row.items.length ? 'pr__green' : 'pr__orange'" :title="itemsTitle(row)" @click="toggle(row, 'items')">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M19 3h-4.2a3 3 0 0 0-5.6 0H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm-2 14-4-4 1.4-1.4 2.6 2.6 6.6-6.6L18 9l-8 8Z" /></svg>
                  </button>
                </td>
                <td class="pr__c-icon">
                  <button v-if="row.form" type="button" class="pr__icon-btn pr__gear" :title="optionsTitle(row)" @click="openDialog(row)">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.3 7.3 0 0 0-1.7-1L15 3.3h-4l-.4 2.6c-.6.3-1.2.6-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.6h4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.1-1.6ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" transform="translate(-1 0)" /></svg>
                    <sup v-if="activeOptions(row.draft, row.form).length" class="pr__badge">{{ activeOptions(row.draft, row.form).length }}</sup>
                  </button>
                  <button v-else type="button" class="pr__icon-btn pr__gear" title="Открыть заказ" @click="$router.push(`/order/${row.order_id}/pochta`)">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M14 3v2h3.6l-9.8 9.8 1.4 1.4L19 6.4V10h2V3h-7ZM19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7h-2v7Z" /></svg>
                  </button>
                </td>
                <td class="pr__c-icon">
                  <button type="button" class="pr__icon-btn" :class="rowErrors(row).length ? 'pr__red' : 'pr__dim'" :title="rowErrors(row).join('\n') || 'Ошибок нет'" :disabled="!rowErrors(row).length" @click="toggle(row, 'errors')">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm-1-5h2v2h-2v-2Zm0-8h2v6h-2V7Z" /></svg>
                  </button>
                </td>
              </tr>

              <tr v-if="row.open === 'items'" class="pr__details">
                <td></td>
                <td colspan="14">
                  <ul class="pr__items">
                    <li v-for="(item, index) in row.items" :key="index">
                      {{ item.name }} — {{ item.quantity }} шт.<template v-if="!item.is_gift"> × {{ money(item.price) }}</template><span v-else class="pr__chip">подарок</span>
                    </li>
                  </ul>
                </td>
              </tr>
              <tr v-if="row.open === 'errors' && rowErrors(row).length" class="pr__details pr__details--error">
                <td></td>
                <td colspan="14">
                  <ul class="pr__items"><li v-for="(error, index) in rowErrors(row)" :key="index">{{ error }}</li></ul>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </template>

    <!-- ОТПРАВЛЕНИЯ: статусы теми же разделами, что в кабинете Почты -->
    <template v-else-if="tab === 'statuses'">
      <div class="pr__title-row">
        <h1 class="pr__title">Отправления</h1>
        <span class="pr__info" title="Статус и трек приходят из кабинета Почты сами: до сдачи каждые 10 минут, в пути раз в три часа. Видны и партии, отправленные в кабинете Почты.">i</span>
        <div class="pr__title-actions">
          <button type="button" class="pr__btn" :disabled="busy" @click="syncStatuses">{{ busy ? 'Обновляю…' : 'Обновить статусы' }}</button>
        </div>
      </div>

      <div class="pr__filters">
        <button type="button" :class="{ 'is-active': !statusFilter }" @click="setStatus('')">Все <b>{{ statuses.reduce((sum, item) => sum + item.count, 0) }}</b></button>
        <button v-for="item in statuses" :key="item.code" type="button" :class="{ 'is-active': statusFilter === item.code }" @click="setStatus(item.code)">{{ item.label }} <b>{{ item.count }}</b></button>
      </div>
      <label class="pr__search pr__search--wide">
        <input v-model="search" type="search" placeholder="Поиск по № заказа или треку" @input="onSearch" />
      </label>

      <div v-if="loading" class="pr__empty">Загружаю…</div>
      <div v-else-if="!rows.length" class="pr__empty">{{ search || statusFilter ? 'Ничего не найдено.' : 'Отправлений пока нет. Они появятся после «Создать отправление».' }}</div>
      <div v-else class="pr__scroll">
        <table class="pr__table">
          <thead><tr><th>Заказ</th><th>Трек</th><th>Статус Почты</th><th>Последняя операция</th><th>Тип отправления</th><th>Получатель</th><th>Партия</th><th>Статус заказа</th></tr></thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td><router-link :to="`/order/${row.order_id}/pochta`" class="pr__link">{{ row.order_number }}</router-link></td>
              <td>
                <a v-if="row.barcode" :href="`https://www.pochta.ru/tracking#${encodeURIComponent(row.barcode)}`" target="_blank" rel="noopener noreferrer" class="pr__link">{{ row.barcode }}</a>
                <span v-else class="pr__muted">—</span>
              </td>
              <td><span class="pr__chip" :class="POST_CHIPS[row.post_status]">{{ row.post_status_label }}</span></td>
              <td>
                {{ row.post_operation || '—' }}
                <div v-if="row.post_operation_at" class="pr__muted">{{ formatDateTime(row.post_operation_at) }}</div>
                <div v-if="row.last_error" class="pr__warn pr__warn--flat">{{ row.last_error }}</div>
              </td>
              <td>{{ typeName(row) }}</td>
              <td>{{ row.recipient || '—' }}<div class="pr__muted">{{ [row.country, row.city].filter(Boolean).join(', ') }}</div></td>
              <td>{{ row.batch_name ? `№ ${row.batch_name}` : '—' }}</td>
              <td>{{ row.order_status }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- НАСТРОЙКИ -->
    <template v-else-if="tab === 'settings'">
      <h1 class="pr__title">Настройки</h1>
      <div v-if="loading || !settings" class="pr__empty">Загружаю…</div>
      <form v-else class="pr__settings" @submit.prevent="saveSettings">
        <p class="pr__muted">Действуют на цену и срок доставки Почтой, которые видит покупатель на сайте. В списке «Заказы» остаётся тариф самой Почты.</p>
        <div class="pr__setting">
          <label><input v-model="settings.daysOn" type="checkbox" /> Добавлять дни к сроку доставки</label>
          <span><input v-model.number="settings.extra_days" type="number" min="1" max="30" step="1" class="pr__num" :disabled="!settings.daysOn" aria-label="Сколько дней добавлять" /> дн.</span>
        </div>
        <div class="pr__setting">
          <label><input v-model="settings.vatOn" type="checkbox" /> Добавлять НДС к стоимости доставки</label>
          <span><input v-model.number="settings.vat_percent" type="number" min="0.1" max="50" step="0.1" class="pr__num" :disabled="!settings.vatOn" aria-label="Процент НДС" /> %</span>
        </div>
        <p class="pr__muted">Сумма всегда округляется до целого рубля в большую сторону. Пример: тариф 648,86 ₽ и срок 11–12 дней покупатель увидит как <b>{{ example.price }} ₽</b>, <b>{{ example.term }} дней</b>.</p>
        <button type="submit" class="pr__btn pr__btn--primary" :disabled="busy">Сохранить</button>
      </form>
    </template>

    <!-- ПАРТИИ -->
    <template v-else-if="tab === 'batches'">
      <h1 class="pr__title">Партии</h1>
      <div v-if="loading" class="pr__empty">Загружаю…</div>
      <div v-else-if="!rows.length" class="pr__empty">Партий пока нет.</div>
      <template v-else>
      <div v-for="batch in rows" :key="batch.id" class="pr__batch">
        <div class="pr__batch-head">
          <strong>Партия № {{ batch.name }}</strong>
          <span class="pr__chip" :class="batchChip(batch.status)">{{ batchStatus(batch.status) }}</span>
          <span class="pr__muted">{{ typeName(batch) }}, заказов: {{ batch.shipments_count || batch.shipments.length }}</span>
          <span v-if="batch.f103_sent_at" class="pr__chip pr__chip--ok">Электронная Ф103 отправлена</span>
        </div>

        <div class="pr__batch-row">
          <span v-if="batch.sending_date">Сдача в отделение: {{ formatDate(batch.sending_date) }}</span>
          <template v-if="!batch.handed_over">
            <input v-model="dates[batch.name]" type="date" :min="today" />
            <button type="button" class="pr__btn" :disabled="busy || !dates[batch.name]" @click="changeDate(batch)">Изменить дату</button>
          </template>
        </div>

        <ul class="pr__orders">
          <li v-for="item in batch.shipments" :key="item.order_id">
            <router-link :to="`/order/${item.order_id}/pochta`" class="pr__link">№{{ item.order_number }}</router-link>
            <template v-if="item.barcode">
              ·
              <a :href="`https://www.pochta.ru/tracking#${encodeURIComponent(item.barcode)}`" target="_blank" rel="noopener noreferrer" class="pr__link">{{ item.barcode }}</a>
            </template>
            <span class="pr__chip" :class="POST_CHIPS[item.post_status]" :title="item.post_operation || ''">{{ item.post_status_label }}</span>
            <span v-if="item.last_error" class="pr__warn">{{ item.last_error }}</span>
          </li>
        </ul>
        <p v-if="batch.last_error" class="pr__warn">{{ batch.last_error }}</p>

        <div class="pr__batch-actions">
          <button type="button" class="pr__btn" :disabled="busy" @click="refresh(batch)">Обновить</button>
          <button type="button" class="pr__btn" :disabled="busy" @click="openFile(`/pochta/batches/${batch.name}/f103`)">Ф103 (PDF)</button>
          <button type="button" class="pr__btn" :disabled="busy" @click="openFile(`/pochta/batches/${batch.name}/package`, { download: true, filename: `pochta-${batch.name}.zip` })">Документы (ZIP)</button>
          <button v-if="!batch.handed_over && !batch.f103_sent_at" type="button" class="pr__btn" :disabled="busy" @click="checkin(batch)">Электронная Ф103</button>
          <button v-if="batch.returnable" type="button" class="pr__btn pr__btn--danger" :disabled="busy" @click="returnBatch(batch)">Вернуть в «Новые»</button>
        </div>
        <p v-if="!batch.f103_sent_at && !batch.handed_over" class="pr__muted">Ф103 и документы партии Почта выдаёт после электронной Ф103. Ярлык заказа есть в карточке заказа.</p>
      </div>
      </template>
    </template>

    <!-- УДАЛЁННЫЕ -->
    <template v-else>
      <h1 class="pr__title">Удалённые</h1>

      <template v-if="!loading && hidden.length">
        <h2 class="pr__subtitle">Убраны из списка</h2>
        <p class="pr__muted">Заказы, которые не нужно отправлять из этого модуля. Сам заказ не изменён.</p>
        <table class="pr__table">
          <thead><tr><th>Заказ</th><th>Получатель</th><th>Адрес</th><th>Статус заказа</th><th>Убран</th><th></th></tr></thead>
          <tbody>
            <tr v-for="row in hidden" :key="row.order_id">
              <td><router-link :to="`/order/${row.order_id}/pochta`" class="pr__link">{{ row.order_number }}</router-link></td>
              <td>{{ row.recipient || '—' }}</td>
              <td>{{ [row.country, row.city].filter(Boolean).join(', ') }}</td>
              <td>{{ row.status_label }}</td>
              <td>{{ formatDateTime(row.hidden_at) }}</td>
              <td><button type="button" class="pr__btn" :disabled="busy" @click="restore(row)">Вернуть</button></td>
            </tr>
          </tbody>
        </table>
        <h2 class="pr__subtitle">Удалены из Почты</h2>
      </template>

      <p class="pr__muted">Отправления, удалённые из «Новых» кабинета Почты. Если заказ ещё не отправлен, он снова в «Заказах» и его можно создать заново.</p>
      <div v-if="loading" class="pr__empty">Загружаю…</div>
      <div v-else-if="!rows.length" class="pr__empty">Удалённых отправлений нет.</div>
      <table v-else class="pr__table">
        <thead><tr><th>Заказ</th><th>Тип отправления</th><th>Получатель</th><th>Адрес</th><th>Вес (г)</th><th>Удалено</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td><router-link :to="`/order/${row.order_id}/pochta`" class="pr__link">{{ row.order_number }}</router-link></td>
            <td>{{ typeName(row) }}</td>
            <td>{{ row.recipient || '—' }}</td>
            <td>{{ [row.country, row.city].filter(Boolean).join(', ') }}</td>
            <td>{{ row.mass }}</td>
            <td>{{ formatDateTime(row.deleted_at) }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <div v-if="!loading && meta.last_page > 1" class="pr__pager">
      <button type="button" class="pr__btn" :disabled="meta.current_page <= 1" @click="load(meta.current_page - 1)">← Назад</button>
      <span>{{ meta.current_page }} / {{ meta.last_page }}</span>
      <button type="button" class="pr__btn" :disabled="meta.current_page >= meta.last_page" @click="load(meta.current_page + 1)">Вперёд →</button>
    </div>

    <PochtaRowDialog v-if="dialogRow" :row="dialogRow" @close="dialogRow = null" @save="saveDialog" />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import axios from "axios";
import { toast } from "vue-sonner";
import PochtaRowDialog from "@/components/pochta/PochtaRowDialog.vue";
import { errorDetails, errorMessage, openPochtaFile } from "@/composables/pochta/usePochtaFile";
import { MAIL_TYPES, OPTION_LABELS, activeOptions, buildForm, checkPochtaAddress, hasDeclared, shipmentPayload, switchDestination, typeDisabled, typeLabel } from "@/composables/pochta/pochtaDraft";

/**
 * «Почта России · Модуль отправки» — по образцу модуля InSales: заказы с черновиками отправлений правятся прямо
 * в таблице и создаются в «Новых» кабинета Почты кнопкой «Создать отправление»; из созданных собирается партия.
 */
const TABS = [
  { id: "orders", label: "Заказы" },
  { id: "statuses", label: "Отправления" },
  { id: "batches", label: "Партии" },
  { id: "deleted", label: "Удалённые" },
  { id: "settings", label: "Настройки" },
];
// Цвет раздела кабинета Почты.
const POST_CHIPS = { new: "pr__chip--warn", declaring: "pr__chip--warn", to_handover: "pr__chip--info", not_accepted: "pr__chip--bad", in_transit: "pr__chip--info", returning: "pr__chip--bad", delivered: "pr__chip--ok" };
const BATCH_STATUSES = {
  CREATED: ["Создана", "pr__chip--warn"],
  FROZEN: ["Принимается в отделении", "pr__chip--info"],
  ACCEPTED: ["Принята в отделении", "pr__chip--ok"],
  SENT: ["Передана в доставку", "pr__chip--ok"],
  ARCHIVED: ["В архиве", ""],
};
const STATES = {
  created: ["Создано в Почте", "pr__chip--warn"],
  in_batch: ["В партии", "pr__chip--info"],
  shipped: ["Принято", "pr__chip--ok"],
};
const CONCURRENCY = 3;
// Чего не хватает адресу и что нажать.
const ADDRESS_ACTIONS = {
  unsure: "Подтвердите адрес",
  error: "Подтвердите адрес",
  edited: "Подтвердите адрес",
  "no-index": "Подтвердите адрес",
  "no-address": "Укажите адрес",
  "no-postamat": "Выберите постамат",
};

const tab = ref("orders");
const loading = ref(true);
const busy = ref(false);
const rows = ref([]);
const meta = ref({ current_page: 1, last_page: 1 });
const hidden = ref([]);
const statuses = ref([]);
const statusFilter = ref("");
const settings = ref(null);
const selected = ref([]);
const search = ref("");
const dates = reactive({});
const today = new Date().toISOString().slice(0, 10);
const sendingDate = ref(today);
const dialogRow = ref(null);
let loadToken = 0;
let searchTimer = null;
const tariffTimers = new Map();

const number = (value) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(value || 0));
const money = (value) => `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0))} ₽`;
const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString("ru-RU") : "");
const formatDateTime = (iso) => (iso ? new Date(iso).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : "");
// Название созданного отправления даёт сервер: отделение и почтомат у Почты один вид, разная категория.
const typeName = (item) => item?.type_name || MAIL_TYPES[item?.mail_type] || item?.mail_type || "—";
const batchStatus = (code) => BATCH_STATUSES[code]?.[0] || code || "";
const batchChip = (code) => BATCH_STATUSES[code]?.[1] || "";
const stateLabel = (shipment) => STATES[shipment?.state]?.[0] || shipment?.state;
const stateChip = (shipment) => STATES[shipment?.state]?.[1] || "";
const days = (period) => {
  const max = Number(period?.max || 0);
  const min = Number(period?.min || max);
  if (!max) return "";
  const n = max % 100 > 10 && max % 100 < 15 ? 5 : max % 10;
  const word = n === 1 ? "день" : n >= 2 && n <= 4 ? "дня" : "дней";
  return min && min !== max ? `${min}–${max} ${word}` : `${max} ${word}`;
};

// Точка сдачи одна на кабинет (188513), приходит вместе со списком.
const point = ref(null);

const canSelect = (row) => Boolean(row.form) || row.shipment?.state === "created";
const selectedRows = computed(() => rows.value.filter((row) => selected.value.includes(row.order_id)));
const toCreate = computed(() => selectedRows.value.filter((row) => row.form && !row.draft.blocker && !row.creating));
const toHide = computed(() => selectedRows.value.filter((row) => !row.shipment && !row.creating));
const created = computed(() => selectedRows.value.filter((row) => row.shipment?.state === "created"));
const selectable = computed(() => rows.value.filter(canSelect));
const allChecked = computed(() => selectable.value.length > 0 && selectable.value.every((row) => selected.value.includes(row.order_id)));
const someChecked = computed(() => selected.value.length > 0);

const toggleAll = () => {
  selected.value = allChecked.value ? [] : selectable.value.map((row) => row.order_id);
};
const toggle = (row, what) => {
  row.open = row.open === what ? null : what;
};

const recipientName = (row) => {
  const r = row.form?.recipient;
  return r ? [r.surname, r.given_name, r.middle_name].filter(Boolean).join(" ") : row.recipient;
};
const addressText = (row) => {
  const a = row.form?.address;
  if (!a) return [row.country, row.city, row.address].filter(Boolean).join(", ");
  if (row.form.to === "postamat") return a.index ? [a.index, a.city, a.line, "постамат"].filter(Boolean).join(", ") : "Постамат не выбран";
  if (row.form.to === "office" && !a.line) return [a.index, a.city, "отделение, до востребования"].filter(Boolean).join(", ");
  const parts = a.street || a.house ? [a.street, a.house && `д. ${a.house}`, a.room && `кв. ${a.room}`] : [a.line];
  return [a.index, row.international ? a.country : null, a.city, ...parts].filter(Boolean).join(", ");
};
const itemsTitle = (row) => row.items.map((item) => `${item.name} × ${item.quantity}`).join("\n") || "Нет товаров";
const optionsTitle = (row) => {
  const chosen = activeOptions(row.draft, row.form).map((option) => OPTION_LABELS[option]);
  return chosen.length ? `Опции: ${chosen.join(", ")}` : "Опции, получатель, адрес и таможня";
};
const rowErrors = (row) => [row.draft?.blocker, ...(row.errors || []), row.shipment?.last_error].filter(Boolean);

// ------------------------------------------------------------------ подготовка строк: адрес и тариф

const needsAddressCheck = (row) => row.form && !row.international && row.form.to === "address";
// Зарубежные адреса, отделения и почтоматы Почта не разбирает: отмечаем только, указан ли индекс.
const indexState = (row) => {
  if (row.form.address.index) return "filled";
  return row.form.to === "postamat" ? "no-postamat" : "no-index";
};

// Курьер, отделение и почтомат едут по разным адресам. Чего не хватает, спрашиваем сразу.
const changeType = (row) => {
  const from = row.form.to;
  if (switchDestination(row.draft, row.form)) {
    row.addrBy[from] = row.addr;
    row.addr = needsAddressCheck(row) ? row.addrBy.address || "no-address" : indexState(row);
    if (["no-address", "no-postamat", "no-index"].includes(row.addr)) openDialog(row);
  }
  queueTariff(row);
};

const tariffKey = (row) => {
  const f = row.form;
  return JSON.stringify([f.mail_type, Math.round(Number(f.mass) || 0), hasDeclared(row.draft, f.mail_type) ? Number(f.declared_value) || 0 : 0, f.address.index, f.address.country_code, activeOptions(row.draft, f)]);
};

const loadTariff = async (row) => {
  if (!row.form) return;
  const key = tariffKey(row);
  if (row.tariffKey === key && row.tariffState !== "error") return;
  row.tariffKey = key;
  row.tariffState = "loading";
  try {
    const { data } = await axios.post(`/orders/${row.order_id}/pochta/tariff`, {
      mail_type: row.form.mail_type,
      mass: Math.max(1, Math.round(Number(row.form.mass) || 0)),
      declared_value: hasDeclared(row.draft, row.form.mail_type) ? Number(row.form.declared_value) || 0 : null,
      index: row.form.address.index || null,
      country_code: (row.form.address.country_code || "").toUpperCase() || null,
      options: activeOptions(row.draft, row.form),
    });
    if (row.tariffKey !== key) return; // пока считали, менеджер уже поправил строку
    row.tariff = data.tariff;
    row.tariffError = data.tariff ? "" : "Почта не знает такого тарифа для этого направления";
    row.tariffState = "done";
  } catch (e) {
    if (row.tariffKey !== key) return;
    row.tariff = null;
    row.tariffError = errorMessage(e, "Тариф не посчитан");
    row.tariffState = "error";
  }
};

const queueTariff = (row, delay = 0) => {
  clearTimeout(tariffTimers.get(row.order_id));
  tariffTimers.set(row.order_id, setTimeout(() => loadTariff(row), delay));
};

const prepare = async (row) => {
  if (needsAddressCheck(row)) {
    row.addr = "checking";
    const state = await checkPochtaAddress(row.order_id, row.form.address);
    // Пока Почта проверяла адрес, менеджер мог выбрать отделение или почтомат.
    if (needsAddressCheck(row)) row.addr = state;
    else row.addrBy.address = state;
  } else if (row.form) {
    row.addr = indexState(row);
  }
  await loadTariff(row);
};

const prepareAll = async (list, token) => {
  const queue = list.filter((row) => row.form);
  const worker = async () => {
    while (queue.length && token === loadToken) await prepare(queue.shift());
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
};

const toRow = (row) =>
  reactive({
    ...row,
    form: row.draft ? buildForm(row.draft) : null,
    addr: null,
    addrBy: {},
    tariff: null,
    tariffKey: null,
    tariffState: "idle",
    tariffError: "",
    errors: [],
    creating: false,
    open: null,
  });

// ------------------------------------------------------------------ загрузка

const load = async (page = 1) => {
  const token = ++loadToken;
  loading.value = true;
  selected.value = [];
  try {
    if (tab.value === "settings") {
      const { data } = await axios.get("/pochta/settings");
      if (token === loadToken) applySettings(data.settings);
      meta.value = { current_page: 1, last_page: 1 };
      return;
    }
    const url = tab.value === "batches" ? "/pochta/batches" : "/pochta/shipments";
    const params = { page, tab: tab.value === "orders" ? "pending" : tab.value };
    if (["orders", "statuses"].includes(tab.value) && search.value.trim()) params.q = search.value.trim();
    if (tab.value === "statuses" && statusFilter.value) params.status = statusFilter.value;
    const { data } = await axios.get(url, { params });
    if (token !== loadToken) return;
    rows.value = tab.value === "orders" ? (data.rows || []).map(toRow) : data.rows || [];
    meta.value = data.meta || { current_page: 1, last_page: 1 };
    if (tab.value === "deleted") hidden.value = data.hidden || [];
    if (tab.value === "statuses") statuses.value = data.statuses || [];
    if (tab.value === "orders") point.value = data.shipping_point || null;
  } catch (e) {
    if (token !== loadToken) return;
    rows.value = [];
    toast.error(errorMessage(e, "Не удалось загрузить данные Почты России"));
  } finally {
    if (token === loadToken) loading.value = false;
  }
  if (tab.value === "orders") prepareAll(rows.value, token);
};

const setTab = (id) => {
  if (tab.value === id) return;
  tab.value = id;
  rows.value = [];
  search.value = "";
  load();
};

const setStatus = (code) => {
  statusFilter.value = code;
  load();
};

const syncStatuses = () =>
  batchAction(async () => {
    const { data } = await axios.post("/pochta/shipments/sync");
    toast.success(data.message || "Статусы обновлены");
    await load(meta.value.current_page);
  }, "Не удалось обновить статусы");

// ------------------------------------------------------------------ настройки цены и срока на сайте

// Выключенная надбавка хранится нулём; при включении предлагаем обычные значения магазина.
const applySettings = (data) => {
  settings.value = { daysOn: data.extra_days > 0, extra_days: data.extra_days || 2, vatOn: data.vat_percent > 0, vat_percent: data.vat_percent || 5 };
};
const settingsPayload = () => ({
  extra_days: settings.value.daysOn ? Number(settings.value.extra_days) || 0 : 0,
  vat_percent: settings.value.vatOn ? Number(settings.value.vat_percent) || 0 : 0,
});
const example = computed(() => {
  const { extra_days: extra, vat_percent: vat } = settingsPayload();
  return { price: Math.ceil(Math.round((64886 * (100 + vat)) / 100) / 100), term: `${11 + extra}–${12 + extra}` };
});
const saveSettings = () =>
  batchAction(async () => {
    const { data } = await axios.post("/pochta/settings", settingsPayload());
    applySettings(data.settings);
    toast.success(data.message || "Настройки сохранены");
  }, "Не удалось сохранить настройки");

const onSearch = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => load(), 400);
};

// ------------------------------------------------------------------ правка строки

const openDialog = (row) => {
  dialogRow.value = row;
};
const saveDialog = ({ form, addr }) => {
  const row = dialogRow.value;
  row.form = form;
  row.addr = needsAddressCheck(row) ? addr : indexState(row);
  row.errors = [];
  dialogRow.value = null;
  queueTariff(row);
};

// ------------------------------------------------------------------ действия

const createSelected = async () => {
  const list = toCreate.value;
  const numbers = list.map((row) => row.order_number).join(", ");
  if (!window.confirm(`Создать ${list.length} отправл. в Почте России (заказы ${numbers})? Они появятся в «Новых» кабинета Почты; пока партия не собрана, их можно удалить.`)) return;

  busy.value = true;
  let ok = 0;
  for (const row of list) {
    row.creating = true;
    row.errors = [];
    try {
      await axios.post(`/orders/${row.order_id}/pochta/shipment`, shipmentPayload(row.draft, row.form));
      ok += 1;
    } catch (e) {
      const details = errorDetails(e);
      row.errors = details.length ? details : [errorMessage(e, "Не удалось создать отправление")];
      row.open = "errors";
    } finally {
      row.creating = false;
    }
  }
  busy.value = false;

  const failed = list.length - ok;
  if (ok) toast.success(`Создано в Почте: ${ok}`);
  if (failed) toast.error(`Не создано: ${failed}. Причины — в колонке «Ошибки».`);
  if (!ok) return;

  // Строки с ошибками сохраняют правки менеджера; созданные перечитываем с сервера.
  const keep = new Map(list.filter((row) => row.errors.length).map((row) => [row.order_id, row]));
  await load(meta.value.current_page);
  rows.value = rows.value.map((row) => keep.get(row.order_id) || row);
};

const hideSelected = async () => {
  const list = toHide.value;
  if (!window.confirm(`Убрать из списка заказы ${list.map((row) => row.order_number).join(", ")}? Сами заказы не изменятся, вернуть их можно на вкладке «Удалённые».`)) return;

  await batchAction(async () => {
    const { data } = await axios.post("/pochta/hidden", { order_ids: list.map((row) => row.order_id) });
    toast.success(data.message || "Убрано из списка");
    await load(meta.value.current_page);
  }, "Не удалось убрать заказы из списка");
};

const restore = (row) =>
  batchAction(async () => {
    const { data } = await axios.delete(`/pochta/hidden/${row.order_id}`);
    hidden.value = hidden.value.filter((item) => item.order_id !== row.order_id);
    toast.success(data.message || "Заказ возвращён в список");
  }, "Не удалось вернуть заказ");

const removeSelected = async () => {
  const list = created.value;
  if (!window.confirm(`Удалить ${list.length} отправл. из «Новых» кабинета Почты (заказы ${list.map((row) => row.order_number).join(", ")})? Их можно будет создать заново.`)) return;

  busy.value = true;
  const failed = [];
  for (const row of list) {
    try {
      await axios.delete(`/orders/${row.order_id}/pochta/shipment`);
    } catch (e) {
      failed.push(`№${row.order_number}: ${errorMessage(e, "не удалось удалить")}`);
    }
  }
  busy.value = false;
  if (failed.length) toast.error("Часть отправлений не удалена", { description: failed.join(" ") });
  else toast.success("Удалено из Почты России");
  await load(meta.value.current_page);
};

const createBatch = async () => {
  const ids = created.value.map((row) => row.shipment.id);
  if (!window.confirm(`Сформировать партию из ${ids.length} отправл. со сдачей ${formatDate(sendingDate.value)}? Каждый заказ получит трек. Пока партию не начали принимать в отделении, заказы можно вернуть в «Новые» кнопкой на вкладке «Партии».`)) return;

  busy.value = true;
  try {
    const { data } = await axios.post("/pochta/batches", { shipment_ids: ids, sending_date: sendingDate.value, confirm: true });
    toast.success(data.message || "Партия сформирована");
    if (data.errors?.length) toast.warning("Почта вернула замечания", { description: data.errors.join(" ") });
    tab.value = "batches";
    await load();
  } catch (e) {
    toast.error(errorMessage(e, "Не удалось сформировать партию"));
  } finally {
    busy.value = false;
  }
};

const replaceBatch = (batch) => {
  const index = rows.value.findIndex((row) => row.id === batch.id);
  if (index >= 0) rows.value.splice(index, 1, batch);
};

const batchAction = async (fn, fallback) => {
  busy.value = true;
  try {
    await fn();
  } catch (e) {
    toast.error(errorMessage(e, fallback));
  } finally {
    busy.value = false;
  }
};

const changeDate = (batch) =>
  batchAction(async () => {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/sending-date`, { sending_date: dates[batch.name] });
    replaceBatch(data.batch);
    toast.success("Дата сдачи изменена");
  }, "Не удалось изменить дату");

const refresh = (batch) =>
  batchAction(async () => {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/refresh`);
    replaceBatch(data.batch);
    toast.success(data.message || "Партия обновлена");
  }, "Не удалось обновить партию");

const checkin = (batch) => {
  if (!window.confirm(`Отправить электронную Ф103 по партии № ${batch.name} в отделение? Почта разошлёт её письмом, действие нельзя отменить.`)) return;
  return batchAction(async () => {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/checkin`, { confirm: true });
    replaceBatch(data.batch);
    toast.success(data.message || "Электронная Ф103 отправлена");
  }, "Не удалось отправить электронную Ф103");
};

const returnBatch = (batch) => {
  const numbers = batch.shipments.filter((item) => item.state === "in_batch").map((item) => item.order_number).join(", ");
  const warning = batch.f103_sent_at ? " Электронная Ф103 по партии уже ушла в отделение: предупредите отделение." : "";
  if (!window.confirm(`Вернуть заказы из партии № ${batch.name} в «Новые» кабинета Почты (заказы ${numbers})? Трек останется, партию можно будет собрать заново.${warning}`)) return;
  return batchAction(async () => {
    const { data } = await axios.post(`/pochta/batches/${batch.name}/return`, { confirm: true });
    if (data.batch) replaceBatch(data.batch);
    else rows.value = rows.value.filter((row) => row.id !== batch.id);
    toast.success(data.message || "Заказы возвращены в «Новые»");
    if (data.errors?.length) toast.warning("Почта вернула не всё", { description: data.errors.join(" ") });
  }, "Не удалось вернуть заказы в «Новые»");
};

const openFile = (url, options) => batchAction(() => openPochtaFile(url, options), "Не удалось получить документ");

onMounted(load);
onBeforeUnmount(() => {
  loadToken += 1;
  clearTimeout(searchTimer);
  tariffTimers.forEach((timer) => clearTimeout(timer));
});
</script>

<style scoped>
.pr { font-size: 14px; color: #1f2933; }
.pr__brand { display: flex; align-items: center; gap: 18px; padding: 4px 0 14px; }
.pr__logo { background: #0055a5; color: #fff; font-weight: 800; letter-spacing: 0.02em; padding: 6px 10px; border-radius: 3px; font-size: 15px; }
.pr__module { color: #5a6b7b; font-size: 15px; padding-left: 18px; border-left: 1px solid #dfe3e8; }
.pr__cabinet { margin-left: auto; color: #2a7de1; text-decoration: none; font-size: 13px; }
.pr__tabs { display: flex; gap: 28px; border-bottom: 1px solid #e3e7eb; margin-bottom: 18px; }
.pr__tabs button { background: none; border: none; padding: 10px 2px; cursor: pointer; font-size: 15px; color: #5a6b7b; border-bottom: 3px solid transparent; margin-bottom: -1px; }
.pr__tabs button.is-active { color: #2a7de1; border-bottom-color: #2a7de1; }
.pr__title-row { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.pr__title { font-size: 28px; font-weight: 500; margin: 0 0 14px; }
.pr__title-row .pr__title { margin: 0; }
.pr__subtitle { font-size: 17px; font-weight: 600; margin: 18px 0 6px; }
.pr__badge { margin-left: 1px; font-size: 11px; font-weight: 700; color: #2a7de1; }
.pr__info { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: #c9d1d9; color: #fff; font-size: 12px; font-weight: 700; cursor: help; }
.pr__title-actions { margin-left: auto; }
.pr__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.pr__search { display: flex; align-items: center; gap: 8px; color: #8a96a3; border-bottom: 1px solid #dfe3e8; padding: 4px 2px; min-width: 260px; }
.pr__search input { border: none; outline: none; font-size: 14px; flex: 1; background: transparent; }
.pr__selection { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 13px; color: #44525f; }
.pr__date { display: flex; align-items: center; gap: 6px; }
.pr__scroll { overflow-x: auto; background: #fff; border: 1px solid #eceff2; border-radius: 6px; }
.pr__table { width: 100%; border-collapse: collapse; background: #fff; }
.pr__table th { text-align: left; font-size: 12px; color: #8a96a3; font-weight: 400; padding: 10px 8px; border-bottom: 1px solid #eceff2; white-space: nowrap; vertical-align: bottom; }
.pr__table td { padding: 12px 8px; border-bottom: 1px solid #f1f3f5; vertical-align: middle; }
.pr__table tr.is-created td { background: #fbfcfd; }
.pr__table tr.is-busy td { opacity: 0.55; }
.pr__c-check { width: 32px; }
.pr__c-type { min-width: 200px; }
.pr__c-tariff { white-space: nowrap; }
.pr__c-recipient { min-width: 170px; }
.pr__c-address { min-width: 200px; max-width: 280px; font-size: 13px; }
.pr__c-quality { width: 24px; text-align: center; font-size: 16px; }
.pr__c-icon { text-align: center; width: 54px; }
.pr__recipient { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; }
.pr__select { height: 32px; border: none; border-bottom: 1px solid #dfe3e8; background: transparent; font-size: 14px; max-width: 210px; }
.pr__num { width: 82px; height: 34px; border: 1px solid #dfe3e8; border-radius: 4px; padding: 0 8px; font-size: 14px; }
.pr__num:disabled { background: #fafbfc; color: #8a96a3; }
.pr__icon-btn { background: none; border: none; cursor: pointer; padding: 2px; color: #5a6b7b; display: inline-flex; }
.pr__icon-btn:disabled { cursor: default; }
.pr__green { color: #27a35a; }
.pr__orange { color: #e39a2d; }
.pr__gear { color: #6b7c8c; }
.pr__red { color: #d64545; }
.pr__dim { color: #d5dbe1; }
.pr__ok { color: #27a35a; font-weight: 700; }
.pr__unsure { color: #5a6b7b; font-weight: 600; }
.pr__filled { color: #8a96a3; font-weight: 700; }
.pr__confirm { background: none; border: none; padding: 0; margin-top: 4px; color: #2a7de1; cursor: pointer; font-size: 12px; }
.pr__muted { color: #8a96a3; font-size: 12px; }
.pr__muted-dark { color: #44525f; }
.pr__empty { padding: 40px 0; text-align: center; color: #5a6b7b; }
.pr__link { color: #2a7de1; text-decoration: none; }
.pr__link:hover { text-decoration: underline; }
.pr__chip { display: inline-block; margin-top: 4px; padding: 1px 8px; border-radius: 999px; font-size: 11px; background: #eef1f4; color: #44525f; white-space: nowrap; }
.pr__chip--ok { background: #e3f5e8; color: #1c6b34; }
.pr__chip--warn { background: #fff1cf; color: #7a5600; }
.pr__chip--bad { background: #fde8e6; color: #9b2c2c; }
.pr__filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.pr__filters button { background: #fff; border: 1px solid #dfe3e8; border-radius: 999px; padding: 5px 12px; font-size: 13px; color: #44525f; cursor: pointer; }
.pr__filters button b { font-weight: 600; margin-left: 2px; }
.pr__filters button.is-active { background: #2a7de1; border-color: #2a7de1; color: #fff; }
.pr__search--wide { max-width: 320px; margin-bottom: 12px; }
.pr__settings { max-width: 620px; }
.pr__setting { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; border-bottom: 1px solid #eceff2; }
.pr__setting label { display: flex; align-items: center; gap: 10px; cursor: pointer; }
.pr__setting span { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.pr__settings .pr__muted { font-size: 13px; line-height: 1.5; margin: 0 0 8px; }
.pr__settings .pr__btn { margin-top: 10px; }
.pr__setting + .pr__muted { margin-top: 12px; }
.pr__chip--info { background: #e2effc; color: #0b4f8a; }
.pr__warn { color: #8a5a00; font-size: 12px; margin-left: 6px; }
.pr__warn--flat { margin-left: 0; }
.pr__details td { background: #f8fafc; padding-top: 6px; padding-bottom: 8px; }
.pr__details--error td { background: #fdf2f2; color: #9b2c2c; }
.pr__items { margin: 0; padding-left: 18px; font-size: 13px; }
.pr__btn { display: inline-flex; align-items: center; height: 34px; padding: 0 14px; border: 1px solid #c8d0d8; border-radius: 4px; background: #fff; font-size: 13px; cursor: pointer; color: #1f2933; text-decoration: none; }
.pr__btn:disabled { opacity: 0.5; cursor: default; }
.pr__btn--primary { background: #2a7de1; border-color: #2a7de1; color: #fff; text-transform: uppercase; font-weight: 600; letter-spacing: 0.02em; height: 38px; padding: 0 20px; }
.pr__btn--danger { color: #b42318; border-color: #f1b5ae; }
.pr__batch { background: #fff; border: 1px solid #e7e7e7; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; }
.pr__batch-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.pr__batch-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 8px 0; color: #44525f; }
.pr__batch-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.pr__orders { margin: 6px 0; padding-left: 18px; }
.pr__orders li { margin-bottom: 3px; }
.pr input[type='date'] { height: 32px; border: 1px solid #d5dbe1; border-radius: 4px; padding: 0 8px; }
.pr__pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 14px; }
</style>
