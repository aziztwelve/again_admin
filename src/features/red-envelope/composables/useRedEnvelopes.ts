import {ref} from 'vue'
import axios from 'axios'
import {useErrorHandler} from '@/composables/useErrorHandler'
import {useSuccessHandler} from '@/composables/useSuccessHandler'
import type {
    LetterPreview,
    PageMeta,
    RaffleDraw,
    RaffleParticipant,
    RedEnvelope,
    RedEnvelopeIssue,
    RedEnvelopeOrderIssue,
    RedEnvelopePayload,
    RedEnvelopePromoCode,
} from '../types'

export function useRedEnvelopes() {
    const sending = ref(false)

    const run = async <T>(request: () => Promise<T>): Promise<T | undefined> => {
        sending.value = true
        try {
            return await request()
        } catch (e) {
            useErrorHandler().showError(e)
            return undefined
        } finally {
            sending.value = false
        }
    }

    const getEnvelopes = (params: Record<string, unknown> = {}) =>
        run(async () => (await axios.get<{ data: RedEnvelope[]; meta: PageMeta }>('red-envelopes', {params})).data)

    const getEnvelope = (id: number | string) =>
        run(async () => (await axios.get<{ data: RedEnvelope }>(`red-envelopes/${id}`)).data.data)

    const createEnvelope = (payload: RedEnvelopePayload) =>
        run(async () => {
            const res = await axios.post<{ data: RedEnvelope; message?: string }>('red-envelopes', payload)
            useSuccessHandler().showSuccess(res, 'Конверт создан')
            return res.data.data
        })

    const updateEnvelope = (id: number | string, payload: RedEnvelopePayload) =>
        run(async () => {
            const res = await axios.put<{ data: RedEnvelope; message?: string }>(`red-envelopes/${id}`, payload)
            useSuccessHandler().showSuccess(res, 'Конверт сохранён')
            return res.data.data
        })

    const deleteEnvelope = (id: number | string) =>
        run(async () => {
            const res = await axios.delete(`red-envelopes/${id}`)
            useSuccessHandler().showSuccess(res, 'Конверт удалён')
            return true
        })

    const toggleActive = (id: number | string) =>
        run(async () => {
            const res = await axios.post<{ data: RedEnvelope; message?: string }>(`red-envelopes/${id}/toggle-active`)
            useSuccessHandler().showSuccess(res)
            return res.data.data
        })

    const getIssues = (id: number | string, params: Record<string, unknown> = {}) =>
        run(async () => (await axios.get<{ data: RedEnvelopeIssue[]; meta: PageMeta }>(`red-envelopes/${id}/issues`, {params})).data)

    // ── решения менеджера по сертификату

    const revokeIssue = (issueId: number, reason = '') =>
        run(async () => {
            const res = await axios.post<{ success: boolean; outcome: string; message: string }>(`red-envelope-issues/${issueId}/revoke`, {reason})
            useSuccessHandler().showSuccess(res)
            return res.data
        })

    const keepIssue = (issueId: number) =>
        run(async () => {
            const res = await axios.post<{ success: boolean; message: string }>(`red-envelope-issues/${issueId}/keep`)
            useSuccessHandler().showSuccess(res)
            return res.data
        })

    const getIssuesForOrder = async (orderId: number | string): Promise<RedEnvelopeOrderIssue[]> => {
        try {
            return (await axios.get<{ data: RedEnvelopeOrderIssue[] }>(`red-envelope-issues/by-order/${orderId}`)).data.data
        } catch {
            return []
        }
    }

    // ── письма и картинки

    const searchPromoCodes = async (code: string): Promise<RedEnvelopePromoCode[]> => {
        try {
            const res = await axios.get<{ data: RedEnvelopePromoCode[] }>('promo-codes', {params: {code, per_page: 8}})
            return res.data.data
        } catch {
            return []
        }
    }

    const uploadEmailImage = (file: File) =>
        run(async () => {
            const form = new FormData()
            form.append('image', file)
            return (await axios.post<{ path: string; url: string }>('red-envelopes/email-images', form)).data
        })

    const previewLetter = (payload: Record<string, unknown>) =>
        run(async () => (await axios.post<{ data: LetterPreview }>('red-envelopes/preview-letter', payload)).data.data)

    // ── розыгрыш

    const getParticipants = (id: number | string, params: Record<string, unknown> = {}) =>
        run(async () => (await axios.get<{ data: RaffleParticipant[]; meta: PageMeta }>(`red-envelopes/${id}/participants`, {params})).data)

    // Отказ сервера (например, мало покупателей) нужен самой форме розыгрыша, поэтому ошибка не глотается.
    const draw = async (id: number | string, winners: number, reserves: number): Promise<RaffleDraw> =>
        (await axios.post<{ data: RaffleDraw }>(`red-envelopes/${id}/draw`, {winners, reserves})).data.data

    const getDraws = (id: number | string) =>
        run(async () => (await axios.get<{ data: RaffleDraw[] }>(`red-envelopes/${id}/draws`)).data.data)

    return {
        sending, getEnvelopes, getEnvelope, createEnvelope, updateEnvelope, deleteEnvelope, toggleActive, getIssues,
        revokeIssue, keepIssue, getIssuesForOrder, searchPromoCodes, uploadEmailImage, previewLetter,
        getParticipants, draw, getDraws,
    }
}
