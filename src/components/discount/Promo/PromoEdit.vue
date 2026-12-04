<template>
  <PromoForm
      :form-data="props.item"
  />
</template>

<script setup lang="ts">
import PromoForm from "@/components/discount/Promo/PromoForm.vue";
import {PromoCode} from "@/models/PromoCode";
import {DiscountTargetType} from "@/constants/DiscountType";
import {onMounted} from "vue";
import {usePromoCodeProductFunctions} from "@/composables/usePromoCodeProductFunctions";

const props = defineProps({
  item: PromoCode
})

const {getProductsByPromoCode} = usePromoCodeProductFunctions()

onMounted(async () => {
  // Товары грузим для промокода «Конкретные товары». Раньше смотрели только флаг «ко всем товарам»: у промокода с типом
  // «конкретные» и включённым флагом (Promo_BIRTHDAY) форма показывала «Выбрано товаров: 0» при товарах в базе.
  if (props.item?.promo_code_type === DiscountTargetType.SPECIFIC || !props.item?.applies_to_all_products) {


    props.item.selected_products = await getProductsByPromoCode({
      promo_code_id: props.item?.id,
      withVariants: true
        })

  }
})

</script>


<style scoped>

</style>