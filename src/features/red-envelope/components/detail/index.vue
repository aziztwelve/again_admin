<template>
  <div class="container mx-auto p-6 space-y-6">
    <BackButton title="Назад"/>

    <div v-if="loading" class="flex items-center justify-center py-12">
      <Loader class="h-8 w-8 animate-spin"/>
    </div>

    <template v-else-if="envelope">
      <Card>
        <CardHeader class="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle class="text-2xl">{{ envelope.name }}</CardTitle>
            <CardDescription class="mt-1">
              Выдано: {{ envelope.issued_count ?? 0 }}
              <span v-if="envelope.no_gift_count"> · без подарка: {{ envelope.no_gift_count }}</span>
              <span v-if="envelope.revoked_count"> · отозвано: {{ envelope.revoked_count }}</span>
            </CardDescription>
          </div>
          <div class="flex items-center gap-2">
            <Label for="envelope-active">Активен</Label>
            <Switch id="envelope-active" v-model="form.is_active"/>
          </div>
        </CardHeader>

        <CardContent class="space-y-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="space-y-1 md:col-span-2">
              <Label for="name">Название</Label>
              <Input id="name" v-model="form.name"/>
            </div>
            <div class="space-y-1 md:col-span-2">
              <Label for="description">Описание</Label>
              <Textarea id="description" v-model="form.description" rows="2"/>
            </div>
            <div class="space-y-1">
              <Label for="starts_at">Начало (по Москве)</Label>
              <input id="starts_at" v-model="startsAt" type="datetime-local" class="border rounded-md px-3 py-2 w-full text-sm">
            </div>
            <div class="space-y-1">
              <Label for="ends_at">Окончание (включительно)</Label>
              <input id="ends_at" v-model="endsAt" type="datetime-local" class="border rounded-md px-3 py-2 w-full text-sm">
            </div>
            <div class="space-y-1">
              <Label for="min_order_amount">Сумма товаров в заказе от, ₽</Label>
              <Input id="min_order_amount" v-model="form.min_order_amount" type="number" min="1" step="0.01"/>
              <p class="text-xs text-gray-500">Товары после скидок, без доставки и подарочных позиций.</p>
            </div>
            <div class="space-y-1">
              <Label for="paid_grace_minutes">Запас на подтверждение оплаты, минут</Label>
              <Input id="paid_grace_minutes" v-model.number="form.paid_grace_minutes" type="number" min="0" max="1440"/>
              <p class="text-xs text-gray-500">Оплата, подтверждённая системой позже конца акции, но не позже этого запаса, ещё участвует.</p>
            </div>
          </div>

          <div class="border-t pt-4 space-y-4">
            <h3 class="text-sm font-semibold text-gray-700">Письмо</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="space-y-1">
                <Label for="email_link_url">Ссылка картинки и кнопки</Label>
                <Input id="email_link_url" v-model="form.email_link_url" placeholder="https://again8.ru/go/..."/>
              </div>
              <div class="space-y-1">
                <Label for="email_button_label">Подпись кнопки</Label>
                <Input id="email_button_label" v-model="form.email_button_label"/>
              </div>
              <div class="space-y-1 md:col-span-2">
                <Label for="email_prize_text">Абзац про розыгрыш (одинаковый во всех письмах)</Label>
                <Textarea id="email_prize_text" v-model="form.email_prize_text" rows="2"/>
              </div>
              <div class="space-y-1 md:col-span-2">
                <Label for="email_footnote">Мелкий текст внизу («again8.ru» в нём становится ссылкой на условия акций)</Label>
                <Textarea id="email_footnote" v-model="form.email_footnote" rows="3"/>
              </div>
            </div>
          </div>

          <div class="flex justify-end">
            <Button :disabled="saving" @click="save">
              <Loader v-if="saving" class="h-4 w-4 animate-spin mr-2"/>
              Сохранить
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Подарки</CardTitle>
          <CardDescription>
            Общие промокоды. Вес — доля выпадения: чем больше вес, тем чаще подарок. Потолок — сколько раз его можно выдать всего.
            Изменить набор подарков и тексты писем можно через API, форма редактирования подарков будет добавлена следующим шагом.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Промокод</TableHead>
                <TableHead>Скидка</TableHead>
                <TableHead>Срок</TableHead>
                <TableHead>Вес</TableHead>
                <TableHead>Доля</TableHead>
                <TableHead>Выдано / потолок</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="gift in envelope.gifts" :key="gift.id">
                <TableCell class="font-mono">{{ gift.promo_code?.code ?? '—' }}</TableCell>
                <TableCell class="whitespace-nowrap">{{ giftAmount(gift) }}</TableCell>
                <TableCell class="whitespace-nowrap text-sm">{{ giftPeriod(gift) }}</TableCell>
                <TableCell>{{ gift.weight }}</TableCell>
                <TableCell>{{ gift.share_percent }}%</TableCell>
                <TableCell>
                  {{ gift.drops_count }} / {{ gift.drop_limit ?? '∞' }}
                  <Badge v-if="gift.exhausted" variant="destructive" class="ml-1">исчерпан</Badge>
                </TableCell>
              </TableRow>
              <TableRow v-if="!envelope.gifts.length">
                <TableCell colspan="6" class="text-center text-amber-600 py-6">В конверте нет подарков: заказы будут участвовать без сертификата</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <RedEnvelopeIssues :envelope-id="envelope.id"/>
    </template>

    <div v-else class="text-center py-12">
      <p class="text-red-500">Конверт не найден</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed, onMounted, reactive, ref} from 'vue'
