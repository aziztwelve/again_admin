<template>
  <Card>
    <CardHeader>
      <CardTitle>Подарки конверта</CardTitle>
      <CardDescription>
        Общие промокоды (до {{ maxGifts }}). Вес — доля выпадения: чем он больше, тем чаще выпадает подарок. Потолок — сколько раз
        подарок можно выдать всего (пусто — без ограничения). Тексты письма у каждого подарка свои; в тексте работают подстановки
        <code>{name}</code>, <code>{code}</code> и <code>{amount}</code>.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      <div v-for="(gift, index) in gifts" :key="gift.key" class="rounded-lg border p-4 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 space-y-1">
            <Label>Промокод</Label>
            <div v-if="gift.promo_code" class="flex items-center gap-2">
              <span class="font-mono font-medium">{{ gift.promo_code.code }}</span>
              <span class="text-sm text-gray-500">{{ promoAmount(gift.promo_code) }}</span>
              <Button type="button" variant="ghost" size="sm" @click="clearPromo(gift)">Выбрать другой</Button>
            </div>
            <div v-else class="relative">
              <input
                  v-model="searches[gift.key]"
                  type="text"
                  placeholder="Начните вводить код промокода"
                  class="border rounded-md px-3 py-2 w-full text-sm"
                  @input="onSearch(gift)"
              >
              <div v-if="(results[gift.key] ?? []).length" class="absolute z-10 mt-1 w-full rounded-md border bg-white shadow">
                <button
                    v-for="promo in results[gift.key]"
                    :key="promo.id"
                    type="button"
                    class="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50"
                    @click="pickPromo(gift, promo)"
                >
                  <span class="font-mono">{{ promo.code }}</span>
                  <span class="text-gray-500">{{ promoAmount(promo) }}</span>
                </button>
              </div>
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" class="text-red-600" @click="emit('remove', index)">Убрать</Button>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div class="space-y-1">
            <Label :for="`weight-${gift.key}`">Вес</Label>
            <Input :id="`weight-${gift.key}`" v-model.number="gift.weight" type="number" min="1" max="65000"/>
            <p class="text-xs text-gray-500">Доля: {{ share(gift) }}%</p>
          </div>
          <div class="space-y-1">
            <Label :for="`limit-${gift.key}`">Потолок выдач</Label>
            <Input :id="`limit-${gift.key}`" v-model.number="gift.drop_limit" type="number" min="1" placeholder="Без ограничения"/>
          </div>
          <div class="space-y-1">
            <Label>Выдано</Label>
            <p class="py-2 text-sm">{{ gift.drops_count }}</p>
          </div>
          <div class="space-y-1">
            <Label :for="`image-${gift.key}`">Картинка сертификата</Label>
            <select :id="`image-${gift.key}`" v-model="gift.email_image" class="border rounded-md px-2 py-2 w-full text-sm">
              <option value="">Без картинки</option>
              <option v-for="preset in presets" :key="preset.value" :value="preset.value">{{ preset.label }}</option>
              <option v-if="isCustomImage(gift.email_image)" :value="gift.email_image">Своя: {{ shortName(gift.email_image) }}</option>
            </select>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <img v-if="gift.email_image" :src="imageSrc(gift.email_image)" alt="" class="h-16 rounded border">
          <label class="text-sm text-blue-600 hover:underline cursor-pointer">
            Загрузить свою картинку
            <input type="file" accept="image/jpeg,image/png" class="sr-only" @change="onUpload(gift, $event)">
          </label>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div class="space-y-1">
            <Label :for="`subject-${gift.key}`">Тема письма</Label>
            <Input :id="`subject-${gift.key}`" v-model="gift.email_subject"/>
          </div>
          <div class="space-y-1">
            <Label :for="`pre-${gift.key}`">Подзаголовок (виден в списке писем)</Label>
            <Input :id="`pre-${gift.key}`" v-model="gift.email_preheader"/>
          </div>
          <div class="space-y-1 md:col-span-2">
            <Label :for="`intro-${gift.key}`">Первый абзац</Label>
            <Textarea :id="`intro-${gift.key}`" v-model="gift.email_intro" rows="2"/>
          </div>
          <div class="space-y-1 md:col-span-2">
            <Label :for="`body-${gift.key}`">Текст после кода (каждая строка — отдельный абзац)</Label>
            <Textarea :id="`body-${gift.key}`" v-model="gift.email_body" rows="3"/>
          </div>
          <div class="space-y-1 md:col-span-2">
            <Label :for="`sign-${gift.key}`">Подпись</Label>
            <Input :id="`sign-${gift.key}`" v-model="gift.email_signoff"/>
          </div>
        </div>

        <div class="flex justify-end">
          <Button type="button" variant="outline" size="sm" :disabled="!gift.promo_code_id || previewing === gift.key" @click="openPreview(gift)">
            <Loader v-if="previewing === gift.key" class="h-4 w-4 animate-spin mr-2"/>
            Предпросмотр письма
          </Button>
        </div>
      </div>

      <p v-if="!gifts.length" class="text-sm text-amber-600">В конверте нет подарков: заказы будут участвовать в акции без сертификата.</p>

      <Button type="button" variant="outline" :disabled="gifts.length >= maxGifts" @click="emit('add')">
        Добавить подарок
      </Button>
    </CardContent>
  </Card>

  <Dialog v-model:open="previewOpen">
    <DialogContent class="max-w-3xl">
      <DialogHeader>
        <DialogTitle>Письмо: {{ preview?.subject }}</DialogTitle>
      </DialogHeader>
      <div class="flex items-center gap-4 text-sm">
        <label class="flex items-center gap-2">
          <input v-model="previewGuest" type="checkbox" @change="reopenPreview">
          Клиент без входа в личный кабинет
        </label>
        <label class="flex items-center gap-2">
          Имя
          <input v-model="previewName" type="text" class="border rounded px-2 py-1" @change="reopenPreview">
        </label>
      </div>
      <iframe v-if="preview" :srcdoc="preview.html" title="Предпросмотр письма" class="h-[60vh] w-full rounded border"/>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import {reactive, ref} from 'vue'
