import { errors } from 'celebrate'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import 'dotenv/config'
import express, { json, urlencoded } from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import path from 'path'
import { BODY_LIMIT, DB_ADDRESS, ORIGIN_ALLOW, PORT } from './config'
import errorHandler from './middlewares/error-handler'
import rateLimiter from './middlewares/rate-limiter'
import serveStatic from './middlewares/serverStatic'
import routes from './routes'

const app = express()

app.set('trust proxy', 1) // rate limiting за nginx - доверяем одному прокси, иначе rate limiter будет видеть один и тот же IP nginx и считать всех пользователей одним клиентом
app.disable('x-powered-by') // скрываем версию Express для предотвращения появления сообщений об ошибках, выдающих внутреннюю информацию о системе - защита от DDoS

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })) // защитные HTTP-заголовки (XSS, clickjacking, mime-sniffing); cross-origin для загрузки статики (картинок) фронтендом на другом origin
app.use(cors({ origin: ORIGIN_ALLOW, credentials: true })) // разрешаем только origin из конфига - ORIGIN_ALLOW для защиты от CSRF (ограничение источников); credentials - для cookies (в т.ч. CSRF-токен и JWT в cookie), чтобы передавать их между фронтом и бэком на разных портах/доменах
app.use(cookieParser())

app.use(serveStatic(path.join(__dirname, 'public'))) // статика отдаётся до лимитера - картинки (часто запрашиваемые ресурсы) кешируются чтобы не расходовать лимит запросов (DDoS)

app.use(rateLimiter) // лимит запросов на API для защиты от DDoS
app.use(urlencoded({ extended: false, limit: BODY_LIMIT })) // limit для защиты от переполнения буфера/памяти большими телами запроса, extended: false для уменьшения поверхности атаки (нет вложенных $, что снижает риск NoSQL-инъекций через вложенные $-операторы, и qs-уязвимостей)
app.use(json({ limit: BODY_LIMIT })) // тот же лимит и для JSON-тела

app.use(routes)
app.use(errors())
app.use(errorHandler)

const reconnectDelay = 3000 // пауза в миллисекундах между попытками подключиться к Mongo, если база ещё не поднята

// Улучшение устойчивости - процесс не падает при недоступной Mongo и ждёт подключения БД, т.к. Docker может стартовать раньше
const connectToDatabase = async (): Promise<void> => {
    try {
        await mongoose.connect(DB_ADDRESS)
    } catch {
        await new Promise((resolve) => {
            setTimeout(resolve, reconnectDelay)
        })
        await connectToDatabase()
    }
}

const bootstrap = async () => {
    await connectToDatabase()
    app.listen(PORT)
}

bootstrap()
