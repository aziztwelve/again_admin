<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold">Красный конверт</h1>
      <RouterLink to="/red-envelopes/new">
        <Button>Создать конверт</Button>
      </RouterLink>
    </div>
    <p class="text-sm text-gray-500 max-w-3xl">
      За оплаченный заказ от суммы «от» клиент получает случайный подарок конверта (общий промокод на следующую покупку)
      и письмо на почту из заказа. Откройте конверт, чтобы изменить период, сумму и тексты, или посмотреть журнал выдач.
    </p>

    <div v-if="loading" class="flex items-center justify-center py-12">
      <Loader class="h-8 w-8 animate-spin"/>
    </div>

    <Table v-else>
      <TableHeader>
        <TableRow>
          <TableHead>Название</TableHead>
          <TableHead>Период</TableHead>
          <TableHead>Заказ от</TableHead>
          <TableHead>Подарки</TableHead>
          <TableHead>Выдано</TableHead>
          <TableHead>Активен</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="envelope in envelopes" :key="envelope.id">
          <TableCell>
            <RouterLink :to="`/red-envelopes/${envelope.id}`" class="font-medium text-blue-600 hover:underline">
              {{ envelope.name }}
            </RouterLink>
          </TableCell>
          <TableCell class="whitespace-nowrap">{{ period(envelope) }}</TableCell>
          <TableCell class="whitespace-nowrap">{{ formatPrice(envelope.min_order_amount) }}</TableCell>
          <TableCell>
            <div v-for="gift in envelope.gifts" :key="gift.id" class="text-sm whitespace-nowrap">
              <span class="font-mono">{{ gift.promo_code?.code ?? '—' }}</span>
              <span class="text-gray-500"> · {{ gift.share_percent }}%</span>
              <Badge v-if="gift.exhausted" variant="destructive" class="ml-1">исчерпан</Badge>
            </div>
            <span v-if="!envelope.gifts.length" class="text-sm text-amber-600">нет подарков</span>
          </TableCell>
          <TableCell class="text-sm whitespace-nowrap">
            {{ envelope.issued_count ?? 0 }}
            <span v-if="envelope.no_gift_count" class="text-amber-600"> · без подарка {{ envelope.no_gift_count }}</span>
            <span v-if="envelope.revoked_count" class="text-gray-500"> · отозвано {{ envelope.revoked_count }}</span>
          </TableCell>
          <TableCell>
            <Switch :model-value="envelope.is_active" :disabled="toggling === envelope.id" @update:model-value="toggle(envelope)"/>
          </TableCell>
        </TableRow>
        <TableRow v-if="!envelopes.length">
          <TableCell colspan="6" class="text-center text-gray-500 py-8">Конвертов пока нет</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</template>

<script setup lang="ts">
import {onMounted, ref} from 'vue'
import {Loader} from 'lucide-vue-next'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Switch} from '@/components/ui/switch'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {usePriceFormatter} from '@/composables/usePriceFormatter'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {RedEnvelope} from '@/features/red-envelope/types'

const {formatPrice} = usePriceFormatter()
const {getEnvelopes, toggleActive} = useRedEnvelopes()

const envelopes = ref<RedEnvelope[]>([])
const loading = ref(true)
const toggling = ref<number | null>(null)

const day = (value: string | null) => {
  if (!value) return '…'
  const [date] = value.split('T')
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}

const period = (envelope: RedEnvelope) => `${day(envelope.starts_at)} – ${day(envelope.ends_at)}`

async function load() {
  loading.value = true
  const response = await getEnvelopes({per_page: 100})
  envelopes.value = response?.data ?? []
  loading.value = false
}

async function toggle(envelope: RedEnvelope) {
  toggling.value = envelope.id
  const updated = await toggleActive(envelope.id)
  if (updated) {
    envelopes.value = envelopes.value.map(e => (e.id === updated.id ? {...e, ...updated} : e))
  }
  toggling.value = null
}

onMounted(load)
</script>