import {Loader} from 'lucide-vue-next'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Textarea} from '@/components/ui/textarea'
import {usePriceFormatter} from '@/composables/usePriceFormatter'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {LetterPreview, RedEnvelopeGiftForm, RedEnvelopePromoCode} from '@/features/red-envelope/types'

const props = defineProps<{
  /** Подарки формы: поля правятся на месте, добавление и удаление — через события. */
  gifts: RedEnvelopeGiftForm[]
  /** Тексты конверта, нужные предпросмотру письма. */
  envelopeTexts: { email_link_url: string | null; email_button_label: string | null; email_prize_text: string | null; email_footnote: string | null }
  maxGifts: number
}>()

const emit = defineEmits<{ (e: 'add'): void; (e: 'remove', index: number): void }>()

const {formatPrice} = usePriceFormatter()
const {searchPromoCodes, uploadEmailImage, previewLetter} = useRedEnvelopes()

// Картинки, которые лежат в public/img/email витрины.
const presets = [
  {value: 'red-envelope/certificate-500.jpg', label: 'Сертификат 500 ₽'},
  {value: 'red-envelope/certificate-1000.jpg', label: 'Сертификат 1 000 ₽'},
  {value: 'red-envelope/certificate-1500.jpg', label: 'Сертификат 1 500 ₽'},
  {value: 'red-envelope/certificate-3000.jpg', label: 'Сертификат 3 000 ₽'},
]

const searches = reactive<Record<string, string>>({})
const results = reactive<Record<string, RedEnvelopePromoCode[]>>({})
const timers: Record<string, ReturnType<typeof setTimeout>> = {}

const promoAmount = (promo: RedEnvelopePromoCode) =>
    promo.discount_type === 'percentage' ? `${Number(promo.discount_amount)}%` : formatPrice(promo.discount_amount)

const share = (gift: RedEnvelopeGiftForm) => {
  const total = props.gifts.reduce((sum, item) => sum + (Number(item.weight) || 0), 0)
  return total > 0 ? Math.round(((Number(gift.weight) || 0) / total) * 1000) / 10 : 0
}

function onSearch(gift: RedEnvelopeGiftForm) {
  clearTimeout(timers[gift.key])
  const query = (searches[gift.key] ?? '').trim()
  if (query.length < 2) {
    results[gift.key] = []
    return
  }
  timers[gift.key] = setTimeout(async () => {
    results[gift.key] = await searchPromoCodes(query)
  }, 250)
}

function pickPromo(gift: RedEnvelopeGiftForm, promo: RedEnvelopePromoCode) {
  if (props.gifts.some(item => item.promo_code_id === promo.id)) {
    window.alert('Этот промокод уже добавлен в конверт.')
    return
  }
  gift.promo_code_id = promo.id
  gift.promo_code = promo
  results[gift.key] = []
  searches[gift.key] = ''
}

function clearPromo(gift: RedEnvelopeGiftForm) {
  gift.promo_code_id = null
  gift.promo_code = null
}

const isCustomImage = (value: string) => !!value && !presets.some(preset => preset.value === value)
const shortName = (value: string) => value.split('/').pop() ?? value

// Те же правила, что в письме: имя файла из public/img/email, загруженная картинка (storage/...) или ссылка.
const imageSrc = (value: string) => {
  if (value.startsWith('http://') || value.startsWith('https://')) return value
  if (value.startsWith('storage/')) return `${window.location.origin}/${value}`
  return `${window.location.origin}/img/email/${value}`
}

async function onUpload(gift: RedEnvelopeGiftForm, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const uploaded = await uploadEmailImage(file)
  if (uploaded) gift.email_image = uploaded.path
  input.value = ''
}

// ── предпросмотр письма
const previewOpen = ref(false)
const preview = ref<LetterPreview | null>(null)
const previewing = ref<string | null>(null)
const previewGuest = ref(false)
const previewName = ref('Анна')
let previewGift: RedEnvelopeGiftForm | null = null

async function loadPreview(gift: RedEnvelopeGiftForm) {
  previewing.value = gift.key
  const letter = await previewLetter({
    promo_code_id: gift.promo_code_id,
    name: previewName.value,
    guest: previewGuest.value,
    ...props.envelopeTexts,
    email_subject: gift.email_subject,
    email_preheader: gift.email_preheader,
    email_intro: gift.email_intro,
    email_body: gift.email_body,
    email_signoff: gift.email_signoff,
    email_image: gift.email_image,
  })
  previewing.value = null
  return letter ?? null
}

async function openPreview(gift: RedEnvelopeGiftForm) {
  previewGift = gift
  const letter = await loadPreview(gift)
  if (letter) {
    preview.value = letter
    previewOpen.value = true
  }
}

async function reopenPreview() {
  if (!previewGift) return
  const letter = await loadPreview(previewGift)
  if (letter) preview.value = letter
}
</script>
