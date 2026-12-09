import crypto from 'crypto'
import { NextFunction, Request, Response } from 'express'
import { constants } from 'http2'
import jwt, { JwtPayload } from 'jsonwebtoken'
import { Error as MongooseError, Types } from 'mongoose'
import { REFRESH_TOKEN } from '../config'
import BadRequestError from '../errors/bad-request-error'
import ConflictError from '../errors/conflict-error'
import NotFoundError from '../errors/not-found-error'
import UnauthorizedError from '../errors/unauthorized-error'
import { generateCsrfToken } from '../middlewares/csrf'
import User from '../models/user'

// GET /auth/csrf-token - фронт получает CSRF-токен перед критичными формами; токен ставится в cookie и возвращается в теле (заголовок x-csrf-token)
const getCsrfToken = (req: Request, res: Response) =>
    res.json({ csrfToken: generateCsrfToken(req, res) })

// POST /auth/login
const login = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { email, password } = req.body
        const user = await User.findUserByCredentials(email, password)
        const accessToken = user.generateAccessToken()
        const refreshToken = await user.generateRefreshToken()
        res.cookie(
            REFRESH_TOKEN.cookie.name,
            refreshToken,
            REFRESH_TOKEN.cookie.options
        )
        return res.json({
            success: true,
            user,
            accessToken,
        })
    } catch (err) {
        return next(err)
    }
}

// POST /auth/register
const register = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { email, password, name } = req.body
        const newUser = new User({ email, password, name })
        await newUser.save()
        const accessToken = newUser.generateAccessToken()
        const refreshToken = await newUser.generateRefreshToken()

        res.cookie(
            REFRESH_TOKEN.cookie.name,
            refreshToken,
            REFRESH_TOKEN.cookie.options
        )
        return res.status(constants.HTTP_STATUS_CREATED).json({
            success: true,
            user: newUser,
            accessToken,
        })
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            return next(new BadRequestError(error.message))
        }
        if (error instanceof Error && error.message.includes('E11000')) {
            return next(
                new ConflictError('Пользователь с таким email уже существует')
            )
        }
        return next(error)
    }
}

// GET /auth/user
const getCurrentUser = async (
    _req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Убираем промежуточную переменную userId - использовалась один раз; добавляем orFail - 404, если пользователь удалён после выдачи токена
        const user = await User.findById(res.locals.user._id).orFail(
            () =>
                new NotFoundError(
                    'Пользователь по заданному id отсутствует в базе'
                )
        )
        return res.json({ user, success: true }) // добавляем return - чтобы после отправки ответа функция точно завершилась
    } catch (error) {
        return next(error)
    }
}

// Упрощённая сигнатура - принимает только req, возвращает пользователя или бросает ошибку
const deleteRefreshTokenInUser = async (req: Request) => {
    const rfTkn = req.cookies[REFRESH_TOKEN.cookie.name]

    // Проверка типа - cookie может быть массивом или объектом при подмене
    if (!rfTkn || typeof rfTkn !== 'string') {
        throw new UnauthorizedError('Не валидный токен')
    }

    let decodedRefreshTkn: JwtPayload
    try {
        // jwt.verify бросает исключение на битом/просроченном токене; раньше без try/catch это уходило в error-handler как 500, теперь ловим и отдаём 401
        decodedRefreshTkn = jwt.verify(
            rfTkn,
            REFRESH_TOKEN.secret
        ) as JwtPayload
    } catch {
        throw new UnauthorizedError('Не валидный токен')
    }

    // Идентификатор из токена проверяется и приводится к ObjectId, для предотвращения NoSQL-инъекции в findOne с операторами $ne и т.п., если бы токен удалось подделать или поле оказалось не строкой
    if (!Types.ObjectId.isValid(String(decodedRefreshTkn._id))) {
        throw new UnauthorizedError('Не валидный токен')
    }

    const user = await User.findOne({
        _id: new Types.ObjectId(String(decodedRefreshTkn._id)),
    }).orFail(() => new UnauthorizedError('Пользователь не найден в базе'))

    const rTknHash = crypto
        .createHmac('sha256', REFRESH_TOKEN.secret)
        .update(rfTkn)
        .digest('hex')

    // Проверка, что токен есть в списке пользователя, чтобы logout/refresh не проходил если токен уже отозван
    if (!user.tokens.some((tokenObj) => tokenObj.token === rTknHash)) {
        throw new UnauthorizedError('Не валидный токен')
    }

    user.tokens = user.tokens.filter((tokenObj) => tokenObj.token !== rTknHash)
    
    await user.save()

    return user
}

// GET /auth/logout
const logout = async (req: Request, res: Response, next: NextFunction) => {
    try {
        await deleteRefreshTokenInUser(req) // хелпер принимает только req и сам бросает ошибку при невалидном токене
        res.cookie(REFRESH_TOKEN.cookie.name, '', {
            ...REFRESH_TOKEN.cookie.options,
            maxAge: -1,
        })
        return res.status(200).json({ success: true }) // добавляем return - чтобы после ответа функция точно завершилась
    } catch (error) {
        return next(error)
    }
}

// GET /auth/token
const refreshAccessToken = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Ротация: старый refresh удалён в deleteRefreshTokenInUser, поэтому выдаём новый - украденный токен можно использовать только один раз
        const userWithRefreshTkn = await deleteRefreshTokenInUser(req)
        const accessToken = userWithRefreshTkn.generateAccessToken()
        const refreshToken = await userWithRefreshTkn.generateRefreshToken()
        res.cookie(
            REFRESH_TOKEN.cookie.name,
            refreshToken,
            REFRESH_TOKEN.cookie.options
        )
        return res.json({
            success: true,
            user: userWithRefreshTkn,
            accessToken,
        })
    } catch (error) {
        return next(error)
    }
}

// GET /auth/user/roles
const getCurrentUserRoles = async (
    _req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Роли уже лежат в res.locals.user - просто отдаём их
        return res.status(200).json(res.locals.user.roles)
    } catch (error) {
        return next(error)
    }
}

// PATCH /auth/me
const updateCurrentUser = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Раньше тело запроса целиком позволяло переписать roles, tokens и password и повысить себе права; теперь обновляем только разрешённые поля
        const { name, email, phone } = req.body
        const updatedUser = await User.findByIdAndUpdate(
            res.locals.user._id,
            {
                $set: {
                    ...(name && { name }),
                    ...(email && { email }),
                    ...(phone && { phone }),
                },
            },
            { new: true, runValidators: true } // применяем проверки схемы
        ).orFail(
            () =>
                new NotFoundError(
                    'Пользователь по заданному id отсутствует в базе'
                )
        )
        return res.status(200).json(updatedUser)
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            return next(new BadRequestError(error.message))
        }
        if (error instanceof Error && error.message.includes('E11000')) {
            return next(
                new ConflictError('Пользователь с таким email уже существует')
            )
        }
        return next(error)
    }
}

export {
    getCsrfToken,
    getCurrentUser,
    getCurrentUserRoles,
    login,
    logout,
    refreshAccessToken,
    register,
    updateCurrentUser,
}
