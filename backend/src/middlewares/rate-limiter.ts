import { NextFunction, Request, Response } from 'express'
import rateLimit from 'express-rate-limit'
import { RATE_LIMIT } from '../config'

// Эндпоинт, выдающий CSRF-токен, нужен перед каждой формой, не ходит в базу и должен быть доступен чаще остальных - поэтому у него отдельный, более щедрый лимит
const CSRF_TOKEN_PATH = '/auth/csrf-token'

// Основной лимит для всех API-запросов; если клиент превысил RATE_LIMIT.points за RATE_LIMIT.duration секунд, то получает 429 и сообщение
const apiLimiter = rateLimit({
    windowMs: RATE_LIMIT.duration * 1000, // окно в миллисекундах
    limit: RATE_LIMIT.points, // сколько запросов разрешено за окно
    standardHeaders: 'draft-7', // отдаём клиенту заголовки RateLimit-*
    legacyHeaders: false, // старые X-RateLimit-* не нужны
    skip: (req) => req.path === CSRF_TOKEN_PATH, // этот лимитер не должен трогать /auth/csrf-token - им занимается другой
    message: { message: 'Слишком много запросов, попробуйте позже' },
})

// Отдельный, более щедрый лимит только для выдачи CSRF-токена
const csrfTokenLimiter = rateLimit({
    windowMs: RATE_LIMIT.duration * 1000,
    limit: Math.max(RATE_LIMIT.points * 10, 100), // максимум из (points * 10) и 100, чтобы при маленьком общем лимите токенов всё равно хватало на нормальную работу
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path !== CSRF_TOKEN_PATH, // этот лимитер работает ТОЛЬКО с /auth/csrf-token, остальное пропускает
    message: { message: 'Слишком много запросов, попробуйте позже' },
})

// Общий middleware, который вызывается в app.ts; сначала проверяет запрос по токеновому лимитеру, потом по общему - так /auth/csrf-token получает свой лимит, а всё остальное - общий
const rateLimiter = (req: Request, res: Response, next: NextFunction) => {
    // Если лимиты отключены в конфиге - пропускаем запрос дальше
    if (!RATE_LIMIT.enabled) {
        next()
        return
    }
    // Проверка токеновым лимитером: если запрос не на /auth/csrf-token - этот лимитер его пропустит и вызовет колбэк без ошибки
    csrfTokenLimiter(req, res, (err?: unknown) => {
        if (err) {
            next(err)
            return
        }
        apiLimiter(req, res, next) // проверка общим лимитером: если запрос на /auth/csrf-token - этот лимитер его пропустит и запрос уйдёт дальше по цепочке middleware
    })
}

export default rateLimiter