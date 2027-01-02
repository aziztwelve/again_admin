<template>
  <div v-if="contacts.length">
    <h3 class="mb-3 text-sm font-medium">Контакты</h3>
    <ul class="space-y-3 text-sm">
      <li v-for="contact in contacts" :key="`${contact.type}-${contact.id ?? 'main'}-${contact.value}`">
        <span class="block text-xs text-muted-foreground">{{ LABELS[contact.type] }}</span>
        <span class="block break-all">{{ contact.value }}</span>
        <span v-if="contact.is_login" class="block text-xs text-muted-foreground">для входа на сайт</span>
        <template v-if="count(contact.type) > 1 && contact.type !== 'whatsapp'">
          <span v-if="contact.is_primary" class="text-xs font-medium text-green-700">Основной</span>
          <button
              v-else
              type="button"
              class="text-xs text-blue-600 hover:underline disabled:opacity-50"
              :disabled="saving"
              @click="makePrimary(contact)"
          >
            Сделать основным
          </button>
        </template>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import {ref, watch} from 'vue'
import axios from 'axios'
import {toast} from 'vue-sonner'
import type {Client} from '@/types/client'

type ContactType = 'phone' | 'email' | 'telegram' | 'vk' | 'max' | 'whatsapp'

interface Contact {
  id: number | null
  type: ContactType
  value: string
  is_primary: boolean
  is_login: boolean
}

const LABELS: Record<ContactType, string> = {
  phone: 'Телефон',
  email: 'Email',
  telegram: 'Telegram ID',
  vk: 'ВКонтакте ID',
  max: 'MAX ID',
  whatsapp: 'WhatsApp',
}

const props = defineProps<{ client: Client }>()
const emit = defineEmits<{ (e: 'updated', client: Client): void }>()

const contacts = ref<Contact[]>([])
const saving = ref(false)

const count = (type: ContactType) => contacts.value.filter(c => c.type === type).length

const load = async () => {
  const clientId = props.client.id
  try {
    const {data} = await axios.get(`/clients/${clientId}/contacts`)
    if (clientId === props.client.id) contacts.value = data.data
  } catch {
    if (clientId === props.client.id) contacts.value = []
  }
}

// Телефон и email могли поменять в окне редактирования клиента.
watch(
    () => [props.client.id, props.client.email, props.client.profile?.phone],
    ([id], previous) => {
      if (id !== previous?.[0]) contacts.value = []
      load()
    },
    {immediate: true},
)

const makePrimary = async (contact: Contact) => {
  saving.value = true
  try {
    const {data} = await axios.post(`/clients/${props.client.id}/contacts/primary`, {
      type: contact.type,
      contact_id: contact.id,
    })
    contacts.value = data.data
    emit('updated', data.client as Client)
    toast.success('Основной контакт изменён')
  } catch (error) {
    toast.error(axios.isAxiosError(error)
        ? error.response?.data?.message || 'Не удалось изменить контакт'
        : 'Не удалось изменить контакт')
  } finally {
    saving.value = false
  }
}
</script>
