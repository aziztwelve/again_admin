import axios from "axios";
import { toast } from "vue-sonner";

const readBlobErrorMessage = async (blob) => {
  try {
    return JSON.parse((await blob?.text?.()) || "{}")?.message || "";
  } catch {
    return "";
  }
};

/**
 * Документ Почты России (ярлык, Ф103, архив партии). Файлы отдаёт наш сервер, потому что ссылки Почты требуют
 * её ключей: качаем blob с авторизацией админки. PDF открывается во вкладке, архив скачивается.
 * Вкладку открываем сразу, иначе блокировщик окон съест window.open после await.
 */
export const openPochtaFile = async (url, { params = {}, download = false, filename = "pochta" } = {}) => {
  const win = download ? null : window.open("", "_blank");

  try {
    const { data } = await axios.get(url, { params, responseType: "blob" });
    const objectUrl = URL.createObjectURL(data);

    if (download) {
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    } else if (win) {
      win.location.href = objectUrl;
    } else {
      window.open(objectUrl, "_blank");
    }

    return true;
  } catch (e) {
    win?.close();
    toast.error("Не удалось получить документ Почты России", {
      description: await readBlobErrorMessage(e?.response?.data),
    });

    return false;
  }
};

export const errorMessage = (e, fallback) => e?.response?.data?.message || fallback;
export const errorDetails = (e) => {
  const errors = e?.response?.data?.errors;
  if (Array.isArray(errors)) return errors;
  if (errors && typeof errors === "object") return Object.values(errors).flat();
  return [];
};
