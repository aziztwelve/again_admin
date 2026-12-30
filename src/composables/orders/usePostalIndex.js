import { computed } from "vue";

// Отправления Почты: внутренние (russian_post…) и международные (international_…).
const isPostMethod = (code) => /^(russian_post|international_)/.test(String(code || ""));

/**
 * Индекс доставки для карточки заказа.
 * postalIndex: индекс из адреса, а если там пусто, то индекс отделения, выбранного покупателем.
 * showPostalIndex: показывать ли строку. Для Почты она нужна и без индекса: видно, что его не указали.
 */
export function usePostalIndex(getOrder) {
  const postalIndex = computed(() => {
    const order = getOrder();
    return order?.delivery_address?.postal_code || order?.delivery_data?.destination?.index || null;
  });

  const showPostalIndex = computed(() => {
    const order = getOrder();
    return Boolean(postalIndex.value) || isPostMethod(order?.delivery_method?.code || order?.deliveryMethod?.code);
  });

  return { postalIndex, showPostalIndex };
}
