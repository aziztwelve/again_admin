<template>
  <Dialog v-model:open="isOpen">
    <DialogContent class="flex max-h-[95vh] w-full flex-col overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>Задача по заказу</DialogTitle>
        <DialogDescription>
          Измените нужные поля и нажмите «Сохранить».
        </DialogDescription>
      </DialogHeader>

      <Loader v-if="!task"/>
      <TaskForm
          v-else
          :key="task.id"
          :form-data="task"
          :is-edit="true"
          :submit-button-name="saving ? 'Сохранение...' : 'Сохранить'"
          @submit-form="save"
      />
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import {ref} from "vue";
import {toast} from "vue-sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Loader from "@/components/common/Loader.vue";
import TaskForm from "@/components/orders/tasks/TaskForm.vue";
import Task from "@/models/Task";
import {useTaskFunctions} from "@/composables/useTaskFunctions";

const props = defineProps<{
  orderId: number | string;
}>();

const emit = defineEmits(["updated"]);

const {getTasks, updateTask} = useTaskFunctions();

const isOpen = ref(false);
const saving = ref(false);
const task = ref<Task | null>(null);
let requestedId: number | null = null;

// В ответе заказа задача урезана (нет меток, даты начала, времени), а сохранение отправляет все поля формы.
// Поэтому перед правкой берём задачу целиком.
const open = async (id: number) => {
  requestedId = id;
  task.value = null;
  isOpen.value = true;

  const result = await getTasks({order_id: props.orderId, per_page: 100});
  // Пока грузили, окно закрыли или открыли другую задачу
  if (!isOpen.value || requestedId !== id) return;

  const found = result?.tasks.find((item) => item.id === id) ?? null;
  if (!found) {
    isOpen.value = false;
    // При ошибке запроса сообщение уже показано
    if (result) {
      toast.error("Задача не найдена: возможно, её удалили");
      emit("updated");
    }
    return;
  }
  task.value = found;
};

const save = async () => {
  if (saving.value || !task.value?.id) return;
  saving.value = true;
  const result = await updateTask(task.value.id, task.value.toJSONForUpdate() as any);
  saving.value = false;
  // При ошибке окно остаётся открытым, введённое не теряется
  if (!result) return;
  isOpen.value = false;
  emit("updated");
};

defineExpose({open});
</script>
