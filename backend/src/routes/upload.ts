import { Router } from 'express'
import { uploadFile } from '../controllers/upload'
import fileMiddleware from '../middlewares/file'
import { roleGuardMiddleware } from '../middlewares/auth'
import { Role } from '../models/user'

const uploadRouter = Router()

uploadRouter.post('/', roleGuardMiddleware(Role.Admin), fileMiddleware.single('file'), uploadFile) // загружать файлы раньше мог любой авторизованный пользователь, а теперь только админ - только он может создавать товары

export default uploadRouter
