import {ref} from 'vue'
import axios from 'axios'
import {useErrorHandler} from "@/composables/useErrorHandler";
import Order from "@/models/order/Order";
import {useSuccessHandler} from "@/composables/useSuccessHandler";
import {toast} from "vue-sonner";
import {OrderUpdateForm, OrderApiResponseUpdate} from "@/types/order";

export function useOrderFunctions() {
    const sending = ref(false)
    const progress = ref(0)

    const getOrders = async (params: {
        id?: number | string,
        status?: string | string[],
        per_page?: number,
        page?: number,
        paginate?: boolean,
        search?: string,
        recipient_search?: string,
        email?: string | null,
        order_number?: string | null,
        promo_code_id?: number | string | null,
        date_from?: string,
        date_to?: string,
        payment_status?: string | string[],
        delivery_service?: string | string[] | null,
        assigned_user_id?: number | string | null,
        min_amount?: number | string | null,
        max_amount?: number | string | null,
        sort_by?: 'created_at' | 'order_number' | 'id' | 'total_amount',
        sort_order?: 'asc' | 'desc',
    }): Promise<{
        orders: Order[],
        meta: {
            page: number,
            per_page: number,
            total: number,
        }
    } | null> => {


        sending.value = true

        return await axios.get('orders', {
            params: params
        })
            .then(res => {
                const orders: Order[] = res.data.data
                    .map((item: any) => Order.fromJSON(item))
                return {
                    orders: orders,
                    meta: {
                        page: res.data.meta.current_page,
                        per_page: res.data.meta.per_page,
                        total: res.data.meta.total,
                    }
                }
            })
            .catch(e => {
                sending.value = false
                useErrorHandler().showError(e)
                return null
            })
            .finally(() => sending.value = false)
    }


    const deleteOrder = async (orderId: number | string): Promise<any> => {
        await axios.delete(`orders/${orderId}`)
            .then(res => {
                useSuccessHandler().showSuccess(res)
                return true;
            })
            .catch(e => {
                sending.value = false
                useErrorHandler().showError(e)
                return false
            })
            .finally(() => sending.value = false)
    }


    const getOrderById = async (orderId: number | string): Promise<Order> => {

        return await axios.get(`orders/${orderId}`)
            .then(res => {
                return Order.fromJSON(res.data?.data?.order ?? res.data?.order ?? res.data);
            })
            .catch(e => {
                sending.value = false
                useErrorHandler().showError(e)
                throw e
            })
            .finally(() => sending.value = false)
    }

    const updateOrder = async (orderId: number | string, formData: OrderUpdateForm): Promise<OrderApiResponseUpdate> => {
        sending.value = true
        return await axios.put(`orders/${orderId}`, formData)
            .then(res => {
                useSuccessHandler().showSuccess(res)
                // Заказ сохранён, но заявку СДЭК по новому адресу не создать (город не найден и т. п.).
                if (res.data?.warning) {
                    toast.warning(res.data.warning, {duration: 15000})
                }
                return res.data
            })
            .catch(e => {
                sending.value = false
                useErrorHandler().showError(e)
                throw e
            })
            .finally(() => sending.value = false)
    }


    return {
        sending,
        progress,
        getOrders,
        deleteOrder,
        getOrderById,
        updateOrder
    }
}
