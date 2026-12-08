import { Request, Express } from 'express'
import { randomUUID } from 'crypto'
import multer, { FileFilterCallback } from 'multer'
import { mkdirSync } from 'fs'
import { extname, join } from 'path'
import { UPLOAD } from '../config'

type DestinationCallback = (error: Error | null, destination: string) => void
type FileNameCallback = (error: Error | null, filename: string) => void

// Расширение берём из списка разрешённых MIME-типов, а не из имени файла пользователя
const ALLOWED_TYPES: Record<string, string> = {
    'image/png': '.png',
    'image/jpg': '.jpg',
    'image/jpeg': '.jpeg',
    'image/gif': '.gif',
}

// Форматы для проверки содержимого через sharp (в upload.ts); svg сюда не входит т.к. может содержать <script> и исполняться в браузере (XSS)
export const ALLOWED_IMAGE_FORMATS = ['png', 'jpg', 'jpeg', 'gif']

// Один фиксированный каталог без склейки с вводом пользователя
const uploadDir = join(__dirname, `../public/${UPLOAD.tempPath}`)

const storage = multer.diskStorage({
    destination: (
        _req: Request,
        _file: Express.Multer.File,
        cb: DestinationCallback
    ) => {
        mkdirSync(uploadDir, { recursive: true }) // создаём папку если её ещё нет (recursive - всю цепочку); а если папка уже есть - mkdirSync ничего не делает и не падает
        cb(null, uploadDir) // сообщаем multer что ошибки нет и сохраняем файл в uploadDir
    },

    filename: (
        _req: Request,
        file: Express.Multer.File,
        cb: FileNameCallback
    ) => {
        // Пользователь не должен иметь возможность управлять именем и расширением файла, поэтому задаём имя как случайный UUID + расширение из белого списка - защита от Path Traversal
        const ext = ALLOWED_TYPES[file.mimetype] ?? extname(file.originalname).toLowerCase()
        cb(null, `${randomUUID()}${ext}`)
    },
})

const fileFilter = (
    _req: Request,
    file: Express.Multer.File,
    cb: FileFilterCallback
) => cb(null, file.mimetype in ALLOWED_TYPES) // быстрый фильтр по MIME

export default multer({
    storage,
    fileFilter,
    // Устанавливаем лимиты для защиты от DoS
    limits: {
        fileSize: UPLOAD.maxFileSize, // максимум размера файла (10 МБ)
        files: 1, // не больше одного файла
        fields: 10, // не больше 10 текстовых полей
        fieldNameSize: 100, // максимальная длина имени поля
        fieldSize: 1024, // максимальный размер значения поля
    },
})
