<template>
  <ModalDialog
      ref="modalDialog"
      title="Привязать чат к клиенту из базы"
      dynamic-style="md:min-w-[640px] max-md:max-w-full"
  >
    <template #trigger>
      <Button class="w-full whitespace-normal h-auto py-2" size="sm" type="button" @click="start">
        <Link2 class="mr-1 h-4 w-4 shrink-0"/>
        Привязать клиента из базы
      </Button>
    </template>

    <template #content>
      <!-- Подтверждение: после привязки клиенту пойдут уведомления в этот мессенджер -->
      <div v-if="selected" class="space-y-4 text-sm">
        <p>Привязать чат № {{ conversation.id }} к этому клиенту?</p>
        <div class="rounded-md border p-3">
          <p class="font-medium">{{ selected.full_name || 'Без имени' }}, № {{ selected.id }}</p>
          <p class="text-muted-foreground">{{ contactLine(selected) }}</p>
        </div>
        <p class="text-muted-foreground">{{ consequence }}</p>
        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="saving" @click="selected = null">Назад</Button>
          <Button :disabled="saving" @click="attach">
            <Loader2 v-if="saving" class="mr-1 h-4 w-4 animate-spin"/>
            Привязать
          </Button>
        </div>
      </div>

      <div v-else class="space-y-3">
        <Input v-model="search" placeholder="ФИО, телефон, email, № клиента или № заказа" autofocus/>

        <p class="text-xs text-muted-foreground">
          {{ search.trim() ? 'Результаты поиска' : 'Похожие клиенты по данным чата' }}
        </p>

        <div class="max-h-[50vh] space-y-2 overflow-y-auto">
          <div v-if="loading" class="flex justify-center py-6">
            <Loader2 class="h-5 w-5 animate-spin text-muted-foreground"/>
          </div>
          <p v-else-if="failed" class="py-4 text-sm text-red-600">Не удалось загрузить клиентов. Попробуйте ещё раз.</p>
          <p v-else-if="!candidates.length" class="py-4 text-sm text-muted-foreground">
            {{ search.trim() ? 'Никого не нашли.' : 'В чате нет номера, email или ФИО для подсказки. Найдите клиента через поиск.' }}
          </p>
          <template v-else>
            <button
                v-for="client in candidates"
                :key="client.id"
                type="button"
                class="w-full rounded-md border p-3 text-left text-sm hover:bg-muted"
                @click="selected = client"
            >
              <span class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ client.full_name || 'Без имени' }}</span>
                <span class="text-xs text-muted-foreground">№ {{ client.id }}</span>
                <Badge v-for="reason in client.matched_by" :key="reason" variant="secondary">{{ reason }}</Badge>
              </span>
              <span class="block text-muted-foreground">{{ contactLine(client) }}</span>
              <span class="block text-xs text-muted-foreground">{{ ordersLine(client) }}</span>
            </button>
          </template>
        </div>
      </div>
    </template>
  </ModalDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import axios from 'axios'
import {toast} from 'vue-sonner'
import {Link2, Loader2} from 'lucide-vue-next'
import ModalDialog from '@/components/dynamics/shadcn/ModalDialog.vue'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import type {Conversation} from '@/types/conversation'
import type {Client} from '@/types/client'

interface Candidate {
  id: number
  full_name: string | null
  phone: string | null
  email: string | null
  orders_count: number
  last_order: { id: number; created_at: string } | null
  matched_by: string[]
}

const props = defineProps<{ conversation: Conversation }>()
const emit = defineEmits<{ (e: 'attached', client: Client): void }>()

const modalDialog = ref<{ close: () => void } | null>(null)
const search = ref('')
const candidates = ref<Candidate[]>([])
const selected = ref<Candidate | null>(null)
const loading = ref(false)
const failed = ref(false)
const saving = ref(false)
let requestId = 0
let timer: ReturnType<typeof setTimeout> | undefined

const contactLine = (c: Candidate) => [c.phone, c.email].filter(Boolean).join(' · ') || 'Нет телефона и email'
const ordersLine = (c: Candidate) => c.last_order
    ? `Заказов: ${c.orders_count}, последний № ${c.last_order.id} от ${new Date(c.last_order.created_at).toLocaleDateString('ru-RU')}`
    : 'Заказов нет'

const consequence = computed(() => {
  switch (props.conversation.source) {
    case 'telegram':
    case 'vk':
    case 'max':
      return 'Если это первый такой мессенджер у клиента, туда начнут приходить уведомления по его заказам.'
    case 'whatsapp':
      return props.conversation.contact_phone
          ? `Номер +${props.conversation.contact_phone} добавится к контактам клиента.`
          : 'Чат появится в карточке клиента и его заказов.'
    case 'email':
      return 'Email из чата добавится к контактам клиента.'
    default:
      return 'Чат появится в карточке клиента и его заказов.'
  }
})

const load = async () => {
  const current = ++requestId
  loading.value = true
  failed.value = false
  try {
    const {data} = await axios.get(`/conversations/${props.conversation.id}/client-candidates`, {
      params: {search: search.value.trim() || undefined},
    })
    // Ответ на прошлый запрос не должен заменить новый.
    if (current === requestId) candidates.value = data.data
  } catch {
    if (current === requestId) failed.value = true
  } finally {
    if (current === requestId) loading.value = false
  }
}

const start = () => {
  selected.value = null
  candidates.value = []
  if (search.value) search.value = ''
  load()
}

watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 350)
})
onBeforeUnmount(() => clearTimeout(timer))

const attach = async () => {
  if (!selected.value) return
  saving.value = true
  try {
    const {data} = await axios.post(`/conversations/${props.conversation.id}/client`, {client_id: selected.value.id})
    toast.success('Чат привязан к клиенту')
    if (data.note) toast.warning(data.note, {duration: 10000})
    modalDialog.value?.close()
    emit('attached', data.client as Client)
  } catch (error) {
    toast.error(axios.isAxiosError(error)
        ? error.response?.data?.message || 'Не удалось привязать клиента'
        : 'Не удалось привязать клиента')
  } finally {
    saving.value = false
  }
}
</script>
