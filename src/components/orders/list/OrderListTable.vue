<template>
  <div>
    <!--
      :key пересоздаёт таблицу, когда подгружаются опции селект-фильтров
      (менеджеры, способы доставки). DynamicsDataTable капчурит `columns`
      один раз при маунте (`let columns = props.columns`), поэтому без
      remount-а после async-загрузки опций в дропдаунах фильтров остаётся
      пусто.
    -->
    <DynamicsDataTable
        :key="`orders-${managerOptions.length}-${deliveryMethodOptions.length}`"
        :data="items"
        :columns="columns"
        :custom-actions="true"
        :show-print-button="true"
        :pagination="pagination"
        :always-show-pagination="true"
        :loading="loading"
    >
      <template #actions="{row}">
        <IconButtons
            :buttons="[
              {
                type: 'edit',
                onClick: () => handlerEdit(row.original)
              },
              ...(canDeleteOrders ? [{
                type: 'delete',
                onClick: () => handleDeleted(row.original)
              }] : []),
             ]"
        />

      </template>
    </DynamicsDataTable>

    <div
        v-if="selectedCount"
        class="mt-3 inline-flex items-center gap-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900"
    >
      <span>Выбрано заказов: <strong>{{ selectedCount }}</strong></span>
      <span class="h-4 w-px bg-blue-200" aria-hidden="true"></span>
      <span>На сумму: <strong>{{ formatPrice(selectedTotal) }}</strong></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import {h, computed, ref} from "vue";
import {Check, X} from "lucide-vue-next";
import DynamicsDataTable from "@/components/dynamics/DataTable/Index.vue";
import {RouterLink, useRouter} from "vue-router";
import IconButtons from "@/components/dynamics/IconButtons.vue";
import ColumnHeaderFilter from "@/components/dynamics/DataTable/ColumnHeaderFilter.vue";
import Order from "@/models/order/Order";
import {useOrderFunctions} from "@/composables/useOrderFunctions";
import usePermission from "@/composables/usePermission";
import {PermissionsData} from "@/constants/PermissionsData";
import {useDateFormat} from "@/composables/useDateFormat";
import {useStatusFunctions} from "@/composables/useStatusFunctions";
import {PaginationMeta} from "@/types/Types";
import {useSelectableColumn} from "@/composables/useSelectableColumn";
import {usePriceFormatter} from "@/composables/usePriceFormatter";
import {Checkbox} from "@/components/ui/checkbox";


interface FilterOption {
  value: number | string;
  label: string;
  /** Коды способов доставки службы (только у службы доставки): по ним подписывается столбец «Доставка». */
  codes?: string[];
}

interface Props {
  items: Order[];
  loading?: boolean;
  pagination: PaginationMeta;
  /** Общий объект searchParams из OrdersList — пишем в него из фильтров-заголовков. */
  filter: Record<string, any>;
  managerOptions?: FilterOption[];
  deliveryMethodOptions?: FilterOption[];
}

const props = withDefaults(defineProps<Props>(), {
  managerOptions: () => [],
  deliveryMethodOptions: () => [],
});

const emits = defineEmits(["deleted", "updated", "filter"]);

const router = useRouter();
const {formatDateToRussian, formatDateTimeNumeric} = useDateFormat()

const handlerEdit = (row: Order) => {
  router.push(`/order/${row.id}`)
}


const {getStatus, getStatuses} = useStatusFunctions()
const {formatPrice} = usePriceFormatter()
const {indexColumn} = useSelectableColumn(props.pagination)

// Храним сами заказы, чтобы галочки могли сохраняться между выдачами.
// В итог попадают только строки, видимые при текущем фильтре.
const selectedOrders = ref<Map<number, Order>>(new Map())
const visibleSelectedOrders = computed(() => props.items.filter(isOrderSelected))
const selectedCount = computed(() => visibleSelectedOrders.value.length)

const selectedTotal = computed(() => {
  return visibleSelectedOrders.value
      .reduce((sum, order) => sum + Number(order.total_amount ?? order.final_amount ?? 0), 0)
})

const isOrderSelected = (order: Order) => order.id !== undefined && selectedOrders.value.has(order.id)

