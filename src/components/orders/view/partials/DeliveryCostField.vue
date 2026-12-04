<template>
  <div>
    <Label :for="id">Стоимость доставки, ₽</Label>
    <input
      :id="id"
      :value="cost"
      type="number"
      min="0"
      step="0.01"
      inputmode="decimal"
      placeholder="0 — без доставки"
      class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
      @input="emit('update:cost', $event.target.value)"
    />
    <label class="mt-2 flex items-start gap-2 text-sm text-gray-900">
      <input
        type="checkbox"
        class="mt-0.5 h-4 w-4 accent-red-600"
        :checked="manual"
        @change="emit('update:manual', $event.target.checked)"
      />
      <span>Взять с клиента, даже если доставка бесплатная (например, экспресс)</span>
    </label>
    <p class="mt-1 text-xs text-gray-500">
      Без галочки при действующем правиле бесплатной доставки итог будет 0.
    </p>
  </div>
</template>

<script setup>
import { Label } from "@/components/ui/label";

defineProps({
  id: { type: String, required: true },
  cost: { type: [String, Number], default: "" },
  manual: { type: Boolean, default: false },
});

const emit = defineEmits(["update:cost", "update:manual"]);
</script>
