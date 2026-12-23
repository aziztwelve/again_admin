<template>
  <div class="space-y-2">
    <label class="text-sm font-medium">
      Ступени скидки <span class="text-red-500">*</span>
    </label>
    <p class="text-sm text-gray-500">
      Считаются все товары акции в корзине вместе. Действует самая высокая
      достигнутая ступень, скидка — на все товары акции.
    </p>

    <div
      v-for="(tier, index) in tiers"
      :key="index"
      class="flex flex-wrap items-center gap-2 rounded border p-2 text-sm"
    >
      <span>При покупке от</span>
      <Input
        v-model="tier.min_quantity"
        type="number"
        min="1"
        step="1"
        class="w-20"
        placeholder="3"
        :aria-label="`Ступень ${index + 1}: количество товаров`"
      />
      <span>шт. скидка</span>
      <Input
        v-model="tier.discount_percent"
        type="number"
        min="0"
        max="99"
        step="0.01"
        class="w-20"
        placeholder="10"
        :aria-label="`Ступень ${index + 1}: скидка в процентах`"
      />
      <span>%</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="ml-auto"
        :disabled="tiers.length === 1"
        @click="tiers.splice(index, 1)"
      >
        Удалить
      </Button>
    </div>

    <Button type="button" variant="outline" size="sm" @click="addTier">
      Добавить ступень
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PromotionTier } from "@/models/Promotion";

const tiers = defineModel<PromotionTier[]>({ required: true });

const addTier = () => {
  tiers.value.push({ min_quantity: null, discount_percent: null });
};
</script>
