import sanitizeHtml from 'sanitize-html'

// Пользовательские поля не должны содержать HTML-разметку - защита от XSS
export default function sanitizeText(value: string): string {
    return sanitizeHtml(value, {
        allowedTags: [], // разрешённых тегов нет
        allowedAttributes: {}, // атрибуты тоже не разрешены
        disallowedTagsMode: 'recursiveEscape', // запрещённый тег и всё его содержимое экранируется (превращается в текст), а не удаляется
    }).trim() // убираем лишние пробелы по краям
}