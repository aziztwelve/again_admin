/**
 * Срок действия акций, промокодов и скидок хранится московским временем и ходит между админкой и сервером
 * строкой без часового пояса: «2026-12-23T18:45:00». Через `new Date(...)` её пропускать нельзя: браузер
 * в другом поясе сдвинет время.
 */

/** Сегодняшний день в Москве: «2026-12-23». */
export function moscowToday(): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Moscow',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

/** Приводит ввод «9:5», «0905», «9.05», «9» к «09:05»; если это не время — null. */
export function normalizeTime(input: string): string | null {
    const match = input.trim().match(/^(\d{1,2})(?:[:.\s](\d{1,2})|(\d{2}))?$/);
    if (!match) return null;

    const hours = Number(match[1]);
    const minutes = Number(match[2] ?? match[3] ?? 0);
    if (hours > 23 || minutes > 59) return null;

    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Окончание позже начала. Строки одного формата сравниваются как есть; пустая дата не ограничивает. */
export function isEndAfterStart(start?: string | null, end?: string | null): boolean {
    return !start || !end || end.slice(0, 19) > start.slice(0, 19);
}
