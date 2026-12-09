import { NextFunction, Request, Response } from 'express'
import fs from 'fs'
import path from 'path'

// Кэш на сутки (т.к. картинки товаров меняются редко, а отдаются часто) снижает нагрузку на сервер - защита от DDoS
const CACHE_CONTROL = 'public, max-age=86400'

export default function serveStatic(baseDir: string) {
    // Корень вычисляем один раз и в абсолютном виде, убираем '..' и приводим к абсолютному пути и дальше сравниваем именно с ним, а не с сырой строкой
    const root = path.resolve(baseDir)

    return (req: Request, res: Response, next: NextFunction) => {
        // Статика - только чтение, а POST/PUT/DELETE отдаём дальше по цепочке
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            return next()
        }

        let requestedPath: string
        try {
            // Express отдаёт req.path в percent-encoding, поэтому декодируем URL до проверок ('%2E%2E%2F' - это '../' в закодированном виде) и ловим битую строку '%' - защита от Path Traversal
            requestedPath = decodeURIComponent(req.path)
        } catch {
            return next()
        }

        // Нулевой байт обрывает строку в системных вызовах и обходит проверки пути - просто отсекаем
        if (requestedPath.includes('\0')) {
            return next()
        }

        // path.resolve схлопывает '..' и приводит к абсолютному пути, поэтому проверяем результат - он должен лежать внутри root
        const filePath = path.resolve(
            root,
            `.${path.posix.normalize(requestedPath)}`
        )
        if (filePath !== root && !filePath.startsWith(root + path.sep)) {
            return next() // не отдаём директорию
        }

        return fs.stat(filePath, (err, stats) => {
            // Заменяем stat на access - проверяем существование файла и что это именно файл, а не директория - директорию sendFile отдавать не должен
            if (err || !stats.isFile()) {
                return next()
            }
            res.setHeader('Cache-Control', CACHE_CONTROL)
            // sendFile сам отдаёт ответ; next - только при ошибке
            return res.sendFile(filePath, (sendErr) => {
                if (sendErr) {
                    next(sendErr)
                }
            })
        })
    }
}
