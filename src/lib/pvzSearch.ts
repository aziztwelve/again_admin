/**
 * Поиск пункта выдачи по строке из окна выбора ПВЗ.
 *
 * Покупатель вводит адрес как угодно: «Бабакина, 4а», «бабакина 4a» (латинская «a»), «ул Бабакина 4А».
 * Прежний поиск искал точную подстроку в адресе, который хранится как «Химки улица Бабакина 4А», и из-за
 * запятой, латинской буквы или другого порядка слов не находил существующий пункт.
 *
 * Строки приводятся к одному виду: нижний регистр, «ё» как «е», латинские буквы, похожие на русские,
 * заменены русскими, знаки препинания стали пробелами. Пункт подходит, если в его названии и адресе
 * встречается каждое слово запроса, в любом порядке.
 */
const LATIN_TO_CYRILLIC: Record<string, string> = {
    a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у',
}

export const normalizePvzText = (value: unknown): string =>
    String(value ?? '')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[a-z]/g, (letter) => LATIN_TO_CYRILLIC[letter] ?? letter)
        .replace(/[^a-zа-я0-9]+/g, ' ')
        .trim()

export const matchesPvzSearch = (query: string, ...texts: unknown[]): boolean => {
    const words = normalizePvzText(query).split(' ').filter(Boolean)
    if (!words.length) return true

    const haystack = normalizePvzText(texts.join(' '))

    return words.every((word) => haystack.includes(word))
}
