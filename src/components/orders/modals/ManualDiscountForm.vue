<template>
  <form
    class="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3"
    aria-label="Ручная скидка"
    @submit.prevent="submit"
  >
    <div class="flex flex-wrap items-center gap-2">
      <Input
        v-model="name"
        type="text"
        maxlength="255"
        aria-label="Название скидки"
        placeholder="Название скидки"
        class="min-w-[12rem] flex-1 bg-white"
      />
      <Input
        v-model="value"
        type="number"
        min="0"
        step="any"
        :max="type === 'percentage' ? 100 : undefined"
        aria-label="Размер скидки"
        placeholder="0"
        class="w-28 bg-white"
      />
      <select
        v-model="type"
        aria-label="Проценты или рубли"
        class="h-9 rounded-md border border-input bg-white px-3 text-sm shadow-sm"
      >
        <option value="percentage">%</option>
        <option value="fixed">₽</option>
      </select>
      <Button type="submit" :disabled="saving">
        {{ saving ? "Добавление..." : "Добавить" }}
      </Button>
      <Button type="button" variant="ghost" :disabled="saving" @click="cancel">Отмена</Button>
    </div>
    <p v-if="error" class="text-xs text-red-700" role="alert">{{ error }}</p>
    <p v-else class="text-xs text-blue-800">
      Действует только в этом заказе. Сумма в ₽ снимается со всего заказа, а не с каждого товара.
    </p>
  </form>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import { Input } from "@/components/ui/input";

defineProps({
  saving: { type: Boolean, default: false },
});

const emit = defineEmits(["add", "cancel"]);

const name = ref("");
const value = ref("");
const type = ref("percentage");
const error = ref("");

// Менеджер начал заполнять форму, но ещё не нажал «Добавить».
const isFilled = computed(() => name.value.trim() !== "" || String(value.value) !== "");

watch([name, value, type], () => {
  error.value = "";
});

const reset = () => {
  name.value = "";
  value.value = "";
  type.value = "percentage";
};

const submit = () => {
  const amount = Number(value.value);
  if (!name.value.trim()) {
    error.value = "Укажите название скидки.";
  } else if (!(amount >= 0.01)) {
    error.value = "Укажите размер скидки больше нуля.";
  } else if (type.value === "percentage" && amount > 100) {
    error.value = "Скидка не может быть больше 100%.";
  } else {
    emit("add", { name: name.value.trim(), type: type.value, value: Math.round(amount * 100) / 100 });
  }
};

const cancel = () => {
  reset();
  emit("cancel");
};

defineExpose({ isFilled });
</script>
