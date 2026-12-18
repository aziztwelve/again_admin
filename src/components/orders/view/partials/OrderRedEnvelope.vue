<template>
  <div v-if="issues.length" class="space-y-3">
    <div
        v-for="issue in issues"
        :key="issue.id"
        class="rounded-lg border px-4 py-3"
        :class="issue.needs_review ? 'border-amber-300 bg-amber-50' : 'border-red-200 bg-red-50'"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1 text-sm" :class="issue.needs_review ? 'text-amber-900' : 'text-red-900'">
          <div class="font-semibold">Акция «Красный конверт»: {{ issue.envelope_name }}</div>

          <div v-if="issue.status === 'issued'">
            Выдан сертификат <span class="font-mono font-semibold">{{ issue.promo_code }}</span>
            <span v-if="issue.amount"> на {{ formatPrice(issue.amount) }}</span>
            <span v-if="issue.used"> · уже потрачен</span>
            <span v-else-if="issue.keep"> · оставлен менеджером</span>
          </div>
          <div v-else-if="issue.status === 'no_gift'">Заказ участвует в акции, но сертификаты закончились: клиенту нужно написать вручную.</div>
          <div v-else>Сертификат отозван<span v-if="issue.revoke_reason"> · {{ issue.revoke_reason }}</span></div>

          <div v-if="issue.needs_review" class="font-medium">
            Нужно решение: {{ issue.review_note }}. Если вернули товар ненадлежащего качества, сертификат сохраняется.
          </div>
          <div v-if="issue.note" class="text-xs opacity-80">{{ issue.note }}</div>
        </div>

        <div v-if="issue.status === 'issued' && !issue.used" class="flex gap-2">
          <Button v-if="!issue.keep" type="button" size="sm" variant="outline" :disabled="busy" @click="decide(issue, 'keep')">Оставить</Button>
          <Button type="button" size="sm" variant="outline" class="text-red-600" :disabled="busy" @click="decide(issue, 'revoke')">Отозвать сертификат</Button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {onMounted, ref, watch} from 'vue'
import {Button} from '@/components/ui/button'
import {usePriceFormatter} from '@/composables/usePriceFormatter'
import {useRedEnvelopes} from '@/features/red-envelope/composables/useRedEnvelopes'
import type {RedEnvelopeOrderIssue} from '@/features/red-envelope/types'

const props = defineProps<{ orderId: number | string }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const {formatPrice} = usePriceFormatter()
const {getIssuesForOrder, revokeIssue, keepIssue} = useRedEnvelopes()

const issues = ref<RedEnvelopeOrderIssue[]>([])
const busy = ref(false)

async function load() {
  issues.value = await getIssuesForOrder(props.orderId)
}

async function decide(issue: RedEnvelopeOrderIssue, action: 'keep' | 'revoke') {
  if (action === 'revoke' && !window.confirm(`Отозвать сертификат ${issue.promo_code ?? ''}? Клиент потеряет код, если он ещё не потрачен.`)) return
  busy.value = true
  const result = action === 'keep' ? await keepIssue(issue.id) : await revokeIssue(issue.id)
  busy.value = false
  if (result) {
    await load()
    emit('changed')
  }
}

onMounted(load)
watch(() => props.orderId, load)
</script>
