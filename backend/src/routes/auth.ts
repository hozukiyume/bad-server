import { Router } from 'express'
import {
    getCsrfToken,
    getCurrentUser,
    getCurrentUserRoles,
    login,
    logout,
    refreshAccessToken,
    register,
    updateCurrentUser,
} from '../controllers/auth'
import auth from '../middlewares/auth'
import {
    validateAuthentication,
    validateUserBody,
    validateUserUpdateBody,
} from '../middlewares/validations'

const authRouter = Router()

authRouter.get('/csrf-token', getCsrfToken) // фронт запрашивает CSRF-токен перед критичными формами; роут не защищён auth - токен нужен и тем, кто ещё не вошёл (для логина/регистрации), и CSRF - иначе получился бы замкнутый круг (токен нужен, чтобы получить токен)
authRouter.get('/user', auth, getCurrentUser)
authRouter.patch('/me', auth, validateUserUpdateBody, updateCurrentUser) // белый список полей - только name/email/phone, чтобы не дать клиенту повысить себе права
authRouter.get('/user/roles', auth, getCurrentUserRoles)
authRouter.post('/login', validateAuthentication, login) // проверка email и password до поиска пользователя по учётным данным - отсекаем мусор и объекты (NoSQL-инъекции) до запроса в базу
authRouter.get('/token', refreshAccessToken)
authRouter.get('/logout', logout)
authRouter.post('/register', validateUserBody, register) // проверка name/email/password при регистрации

export default authRouter
