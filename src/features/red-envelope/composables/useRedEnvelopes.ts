import {ref} from 'vue'
import axios from 'axios'
import {useErrorHandler} from '@/composables/useErrorHandler'
import {useSuccessHandler} from '@/composables/useSuccessHandler'
import type {PageMeta, RedEnvelope, RedEnvelopeForm, RedEnvelopeIssue} from '../types'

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

    const updateEnvelope = (id: number | string, form: RedEnvelopeForm) =>
        run(async () => {
            const res = await axios.put<{ data: RedEnvelope; message?: string }>(`red-envelopes/${id}`, form)
            useSuccessHandler().showSuccess(res, 'Конверт сохранён')
            return res.data.data
        })

    const toggleActive = (id: number | string) =>
        run(async () => {
            const res = await axios.post<{ data: RedEnvelope; message?: string }>(`red-envelopes/${id}/toggle-active`)
            useSuccessHandler().showSuccess(res)
            return res.data.data
        })

    const getIssues = (id: number | string, params: Record<string, unknown> = {}) =>
        run(async () => (await axios.get<{ data: RedEnvelopeIssue[]; meta: PageMeta }>(`red-envelopes/${id}/issues`, {params})).data)

    return {sending, getEnvelopes, getEnvelope, updateEnvelope, toggleActive, getIssues}
}
