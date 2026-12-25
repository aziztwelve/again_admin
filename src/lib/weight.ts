// Вес товара хранится в килограммах (как в МойСклад). Значения от 5 — граммы из старых данных.
// То же правило на сервере: App\Support\Measure.
const KILOGRAMS_LIMIT = 5;

type Weight = number | string | null | undefined;

const positive = (value: Weight): number | null => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Первое положительное значение: у варианта часто «0.000», тогда берём вес товара. */
export const firstPositive = (...values: Weight[]): number | null => {
  for (const value of values) {
    const n = positive(value);
    if (n !== null) return n;
  }
  return null;
};

export const toKilograms = (value: Weight): number | null => {
  const n = positive(value);
  if (n === null) return null;
  return Math.round((n < KILOGRAMS_LIMIT ? n : n / 1000) * 1000) / 1000;
};

export const toGrams = (value: Weight): number | null => {
  const kg = toKilograms(value);
  return kg === null ? null : Math.max(1, Math.round(kg * 1000));
};

export const formatKilograms = (value: number): string =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
