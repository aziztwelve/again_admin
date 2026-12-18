<template>
  <Card>
    <CardHeader class="flex flex-row items-center justify-between space-y-0">
      <CardTitle>Журнал выдач</CardTitle>
      <select v-model="status" class="border rounded-md px-2 py-1 text-sm" @change="reload">
        <option value="">Все</option>
        <option value="issued">Выдан подарок</option>
        <option value="no_gift">Без подарка</option>
        <option value="revoked">Отозван</option>
      </select>
    </CardHeader>
    <CardContent>
      <div v-if="loading" class="flex justify-center py-8">
        <Loader class="h-6 w-6 animate-spin"/>
      </div>
      <Table v-else>
        <TableHeader>
          <TableRow>
            <TableHead>Дата</TableHead>
            <TableHead>Заказ</TableHead>
            <TableHead>Клиент</TableHead>
            <TableHead>Почта письма</TableHead>
            <TableHead>Подарок</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead>Письмо</TableHead>
            <TableHead>Использован</TableHead>
            <TableHead>Действия</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="issue in issues" :key="issue.id">
            <TableCell class="whitespace-nowrap text-sm">{{ dateTime(issue.issued_at) }}</TableCell>
            <TableCell class="whitespace-nowrap">
              <RouterLink :to="`/order/${issue.order_id}`" class="text-blue-600 hover:underline">№{{ issue.order_number }}</RouterLink>
              <div class="text-xs text-gray-500">{{ formatPrice(issue.order_amount ?? 0) }}</div>
            </TableCell>
            <TableCell class="text-sm">
              <RouterLink v-if="issue.client_id" :to="`/clients/${issue.client_id}`" class="text-blue-600 hover:underline">
                {{ issue.client_name || issue.client_email || `#${issue.client_id}` }}
              </RouterLink>
              <span v-else>—</span>
            </TableCell>
            <TableCell class="text-sm">{{ issue.email || '—' }}</TableCell>
            <TableCell class="text-sm whitespace-nowrap">
              <span v-if="issue.promo_code" class="font-mono">{{ issue.promo_code }}</span>
              <span v-else class="text-gray-400">—</span>
              <div v-if="issue.note" class="text-xs text-amber-600">{{ issue.note }}</div>
              <div v-if="issue.needs_review" class="text-xs text-red-600">Нужно решение: {{ issue.review_note }}</div>
              <div v-if="issue.revoke_reason" class="text-xs text-gray-500">{{ issue.revoke_reason }}</div>
            </TableCell>
            <TableCell><Badge :variant="statusVariant(issue.status)">{{ statusLabel(issue.status) }}</Badge></TableCell>
            <TableCell class="text-sm">{{ emailLabel(issue.email_status) }}</TableCell>
            <TableCell class="text-sm">{{ issue.used ? 'Да' : 'Нет' }}</TableCell>
            <TableCell class="whitespace-nowrap">
              <template v-if="issue.status === 'issued'">
                <Button v-if="!issue.keep" variant="outline" size="sm" class="mr-1" :disabled="busy === issue.id" @click="decide(issue, 'keep')">Оставить</Button>
                <span v-else class="mr-1 text-xs text-gray-500">оставлен</span>
                <Button variant="outline" size="sm" class="text-red-600" :disabled="busy === issue.id" @click="decide(issue, 'revoke')">Отозвать</Button>
              </template>
            </TableCell>
          </TableRow>
          <TableRow v-if="!issues.length">
            <TableCell colspan="9" class="text-center text-gray-500 py-6">Выдач пока нет</TableCell>
          </TableRow>
        </TableBody>
      </Table>

      <div v-if="lastPage > 1" class="flex items-center justify-end gap-2 pt-4">
        <Button variant="outline" size="sm" :disabled="page <= 1" @click="go(page - 1)">Назад</Button>
        <span class="text-sm text-gray-500">{{ page }} / {{ lastPage }}</span>
        <Button variant="outline" size="sm" :disabled="page >= lastPage" @click="go(page + 1)">Вперёд</Button>
      </div>
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import {Loader} from 'lucide-vue-next'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {usePriceFormatter} from '@/composables/usePriceFormatter'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {RedEnvelopeIssue, RedEnvelopeIssueStatus} from '@/features/red-envelope/types'

const props = defineProps<{ envelopeId: number | string }>()

const {formatPrice} = usePriceFormatter()
const {getIssues, revokeIssue, keepIssue} = useRedEnvelopes()
const busy = ref<number | null>(null)

const issues = ref<RedEnvelopeIssue[]>([])
const loading = ref(true)
const status = ref('')
const page = ref(1)
const total = ref(0)
const perPage = ref(20)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / perPage.value)))

const statusLabel = (value: RedEnvelopeIssueStatus) => ({issued: 'Выдан', no_gift: 'Без подарка', revoked: 'Отозван'}[value] ?? value)
const statusVariant = (value: RedEnvelopeIssueStatus) => (value === 'issued' ? 'default' : value === 'no_gift' ? 'secondary' : 'destructive')
const emailLabel = (value: string | null) => ({queued: 'В очереди', sent: 'Отправлено', failed: 'Ошибка', skipped: 'Пропущено'}[value ?? ''] ?? '—')

const dateTime = (value: string | null) => {
  if (!value) return '—'
  const [date, time = ''] = value.split('T')
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y} ${time.slice(0, 5)}`
}

async function load() {
  loading.value = true
  const response = await getIssues(props.envelopeId, {page: page.value, per_page: perPage.value, status: status.value || undefined})
  issues.value = response?.data ?? []
  total.value = response?.meta.total ?? 0
  loading.value = false
}

async function decide(issue: RedEnvelopeIssue, action: 'keep' | 'revoke') {
  if (action === 'revoke' && !window.confirm(`Отозвать сертификат ${issue.promo_code ?? ''} по заказу №${issue.order_number}? Клиент потеряет код, если он ещё не потрачен.`)) return
  busy.value = issue.id
  const result = action === 'keep' ? await keepIssue(issue.id) : await revokeIssue(issue.id)
  busy.value = null
  if (result) await load()
}

function reload() {
  page.value = 1
  load()
}

function go(next: number) {
  page.value = next
  load()
}

onMounted(load)
</script>
