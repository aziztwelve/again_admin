import axios from "axios";

/** Черновик отправления Почты России в строке таблицы «Заказы»: форма, запрос «Создать отправление», проверка адреса. */

export const MAIL_TYPES = {
  ONLINE_PARCEL: "Посылка онлайн",
  ONLINE_COURIER: "Курьер онлайн",
  SMALL_PACKET: "Мелкий пакет",
  POSTAL_PARCEL: "Посылка",
  EMS: "Отправление EMS",
};

/** Отметки отправления. Какие из них принимает вид, говорит сервер (`draft.products[].options`). */
export const OPTION_LABELS = {
  sms: "СМС-уведомление получателя",
  fragile: "Хрупкий товар (отметка «Осторожно»)",
  completeness: "Проверка комплектности",
  no_return: "Возврату не подлежит",
  easy_return: "Лёгкий возврат",
};

export const allowedOptions = (draft, mailType) => draft?.products?.find((product) => product.mail_type === mailType)?.options || [];

/** Отмеченное менеджером из того, что подходит выбранному виду: при смене вида лишнее не уходит в Почту. */
export const activeOptions = (draft, form) => allowedOptions(draft, form.mail_type).filter((option) => form.options.includes(option));

export const ENTRIES_TYPES = {
  SALE_OF_GOODS: "Продажа товара",
  GIFT: "Подарок",
  COMMERCIAL_SAMPLE: "Коммерческий образец",
  DOCUMENT: "Документы",
  OTHER: "Прочее",
};

const ADDRESS_PARTS = ["street", "house", "room", "building", "corpus", "letter", "slash", "location", "area", "hotel"];

export const buildForm = (draft) => ({
  mail_type: draft.mail_type,
  mass: draft.mass,
  declared_value: draft.declared_value,
  options: [],
  recipient: { ...draft.recipient },
  address: { ...draft.address },
  customs: draft.customs ? { entries_type: draft.customs.entries_type, entries: draft.customs.entries.map((entry) => ({ ...entry })) } : null,
});

export const cloneForm = (form) => JSON.parse(JSON.stringify(form));

/** Объявленная ценность есть только у видов отправления с флагом declared (по России). */
export const hasDeclared = (draft, mailType) => Boolean(draft?.products?.find((product) => product.mail_type === mailType)?.declared);

export const shipmentPayload = (draft, form) => {
  const { line, type, country, ...address } = form.address; // eslint-disable-line no-unused-vars
  return {
    mail_type: form.mail_type,
    mass: Math.round(Number(form.mass) || 0),
    declared_value: hasDeclared(draft, form.mail_type) ? Number(form.declared_value) || 0 : 0,
    options: activeOptions(draft, form),
    recipient: form.recipient,
    address: { ...address, country_code: (address.country_code || "").toUpperCase() },
    customs: form.customs
      ? {
          entries_type: form.customs.entries_type,
          entries: form.customs.entries.map((entry) => ({
            ...entry,
            amount: Math.round(Number(entry.amount) || 0),
            weight: Math.round(Number(entry.weight) || 0),
            value: Number(entry.value) || 0,
            country_code: (entry.country_code || "").toUpperCase(),
          })),
        }
      : null,
  };
};

/**
 * Почта разбирает адрес одной строкой на индекс, улицу, дом и квартиру и правит части в форме.
 * Возвращает «ok» / «unsure» / «error». Индекс отделения не трогаем: его выбрал покупатель.
 */
export const checkPochtaAddress = async (orderId, address, { office = false } = {}) => {
  if (!address?.line) return "error";

  try {
    const { data } = await axios.post(`/orders/${orderId}/pochta/address-check`, { city: address.city, address: address.line });
    const parsed = data.parsed || {};
    if (!parsed.ok) return "unsure";

    if (parsed.region) address.region = parsed.region;
    if (parsed.place) address.city = parsed.place;
    if (!office) {
      if (parsed.index) address.index = parsed.index;
      ADDRESS_PARTS.forEach((part) => {
        address[part] = parsed[part] || "";
      });
    }
    return "ok";
  } catch {
    return "error";
  }
};