const setOrderSelected = (order: Order, selected: boolean) => {
  if (order.id === undefined) return

  const next = new Map(selectedOrders.value)
  selected ? next.set(order.id, order) : next.delete(order.id)
  selectedOrders.value = next
}

const selectColumn = {
  id: 'select',
  header: ({table}: any) => {
    const pageOrders = table.getRowModel().rows
        .map((row: any) => row.original as Order)
        .filter((order: Order) => order.id !== undefined)
    const selectedOnPage = pageOrders.filter(isOrderSelected).length

    return h(Checkbox, {
      modelValue: (pageOrders.length > 0 && selectedOnPage === pageOrders.length) || (selectedOnPage > 0 && 'indeterminate'),
      'onUpdate:modelValue': (value: boolean) => pageOrders.forEach((order: Order) => setOrderSelected(order, !!value)),
      ariaLabel: 'Выбрать все заказы на странице',
    })
  },
  cell: ({row}: any) => h(Checkbox, {
    modelValue: isOrderSelected(row.original),
    'onUpdate:modelValue': (value: boolean) => setOrderSelected(row.original, !!value),
    ariaLabel: 'Выбрать заказ',
  }),
  enableSorting: false,
  enableHiding: false,
}

const onFilterApply = () => emits('filter');

/**
 * Хелпер для рендера заголовка с фильтром-кнопкой.
 *   label  — текст заголовка столбца;
 *   column — конфиг виджета фильтра (тот же формат, что в DynamicsFilter).
 */
const headerWithFilter = (label: string, column: Record<string, any>) => {
  return () => h(ColumnHeaderFilter, {
    label,
    column,
    filter: props.filter,
    onApply: onFilterApply,
    onClear: onFilterApply,
  });
};


// «Менеджер»: добавляем псевдо-опцию «Без менеджера» поверх реального списка
// пользователей. Бэкенд понимает строковое 'null' как `WHERE assigned_user_id IS NULL`.
const managerFilterOptions = computed<FilterOption[]>(() => [
  {value: 'null', label: '— без менеджера —'},
  ...props.managerOptions,
]);

