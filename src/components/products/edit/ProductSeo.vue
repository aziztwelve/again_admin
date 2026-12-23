<template>
  <div class="space-y-4 p-2">
    <SeoFields
        v-model:title="product.seo_title"
        v-model:description="product.seo_description"
        :title-placeholder="`${product.name} – купить в интернет-магазине AGAIN`"
        description-placeholder="Если пусто, подставится начало описания товара"
    />

    <div v-if="photos.length">
      <h3 class="font-medium text-sm">Подписи к фото (alt)</h3>
      <p class="mb-3 text-sm text-gray-500">
        Что на фото: название, цвет, вид. Например: «Менструальные трусы Save AGAIN, чёрные, вид спереди».
        Если пусто, подставятся название и цвет. Подпись новой фотографии можно добавить после сохранения товара.
      </p>
      <div class="space-y-2">
        <div v-for="photo in photos" :key="photo.path" class="flex items-center gap-3">
          <img :src="photo.url" alt="" class="h-14 w-14 shrink-0 rounded border object-cover" loading="lazy">
          <Input
              v-model="product.image_alts[photo.path]"
              type="text"
              maxlength="255"
              :placeholder="photo.variant ? `${product.name}, ${photo.variant}` : product.name"
              :aria-label="`Подпись к фото ${photo.path}`"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import {Input} from '@/components/ui/input'
import SeoFields from '@/components/common/SeoFields.vue'
import type {Product} from '@/models/Product'

const props = defineProps<{ product: Product }>()

interface Photo {
  path: string
  url: string
  variant: string
}

// Одно фото часто стоит и у товара, и у всех размеров цвета: показываем его один раз.
const photos = computed<Photo[]>(() => {
  const result = new Map<string, Photo>()
  const add = (image: any, variant = '') => {
    if (!image?.path) return
    const known = result.get(image.path)
    if (known) {
      if (!known.variant) known.variant = variant
      return
    }
    result.set(image.path, {
      path: image.path,
      url: `${process.env.VUE_APP_BASE_URL}/product/image/sm_${image.path}`,
      variant,
    })
  }

  props.product.images?.forEach((image: any) => add(image))
  props.product.variants?.forEach((variant: any) =>
      variant.images?.forEach((image: any) => add(image, variant.color?.name ?? '')))

  return [...result.values()]
})
</script>
