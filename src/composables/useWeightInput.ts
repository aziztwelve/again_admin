import {computed, ref} from "vue";

type Weight = string | number | null | undefined;

/**
 * Поле «Вес, кг». Пока менеджер набирает число, в поле остаётся ровно то, что он ввёл:
 * иначе «0» и «0.0» стирались, и из 0.05 получалось 5.
 */
export function useWeightInput(read: () => Weight, write: (value: string) => void) {
  const typed = ref<string | number>("");
  const asNumber = (value: Weight) => Number(String(value ?? "").replace(",", ".")) || 0;

  return computed({
    get: () => (asNumber(typed.value) === asNumber(read()) ? typed.value : asNumber(read())),
    set: (value: string | number) => {
      typed.value = value;
      const empty = String(value ?? "").trim() === "";
      write(empty ? "" : String(Math.round(asNumber(value) * 1000) / 1000));
    },
  });
}