const columns = computed(() => [
  selectColumn,
  indexColumn,

  {
    accessorKey: 'id',
    header: headerWithFilter('Номер заказа', {
      type: 'text',
      field: 'order_number',
      placeholder: 'Номер заказа',
    }),
    cell: ({row}: any) => {
      const id = row.original.id
      const num = row.original.order_number || id
      return h(
          RouterLink,
          {
            to: `/order/${id}`,
            class: 'text-blue-500 hover:underline',
          },
          {default: () => num}
      )
    },
  },
  {
    accessorKey: "created_at",
    header: headerWithFilter('Создан', {
      type: 'date_range',
      field: 'datePicker',
      placeholder: 'Период создания',
      // Inline-режим: календарь сразу видимый внутри outer-popover'а
      // ColumnHeaderFilter (см. /UI/date_range/Index.vue). Без этого
      // вложенный popover-триггер скрывал кнопку «Применить».
      inline: true,
    }),
    cell: ({row}: any) => formatDateTimeNumeric(row.original.created_at),
  },
  {
    accessorKey: "total_amount",
    header: headerWithFilter('Сумма', {
      type: 'number_range',
      field: 'amount',
      fieldFrom: 'min_amount',
      fieldTo: 'max_amount',
      placeholderFrom: 'от',
      placeholderTo: 'до',
    }),
  },
  {
    accessorKey: "address.recipient_full_name",
    // Узкий поиск по ФИО получателя — отдельный параметр `recipient_search`,
    // который на бэке (OrderFilterService::searchByRecipient) ищет ТОЛЬКО
    // по order_addresses.recipient_first_name/last_name/middle_name. Общий
    // `search` подмешивает имя/фамилию клиента из user_profiles, из-за чего
    // при «смагин» возвращался заказ Чеботаевой, оформленный клиентом Смагиным.
    header: headerWithFilter('ФИО получателя', {
      type: 'text',
      field: 'recipient_search',
      placeholder: 'Фамилия / имя / отчество',
    }),
    // СТРОГО из адреса доставки (order_addresses.recipient_*) — без fallback'а
    // на клиента, чтобы в столбце «ФИО получателя» никогда не появлялось
    // имя оформителя (например, клиент Смагин оформил заказ для Чеботаевой —
    // в столбце должна быть Чеботаева или прочерк, но никогда не Смагин).
    cell: ({row}: any) => {
      const a = row.original?.address || {}
      const fromAddress = [a.recipient_last_name, a.recipient_first_name, a.recipient_middle_name]
        .filter(Boolean).join(' ').trim()
      return fromAddress || '—'
    },
  },
  {
    accessorKey: "status",
    header: headerWithFilter('Статус', {
      type: 'multi_select',
      field: 'status',
      placeholder: 'Выберите статусы',
      options: getStatuses('order'),
      optionValue: 'value',
      optionLabel: 'label',
    }),
    cell: ({row}: any) => {
      const raw = row.original?.status ?? ''
      const value = String(raw).trim()
      const status = getStatus('order', value)

      return h(
          'span',
          {
            style: {backgroundColor: status?.color},
            class: 'px-2 py-1 rounded text-white whitespace-nowrap',
            title: status?.label,
            'aria-label': status?.label,
          },
          status?.label
      )
    },
  },

  {
    accessorKey: "payment_status",
    header: headerWithFilter('Оплата', {
      type: 'multi_select',
      field: 'payment_status',
      placeholder: 'Выберите статусы оплаты',
      options: getStatuses('payment'),
      optionValue: 'value',
      optionLabel: 'label',
    }),
    cell: ({row}: any) => {
      const status = getStatus('payment', row.original.payment_status)

      return h('span',
          {
            style: {backgroundColor: status?.color},
            class: `px-2 py-1 rounded text-white whitespace-nowrap`,
          },
          status?.label
      )
    },
  },

  {
    accessorKey: "delivery_method.name",
    // Подпись как в фильтре «Доставка»: служба, к которой относится код способа доставки заказа.
    // Способ вне списка служб показываем по его названию.
    cell: ({row}: any) => {
      const method = row.original?.delivery_method
      const service = props.deliveryMethodOptions.find((option) => method?.code && option.codes?.includes(method.code))
      return service?.label ?? method?.name ?? '—'
    },
    header: headerWithFilter('Доставка', {
      type: 'multi_select',
      field: 'delivery_service',
      placeholder: 'Способы доставки',
      options: props.deliveryMethodOptions,
      optionValue: 'value',
      optionLabel: 'label',
    }),
  },
  {
    accessorKey: "assigned_user",
    header: headerWithFilter('Ответственный', {
      type: 'select',
      field: 'assigned_user_id',
      placeholder: 'Выберите менеджера',
      options: managerFilterOptions.value,
      optionValue: 'value',
      optionLabel: 'label',
    }),
    cell: ({row}: any) => {
      const u = row.original?.assigned_user
      if (!u) return '—'
      const p = u.profile || {}
      const fullName = [p.first_name, p.last_name].filter(Boolean).join(' ').trim()
      return fullName || u.full_name || u.email || `#${u.id}`
    },
  },
  {
    accessorKey: "moysklad_order_uuid",
    header: "Выгрузка в МойСклад",
    cell: ({row}: any) => {
      const exported = Boolean(row.original?.moysklad_order_uuid)
      const syncedAt = row.original?.moysklad_synced_at

      return h('span', {
        class: exported
            ? 'inline-flex items-center gap-1 text-green-700 whitespace-nowrap'
            : 'inline-flex items-center gap-1 text-gray-500 whitespace-nowrap',
        title: exported && syncedAt ? `Выгружен: ${formatDateToRussian(syncedAt)}` : 'Заказ ещё не выгружен в МойСклад',
      }, [
        h(exported ? Check : X, {class: 'h-4 w-4'}),
        exported ? 'Выгружен' : 'Не выгружен',
      ])
    },
  },

]);


const {deleteOrder} = useOrderFunctions()

// Удаление заказов — отдельное право (по умолчанию только супер-админ); сервер проверяет его тоже.
const canDeleteOrders = usePermission().hasPermission(PermissionsData.ORDERS_DELETE, false)

const handleDeleted = async (order: Order) => {

  if (!order.id) return

  await deleteOrder(order.id)
  emits('deleted')

}

</script>

<style scoped></style>
