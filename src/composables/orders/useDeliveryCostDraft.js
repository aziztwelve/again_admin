import { ref } from "vue";

/**
 * Черновик стоимости доставки в редакторах карточки заказа.
 * `manual` — «платная доставка»: сумму берём с клиента, даже если положена бесплатная.
 */
export function useDeliveryCostDraft() {
  const cost = ref("");
  const manual = ref(false);
  let initialCost = "";
  let initialManual = false;
  // Сейчас доставка обнулена правилом бесплатной доставки.
  let freeByRule = false;

  const reset = (order) => {
    cost.value = String(Number(order?.delivery_cost ?? 0));
    manual.value = Boolean(order?.delivery_cost_manual);
    initialCost = cost.value;
    initialManual = manual.value;
    freeByRule = Boolean(order?.free_shipping_rule_id);
  };

  /**
   * Ввод суммы менеджером. Если доставка сейчас бесплатная по правилу, вписанная сумма
   * без галочки пропала бы, поэтому отмечаем её сами (снять можно). В остальных заказах
   * галочку не трогаем: обычная правка тарифа работает как раньше.
   */
  const setCost = (value) => {
    cost.value = value;
    if (freeByRule) manual.value = Number(value) > 0;
  };

  /** Поля стоимости для PUT /orders/{id}. */
  const patch = () => {
    // input type="number" отдаёт число, поэтому сравниваем строками.
    const value = String(cost.value);
    const changed = value !== "" && value !== initialCost;
    const paid = manual.value && Number(value) > 0;

    // Стоимость шлём, только если её поменяли или она платная: иначе перезапишем
    // базу правила бесплатной доставки. Платную шлём всегда, чтобы смена способа
    // доставки не обнулила сумму, которую менеджер видит в поле.
    return {
      ...(changed || paid ? { delivery_cost: Number(value) } : {}),
      ...(changed || paid || paid !== initialManual ? { delivery_cost_manual: paid } : {}),
    };
  };

  return { cost, manual, setCost, reset, patch };
}
