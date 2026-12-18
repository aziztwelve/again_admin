<template>
  <div class="container mx-auto p-6 space-y-6">
    <BackButton title="Назад"/>

    <div v-if="loading" class="flex items-center justify-center py-12">
      <Loader class="h-8 w-8 animate-spin"/>
    </div>

    <template v-else-if="isNew || envelope">
      <Card>
        <CardHeader class="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle class="text-2xl">{{ isNew ? 'Новый конверт' : envelope?.name }}</CardTitle>
            <CardDescription v-if="envelope" class="mt-1">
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

          <div class="flex justify-end gap-2">
            <Button v-if="envelope" type="button" variant="outline" class="text-red-600" :disabled="saving" @click="remove">
              Удалить конверт
            </Button>
            <Button :disabled="saving" @click="save">
              <Loader v-if="saving" class="h-4 w-4 animate-spin mr-2"/>
              {{ isNew ? 'Создать конверт' : 'Сохранить' }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <RedEnvelopeGiftsEditor
          :gifts="gifts"
          :envelope-texts="envelopeTexts"
          :max-gifts="MAX_GIFTS"
          @add="addGift"
          @remove="removeGift"
      />

      <template v-if="envelope">
        <RedEnvelopeRaffle :envelope-id="envelope.id" :ends-at="envelope.ends_at"/>
        <RedEnvelopeIssues :envelope-id="envelope.id"/>
      </template>
    </template>

    <div v-else class="text-center py-12">
      <p class="text-red-500">Конверт не найден</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed, onMounted, reactive, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {Loader} from 'lucide-vue-next'
import BackButton from '@/components/BackButton.vue'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import {Textarea} from '@/components/ui/textarea'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {RedEnvelope, RedEnvelopeForm, RedEnvelopeGift, RedEnvelopeGiftForm, RedEnvelopePayload} from '@/features/red-envelope/types'
import RedEnvelopeGiftsEditor from './RedEnvelopeGiftsEditor.vue'
import RedEnvelopeIssues from './RedEnvelopeIssues.vue'
import RedEnvelopeRaffle from './RedEnvelopeRaffle.vue'

const MAX_GIFTS = 10

const route = useRoute()
const router = useRouter()
const {getEnvelope, createEnvelope, updateEnvelope, deleteEnvelope} = useRedEnvelopes()

// Маршрут «Новый конверт» параметра id не имеет.
const isNew = computed(() => route.name === 'red-envelopes-create' || !route.params.id)
const envelope = ref<RedEnvelope | null>(null)
const gifts = ref<RedEnvelopeGiftForm[]>([])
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

let giftCounter = 0
const newKey = () => `gift-${++giftCounter}`

const envelopeTexts = computed(() => ({
  email_link_url: form.email_link_url,
  email_button_label: form.email_button_label,
  email_prize_text: form.email_prize_text,
  email_footnote: form.email_footnote,
}))

const toGiftForm = (gift: RedEnvelopeGift): RedEnvelopeGiftForm => ({
  key: newKey(),
  id: gift.id,
  promo_code_id: gift.promo_code_id,
  promo_code: gift.promo_code,
  weight: gift.weight,
  drop_limit: gift.drop_limit,
  drops_count: gift.drops_count,
  email_subject: gift.email_subject ?? '',
  email_preheader: gift.email_preheader ?? '',
  email_intro: gift.email_intro ?? '',
  email_body: gift.email_body ?? '',
  email_signoff: gift.email_signoff ?? '',
  email_image: gift.email_image ?? '',
})

function addGift() {
  if (gifts.value.length >= MAX_GIFTS) return
  gifts.value.push({
    key: newKey(), promo_code_id: null, promo_code: null, weight: 1, drop_limit: null, drops_count: 0,
    email_subject: '', email_preheader: '', email_intro: '{name}, спасибо за заказ!', email_body: '', email_signoff: '', email_image: '',
  })
}

function removeGift(index: number) {
  const gift = gifts.value[index]
  if (gift?.drops_count > 0 && !window.confirm(`Подарок уже выдавали (${gift.drops_count}). Выданные сертификаты клиентов останутся, но подарок выбывает из конверта. Убрать?`)) return
  gifts.value.splice(index, 1)
}

function fill(source: RedEnvelope) {
  envelope.value = source
  gifts.value = source.gifts.map(toGiftForm)
  Object.assign(form, {
    name: source.name, description: source.description, starts_at: source.starts_at, ends_at: source.ends_at,
    paid_grace_minutes: source.paid_grace_minutes, is_active: source.is_active, min_order_amount: source.min_order_amount,
    email_link_url: source.email_link_url, email_button_label: source.email_button_label,
    email_prize_text: source.email_prize_text, email_footnote: source.email_footnote,
  })
}

function buildPayload(): RedEnvelopePayload | null {
  const incomplete = gifts.value.findIndex(gift => !gift.promo_code_id)
  if (incomplete !== -1) {
    window.alert(`У подарка №${incomplete + 1} не выбран промокод.`)
    return null
  }

  return {
    ...form,
    gifts: gifts.value.map(gift => ({
      promo_code_id: gift.promo_code_id as number,
      weight: Number(gift.weight) || 1,
      drop_limit: gift.drop_limit ? Number(gift.drop_limit) : null,
      email_subject: gift.email_subject,
      email_preheader: gift.email_preheader,
      email_intro: gift.email_intro,
      email_body: gift.email_body,
      email_signoff: gift.email_signoff,
      email_image: gift.email_image,
    })),
  }
}

async function save() {
  const payload = buildPayload()
  if (!payload) return

  saving.value = true
  if (isNew.value) {
    const created = await createEnvelope(payload)
    saving.value = false
    if (created) await router.replace(`/red-envelopes/${created.id}`)
    return
  }

  if (!envelope.value) return
  const updated = await updateEnvelope(envelope.value.id, payload)
  if (updated) fill(updated)
  saving.value = false
}

async function remove() {
  if (!envelope.value) return
  if (!window.confirm(`Удалить конверт «${envelope.value.name}»? Уже выданные клиентам сертификаты останутся.`)) return
  saving.value = true
  const done = await deleteEnvelope(envelope.value.id)
  saving.value = false
  if (done) await router.replace('/red-envelopes/list')
}

async function load() {
  loading.value = true
  if (isNew.value) {
    envelope.value = null
    Object.assign(form, {
      name: '', description: null, starts_at: null, ends_at: null, paid_grace_minutes: 60, is_active: false, min_order_amount: '',
      email_link_url: null, email_button_label: 'Выбрать бельё', email_prize_text: null, email_footnote: null,
    })
    gifts.value = []
    loading.value = false
    return
  }
  const data = await getEnvelope(Number(route.params.id))
  if (data) fill(data)
  loading.value = false
}

onMounted(load)
watch(() => route.fullPath, load)
</script>
