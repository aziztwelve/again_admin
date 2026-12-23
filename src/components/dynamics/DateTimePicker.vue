<template>
  <div class="space-y-1">
    <div class="flex items-center gap-2">
      <Popover v-model:open="open">
        <PopoverTrigger as-child>
          <Button
              :id="id"
              type="button"
              variant="outline"
              :disabled="disabled"
              :class="cn('min-w-0 flex-1 justify-start text-left font-normal', !day && 'text-muted-foreground')"
          >
            <CalendarIcon class="mr-2 h-4 w-4 shrink-0"/>
            <span class="truncate">{{ dayLabel }}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent class="w-auto p-0">
          <Calendar
              :model-value="calendarValue"
              initial-focus
              locale="ru-RU"
              @update:model-value="selectDay"
          />
          <div class="border-t p-2">
            <Button type="button" variant="ghost" size="sm" :disabled="!day" @click="clear">Сбросить</Button>
          </div>
        </PopoverContent>
      </Popover>

      <input
          type="text"
          inputmode="numeric"
          maxlength="5"
          placeholder="чч:мм"
          aria-label="Время, МСК"
          :value="time"
          :disabled="disabled || !day"
          class="h-9 w-[4.5rem] shrink-0 rounded-md border border-input bg-transparent px-2 text-center text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          @change="changeTime"
      />
    </div>
    <p class="text-xs text-gray-400">Время московское (UTC+3)</p>
  </div>
</template>

<script setup lang="ts">
/**
 * Дата и время по Москве. Значение — строка без пояса «2026-12-23T18:45:00» (см. lib/moscowDate.ts).
 * Компонент меняет значение только по действию пользователя: открытие формы не должно сбрасывать время.
 */
import {computed, ref} from 'vue'
import {parseDate, type DateValue} from '@internationalized/date'
import {CalendarIcon} from 'lucide-vue-next'
import {cn} from '@/lib/utils'
import {normalizeTime} from '@/lib/moscowDate'
import {Button} from '@/components/ui/button'
import {Calendar} from '@/components/ui/calendar'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'

const props = defineProps<{
  modelValue?: string | null
  id?: string
  placeholder?: string
  disabled?: boolean
  /** Поле окончания: по умолчанию 23:59, и 23:59 означает конец минуты (день включительно). */
  isEnd?: boolean
}>()

const emit = defineEmits<{ (e: 'update:modelValue', value: string | null): void }>()

const open = ref(false)

const parts = computed(() => String(props.modelValue ?? '').match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/))
const day = computed(() => parts.value?.[1] ?? '')
const time = computed(() => day.value ? (parts.value?.[2] ?? '00:00') : '')

const calendarValue = computed(() => (day.value ? parseDate(day.value) : undefined) as any)
const dayLabel = computed(() => day.value
    ? day.value.split('-').reverse().join('.')
    : (props.placeholder || 'Выберите дату'))

const update = (newDay: string, newTime: string) => {
  const seconds = props.isEnd && newTime === '23:59' ? '59' : '00'
  emit('update:modelValue', `${newDay}T${newTime}:${seconds}`)
}

const selectDay = (value: DateValue | undefined) => {
  // Повторный клик по выбранному дню календарь присылает как пустое значение: день остаётся.
  if (value) update(value.toString().slice(0, 10), time.value || (props.isEnd ? '23:59' : '00:00'))
  open.value = false
}

const changeTime = (event: Event) => {
  const input = event.target as HTMLInputElement
  const newTime = normalizeTime(input.value)
  if (newTime && newTime !== time.value) update(day.value, newTime)
  // Непонятный ввод возвращаем к прежнему времени.
  input.value = newTime ?? time.value
}

const clear = () => {
  emit('update:modelValue', null)
  open.value = false
}
</script>
