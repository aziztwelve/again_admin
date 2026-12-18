<template>
  <Card>
    <CardHeader>
      <CardTitle>Розыгрыш призов</CardTitle>
      <CardDescription>
        Участвуют оплаченные заказы акции, в том числе без сертификата; отменённые, возвращённые и отозванные не участвуют.
        Каждому заказу присваивается порядковый номер. Один покупатель получает не больше одного приза. Результат сохраняется
        вместе со списком участников; запись розыгрыша на видео остаётся за вами.
        <span v-if="endsAt && !finished" class="block mt-1 text-amber-600">Акция ещё идёт: участников станет больше, проводить розыгрыш лучше после её окончания.</span>
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      <div class="flex flex-wrap items-end gap-4">
        <div class="space-y-1">
          <Label for="winners">Победителей</Label>
          <Input id="winners" v-model.number="winners" type="number" min="1" max="10" class="w-28"/>
        </div>
        <div class="space-y-1">
          <Label for="reserves">Запасных</Label>
          <Input id="reserves" v-model.number="reserves" type="number" min="0" max="10" class="w-28"/>
        </div>
        <Button :disabled="drawing || !total" @click="runDraw">
          <Loader v-if="drawing" class="h-4 w-4 animate-spin mr-2"/>
          Провести розыгрыш
        </Button>
        <p class="text-sm text-gray-500">
          Участников: <strong>{{ total }}</strong>, разных покупателей: <strong>{{ uniqueBuyers }}</strong>
        </p>
      </div>

      <p v-if="error" class="text-sm text-red-600">{{ error }}</p>

      <div v-for="item in draws" :key="item.id" class="rounded-lg border p-4 space-y-2" :class="{ 'border-green-500': item.id === lastId }">
        <div class="flex items-center justify-between text-sm">
          <span class="font-medium">Розыгрыш от {{ dateTime(item.drawn_at) }}</span>
          <span class="text-gray-500">{{ item.drawn_by || '—' }} · участников {{ item.participants_count }}</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Место</TableHead>
              <TableHead>Номер участника</TableHead>
              <TableHead>Заказ</TableHead>
              <TableHead>Клиент</TableHead>
              <TableHead>Контакты</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="entry in item.result" :key="entry.issue_id">
              <TableCell>
                <Badge :variant="entry.place === 'winner' ? 'default' : 'secondary'">
                  {{ entry.place === 'winner' ? `Победитель ${entry.position}` : `Запасной ${entry.position}` }}
                </Badge>
              </TableCell>
              <TableCell class="font-mono">{{ entry.number }}</TableCell>
              <TableCell>
                <RouterLink :to="`/order/${entry.order_id}`" class="text-blue-600 hover:underline">№{{ entry.order_number ?? entry.order_id }}</RouterLink>
              </TableCell>
              <TableCell class="text-sm">
                <RouterLink v-if="entry.client_id" :to="`/clients/${entry.client_id}`" class="text-blue-600 hover:underline">
                  {{ entry.client_name || entry.client_email || `#${entry.client_id}` }}
                </RouterLink>
              </TableCell>
              <TableCell class="text-sm">{{ [entry.phone, entry.client_email].filter(Boolean).join(' · ') || '—' }}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <details class="text-sm">
        <summary class="cursor-pointer text-gray-600">Список участников с номерами</summary>
        <Table class="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead>№</TableHead>
              <TableHead>Заказ</TableHead>
              <TableHead>Клиент</TableHead>
              <TableHead>Сертификат</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="row in participants" :key="row.issue_id">
              <TableCell class="font-mono">{{ row.number }}</TableCell>
              <TableCell>
                <RouterLink :to="`/order/${row.order_id}`" class="text-blue-600 hover:underline">№{{ row.order_number }}</RouterLink>
              </TableCell>
              <TableCell>{{ row.client_name || row.client_email || '—' }}</TableCell>
              <TableCell class="font-mono">{{ row.promo_code || 'без сертификата' }}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <div v-if="lastPage > 1" class="flex items-center justify-end gap-2 pt-3">
          <Button variant="outline" size="sm" :disabled="page <= 1" @click="goTo(page - 1)">Назад</Button>
          <span class="text-gray-500">{{ page }} / {{ lastPage }}</span>
          <Button variant="outline" size="sm" :disabled="page >= lastPage" @click="goTo(page + 1)">Вперёд</Button>
        </div>
      </details>
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import {Loader} from 'lucide-vue-next'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {RaffleDraw, RaffleParticipant} from '@/features/red-envelope/types'

const props = defineProps<{ envelopeId: number; endsAt: string | null }>()

const {getParticipants, draw, getDraws} = useRedEnvelopes()

const winners = ref(2)
const reserves = ref(2)
const drawing = ref(false)
const error = ref('')
const participants = ref<RaffleParticipant[]>([])
const total = ref(0)
const uniqueBuyers = ref(0)
const page = ref(1)
const perPage = 50
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / perPage)))
const draws = ref<RaffleDraw[]>([])
const lastId = ref<number | null>(null)

// Дата окончания приходит как «2026-12-24T23:59:59» без пояса (московское время).
const finished = computed(() => {
  if (!props.endsAt) return false
  const end = new Date(props.endsAt)
  return !isNaN(end.getTime()) && end.getTime() < Date.now()
})

const dateTime = (value: string | null) => {
  if (!value) return '—'
  const [date, time = ''] = value.split('T')
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y} ${time.slice(0, 5)}`
}

async function loadParticipants() {
  const response = await getParticipants(props.envelopeId, {page: page.value, per_page: perPage})
  participants.value = response?.data ?? []
  total.value = response?.meta.total ?? 0
  uniqueBuyers.value = response?.meta.unique_buyers ?? 0
}

function goTo(next: number) {
  page.value = next
  loadParticipants()
}

async function runDraw() {
  error.value = ''
  const w = Number(winners.value) || 0
  const r = Number(reserves.value) || 0
  if (draws.value.length && !window.confirm('Розыгрыш по этому конверту уже проводился. Провести ещё один? Прежний останется в истории.')) return
  if (!window.confirm(`Провести розыгрыш: ${w} победителей и ${r} запасных среди ${total.value} участников? Результат сохранится.`)) return

  drawing.value = true
  try {
    const result = await draw(props.envelopeId, w, r)
    if (result) {
      draws.value = [result, ...draws.value]
      lastId.value = result.id
    }
  } catch (e: any) {
    error.value = e?.response?.data?.message || 'Не удалось провести розыгрыш'
  } finally {
    drawing.value = false
  }
}

onMounted(async () => {
  await loadParticipants()
  draws.value = (await getDraws(props.envelopeId)) ?? []
})
</script>