import {useRoute} from 'vue-router'
import {Loader} from 'lucide-vue-next'
import BackButton from '@/components/BackButton.vue'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {Textarea} from '@/components/ui/textarea'
import {usePriceFormatter} from '@/composables/usePriceFormatter'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {RedEnvelope, RedEnvelopeForm, RedEnvelopeGift} from '@/features/red-envelope/types'
import RedEnvelopeIssues from './RedEnvelopeIssues.vue'

const route = useRoute()
const {formatPrice} = usePriceFormatter()
const {getEnvelope, updateEnvelope} = useRedEnvelopes()

const envelope = ref<RedEnvelope | null>(null)
const loading = ref(true)
const saving = ref(false)

const form = reactive<RedEnvelopeForm>({
  name: '', description: null, starts_at: null, ends_at: null, paid_grace_minutes: 60, is_active: false,
  min_order_amount: '', email_link_url: null, email_button_label: null, email_prize_text: null, email_footnote: null,
})

// API отдаёт даты как «2026-12-21T00:00:00» без пояса (московское время); datetime-local работает с «…T00:00».
const toInput = (value: string | null) => (value ? value.slice(0, 16) : '')
const fromInput = (value: string) => (value ? `${value}:00` : null)
const startsAt = computed({get: () => toInput(form.starts_at), set: v => (form.starts_at = fromInput(v))})
const endsAt = computed({get: () => toInput(form.ends_at), set: v => (form.ends_at = fromInput(v))})

const day = (value?: string | null) => {
  if (!value) return '…'
  const [y, m, d] = value.split('T')[0].split('-')
  return `${d}.${m}.${y}`
}
const giftAmount = (gift: RedEnvelopeGift) =>
    gift.promo_code ? (gift.promo_code.discount_type === 'percentage' ? `${Number(gift.promo_code.discount_amount)}%` : formatPrice(gift.promo_code.discount_amount)) : '—'
const giftPeriod = (gift: RedEnvelopeGift) => `${day(gift.promo_code?.starts_at)} – ${day(gift.promo_code?.expires_at)}`

function fill(source: RedEnvelope) {
  envelope.value = source
  Object.assign(form, {
    name: source.name, description: source.description, starts_at: source.starts_at, ends_at: source.ends_at,
    paid_grace_minutes: source.paid_grace_minutes, is_active: source.is_active, min_order_amount: source.min_order_amount,
    email_link_url: source.email_link_url, email_button_label: source.email_button_label,
    email_prize_text: source.email_prize_text, email_footnote: source.email_footnote,
  })
}

async function save() {
  if (!envelope.value) return
  saving.value = true
  const updated = await updateEnvelope(envelope.value.id, {...form})
  if (updated) fill(updated)
  saving.value = false
}

onMounted(async () => {
  const data = await getEnvelope(Number(route.params.id))
  if (data) fill(data)
  loading.value = false
})
</script>
