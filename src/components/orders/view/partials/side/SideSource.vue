<template>
  <section class="rounded-lg bg-white p-4 shadow-sm ring-1 ring-gray-900/5">
    <h3 class="text-sm font-semibold text-gray-900">Источник</h3>
    <dl class="mt-3 space-y-2 text-sm">
      <div v-for="entry in entries" :key="entry.label">
        <dt class="text-xs uppercase text-gray-500">{{ entry.label }}</dt>
        <dd class="break-all text-gray-900">{{ entry.value || "—" }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  source: { type: Object, default: () => ({}) },
});

// «Метка» — UTM-метка, по ссылке которой пришёл заказ (из раздела «Продвижение»).
const entries = computed(() => [
  { label: "Метка", value: props.source?.utm_link },
  { label: "utm_source", value: props.source?.utm_source },
  { label: "utm_medium", value: props.source?.utm_medium },
  { label: "utm_campaign", value: props.source?.utm_campaign },
  { label: "utm_content", value: props.source?.utm_content },
  { label: "utm_term", value: props.source?.utm_term },
  { label: "ip_address", value: props.source?.ip_address },
]);
</script>
