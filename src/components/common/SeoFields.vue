<template>
  <div class="space-y-3">
    <div>
      <Label :for="`${id}-title`">SEO-заголовок</Label>
      <Input
          :id="`${id}-title`"
          v-model="title"
          type="text"
          maxlength="255"
          :placeholder="titlePlaceholder"
      />
      <p class="mt-1 text-xs text-gray-500">Название страницы в поиске и во вкладке браузера. Знаков: {{ (title ?? '').length }}, лучше до 70.</p>
    </div>
    <div>
      <Label :for="`${id}-description`">SEO-описание</Label>
      <Textarea
          :id="`${id}-description`"
          v-model="description"
          rows="3"
          maxlength="500"
          :placeholder="descriptionPlaceholder"
      />
      <p class="mt-1 text-xs text-gray-500">Текст под заголовком в поиске. Знаков: {{ (description ?? '').length }}, лучше до 160.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import {useId} from 'vue'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Textarea} from '@/components/ui/textarea'

withDefaults(defineProps<{
  titlePlaceholder?: string
  descriptionPlaceholder?: string
}>(), {
  titlePlaceholder: '',
  descriptionPlaceholder: '',
})

const title = defineModel<string>('title', {default: ''})
const description = defineModel<string>('description', {default: ''})
const id = useId()
</script>
