import { doubleCsrf } from 'csrf-csrf'
import { Request } from 'express'
import { CSRF } from '../config'

// doubleCsrf обеспечивает двойную защиту, возвращая две вещи: doubleCsrfProtection (проверяет токен в запросах) и generateCsrfToken (выдаёт токен фронту)
const { doubleCsrfProtection, generateCsrfToken } = doubleCsrf({
    // Секрет для подписи токена - должен быть постоянным (не меняться на каждый запрос), иначе все выданные ранее токены станут невалидными
    getSecret: () => CSRF.secret,
    // Gривязываем токен к идентификатору - IP клиента
    getSessionIdentifier: (req: Request) => req.ip ?? '',
    // Имя cookie, в которой сервер хранит подписанный токен
    cookieName: CSRF.cookieName,
    cookieOptions: CSRF.cookieOptions,
    // Размер случайной части токена в байтах
    size: 32,
    // GET, HEAD, OPTIONS ничего не меняют, поэтому CSRF им не нужен, а их проверка сломает обычную навигацию и CORS preflight
    ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],
    // Токен фронт присылает в заголовке x-csrf-token; читать токен из cookie нельзя - тогда подделанная cookie автоматически станет 'валидной' и защиты не будет
    getCsrfTokenFromRequest: (req: Request) => req.headers['x-csrf-token'],
})

export { doubleCsrfProtection, generateCsrfToken }