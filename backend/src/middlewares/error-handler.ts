import { ErrorRequestHandler } from 'express'
import { MulterError } from 'multer'

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    // Ошибки загрузки файлов (слишком большой, неверное поле и т.п.) отдаём как 400 с общим комментарием
    if (err instanceof MulterError) {
        res.status(400).send({ message: 'Некорректный файл' })
        return
    }

    // statusCode может прийти как строка или лежать в status - приводим его к числу и откатываемся к 500, если не получилось
    const statusCode = Number(err?.statusCode || err?.status) || 500
    if (statusCode >= 500) {
        // Только серверные ошибки попадают в лог, чтобы поток 4xx не забил диск - защита от DoS
        console.error(err instanceof Error ? err.stack : err)
    }

    // Текст ошибки 5xx может выдать версии и структуру приложения, поэтому задаём общий; 4xx - это наши собственные ошибки с понятными текстами, их показывать безопасно
    const message =
        statusCode >= 500 ? 'На сервере произошла ошибка' : String(err.message)

    res.status(statusCode).send({ message })
}

export default errorHandler
