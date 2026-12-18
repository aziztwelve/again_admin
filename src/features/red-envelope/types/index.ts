// Акция «Красный конверт»: типы ответов админского API (/api/red-envelopes).

export interface RedEnvelopePromoCode {
    id: number
    code: string
    discount_amount: string
    discount_type: 'fixed' | 'percentage'
    starts_at?: string | null
    expires_at?: string | null
    min_order_amount?: string | null
    is_active?: boolean
}

export interface RedEnvelopeGift {
    id: number
    promo_code_id: number
    weight: number
    drop_limit: number | null
    drops_count: number
    share_percent: number
    exhausted: boolean
    email_subject: string | null
    email_preheader: string | null
    email_intro: string | null
    email_body: string | null
    email_signoff: string | null
    email_image: string | null
    promo_code: RedEnvelopePromoCode | null
}

export interface RedEnvelope {
    id: number
    name: string
    description: string | null
    starts_at: string | null
    ends_at: string | null
    paid_grace_minutes: number
    is_active: boolean
    min_order_amount: string
    email_link_url: string | null
    email_button_label: string | null
    email_prize_text: string | null
    email_footnote: string | null
    gifts: RedEnvelopeGift[]
    gifts_count?: number
    issued_count?: number
    no_gift_count?: number
    revoked_count?: number
}

export type RedEnvelopeForm = Omit<RedEnvelope, 'id' | 'gifts' | 'gifts_count' | 'issued_count' | 'no_gift_count' | 'revoked_count'>

export type RedEnvelopeIssueStatus = 'issued' | 'no_gift' | 'revoked'

export interface RedEnvelopeIssue {
    id: number
    status: RedEnvelopeIssueStatus
    order_id: number
    order_number: string | number
    order_amount: string | null
    client_id: number | null
    client_name: string | null
    client_email: string | null
    email: string | null
    email_status: string | null
    promo_code: string | null
    amount: string | null
    used: boolean
    keep: boolean
    note: string | null
    issued_at: string | null
    revoked_at: string | null
    revoke_reason: string | null
}

export interface PageMeta {
    page: number
    total: number
    per_page: number
}
