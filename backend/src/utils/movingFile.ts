import { existsSync, mkdirSync, renameSync } from 'fs'
import { basename, join, resolve } from 'path'

function movingFile(imagePath: string, from: string, to: string) {
    const fileName = basename(imagePath)
    const imagePathTemp = resolve(from, fileName) // resolve строит абсолютный путь от папки from
    const imagePathPermanent = join(to, fileName)

    // Проверяем, что итоговый путь остался внутри from - второй слой защиты от Path Traversal
    if (!imagePathTemp.startsWith(resolve(from))) {
        throw new Error('Ошибка при сохранении файла')
    }

    mkdirSync(to, { recursive: true })
    if (!existsSync(imagePathTemp)) {
        throw new Error('Ошибка при сохранении файла')
    }

    renameSync(imagePathTemp, imagePathPermanent) // раньше был асинхронный вызов rename с колбэком; ошибка внутри колбэка - uncaught exception, роняло процесс, поэтому меняем на синхронный вызов renameSync - он бросает исключение, которое ловит контроллер и отдаёт клиенту - защита от DoS
}

export default movingFile
