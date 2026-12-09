import { NextFunction, Request, Response } from 'express'
import { unlink } from 'fs/promises'
import { constants } from 'http2'
import sharp from 'sharp'
import { UPLOAD } from '../config'
import BadRequestError from '../errors/bad-request-error'
import { ALLOWED_IMAGE_FORMATS } from '../middlewares/file'

// Удаляем файл, но не роняем обработчик, если файла уже нет
const removeFile = async (filePath: string) => {
    await unlink(filePath).catch(() => undefined)
}

export const uploadFile = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    if (!req.file) {
        return next(new BadRequestError('Файл не загружен'))
    }

    const { file } = req // достаём поле file из объекта

    try {
        // Если файл слишком маленький, это либо битый файл, либо пустой - удаляем, чтобы не занимал место в temp
        if (file.size < UPLOAD.minFileSize) {
            await removeFile(file.path)
            return next(
                new BadRequestError(
                    `Файл меньше допустимого размера (${UPLOAD.minFileSize} байт)`
                )
            )
        }

        // Расширение и MIME-тип можно подделать, поэтому проверяем содержимое файла с помощью sharp, который читает реальный формат, ширину и высоту
        const metadata = await sharp(file.path).metadata()
        // Проверяем что формат распознан, есть в белом списке и имеет размеры, т.е. является реальной картинкой
        if (
            !metadata.format ||
            !ALLOWED_IMAGE_FORMATS.includes(metadata.format) ||
            !metadata.width ||
            !metadata.height
        ) {
            await removeFile(file.path)
            return next(new BadRequestError('Загруженный файл не изображение'))
        }

        return res.status(constants.HTTP_STATUS_CREATED).send({
            // Путь собираем из UPLOAD.path конфига, а не из process.env напрямую
            fileName: `/${UPLOAD.path}/${file.filename}`,
            originalName: file.originalname,
        })
    } catch {
        // sharp падает на не-картинках - это тоже «не изображение»; такой файл обязательно удаляем
        await removeFile(file.path)
        return next(new BadRequestError('Загруженный файл не изображение'))
    }
}

export default uploadFile
