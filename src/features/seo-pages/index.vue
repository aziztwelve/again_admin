<template>
  <div class="max-w-4xl space-y-4">
    <div>
      <h1 class="text-xl font-semibold">SEO страниц</h1>
      <p class="text-sm text-gray-500">
        Заголовок и описание для поиска: главная, каталог, статьи и информационные страницы.
        У товаров и категорий эти поля находятся в их карточках. Если поле пустое, сайт подставит текст по шаблону.
      </p>
    </div>

    <Loader v-if="loading"/>

    <div v-else-if="loadError" class="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      Не удалось загрузить страницы.
      <Button variant="outline" size="sm" class="ml-2" @click="load">Повторить</Button>
    </div>

    <template v-else>
      <Input v-model="search" type="search" placeholder="Найти страницу" aria-label="Найти страницу"/>

      <div v-for="page in filtered" :key="page.id" class="rounded-lg border p-3">
        <button
            type="button"
            class="flex w-full items-center justify-between gap-3 text-left"
            :aria-expanded="openId === page.id"
            @click="toggle(page)"
        >
          <span class="min-w-0">
            <span class="block font-medium">{{ page.label }}</span>
            <span class="block truncate text-sm text-gray-500">{{ page.path }}</span>
          </span>
          <span class="shrink-0 text-xs" :class="page.seo_title ? 'text-green-700' : 'text-gray-400'">
            {{ page.seo_title ? 'Заполнено' : 'По шаблону' }}
          </span>
        </button>

        <form v-if="openId === page.id" class="mt-3 space-y-3" @submit.prevent="save(page)">
          <SeoFields v-model:title="form.seo_title" v-model:description="form.seo_description"/>
          <div class="flex justify-end">
            <Button type="submit" :disabled="saving">{{ saving ? 'Сохраняем…' : 'Сохранить' }}</Button>
          </div>
        </form>
      </div>

      <p v-if="!filtered.length" class="text-sm text-gray-500">Ничего не найдено</p>

      <form class="space-y-3 rounded-lg border border-dashed p-3" @submit.prevent="create">
        <div>
          <h2 class="font-medium">Добавить страницу</h2>
          <p class="text-sm text-gray-500">Нужно, когда на сайте появилась новая статья или страница.</p>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <Input v-model="newPage.path" required placeholder="/articles/novaya-statya" aria-label="Адрес страницы"/>
          <Input v-model="newPage.label" required placeholder="Название для админки" aria-label="Название"/>
        </div>
        <Button type="submit" variant="outline" :disabled="saving">Добавить</Button>
      </form>
    </template>
  </div>
</template>

<script setup lang="ts">
import {computed, onMounted, reactive, ref} from 'vue'
import axios from 'axios'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import Loader from '@/components/common/Loader.vue'
import SeoFields from '@/components/common/SeoFields.vue'
import {useErrorHandler} from '@/composables/useErrorHandler'
import {useSuccessHandler} from '@/composables/useSuccessHandler'

interface SeoPage {
  id: number
  path: string
  label: string
  seo_title: string | null
  seo_description: string | null
}

const pages = ref<SeoPage[]>([])
const loading = ref(true)
const loadError = ref(false)
const saving = ref(false)
const search = ref('')
const openId = ref<number | null>(null)
const form = reactive({seo_title: '', seo_description: ''})
const newPage = reactive({path: '', label: ''})

const {showError} = useErrorHandler()
const {showSuccess} = useSuccessHandler()

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return pages.value.filter(page => !query || `${page.label} ${page.path}`.toLowerCase().includes(query))
})

const load = async () => {
  loading.value = true
  loadError.value = false
  try {
    pages.value = (await axios.get('/seo-pages')).data.data
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

const toggle = (page: SeoPage) => {
  openId.value = openId.value === page.id ? null : page.id
  form.seo_title = page.seo_title ?? ''
  form.seo_description = page.seo_description ?? ''
}

const save = async (page: SeoPage) => {
  if (saving.value) return
  saving.value = true
  try {
    const response = await axios.put(`/seo-pages/${page.id}`, {...form})
    Object.assign(page, response.data.data)
    openId.value = null
    showSuccess(response)
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const create = async () => {
  if (saving.value) return
  saving.value = true
  try {
    const response = await axios.post('/seo-pages', {...newPage})
    const page: SeoPage = {seo_title: null, seo_description: null, ...response.data.data}
    pages.value.push(page)
    newPage.path = ''
    newPage.label = ''
    search.value = ''
    openId.value = null
    toggle(page)
    showSuccess(response)
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
