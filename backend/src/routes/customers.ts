import { Router } from 'express'
import {
    deleteCustomer,
    getCustomerById,
    getCustomers,
    updateCustomer,
} from '../controllers/customers'
import { roleGuardMiddleware } from '../middlewares/auth'
import {
    validateCustomersQuery,
    validateUserId,
    validateUserUpdateBody,
} from '../middlewares/validations'
import { Role } from '../models/user'

const customerRouter = Router()

customerRouter.use(roleGuardMiddleware(Role.Admin)) // клиентская база доступна только администратору
customerRouter.get('/', validateCustomersQuery, getCustomers) // проверяем параметры пагинации и сортировки
customerRouter.get('/:id', validateUserId, getCustomerById) // проверяем, что :id - валидный ObjectId, иначе Mongoose бросит CastError, и клиент получит 500 вместо понятной ошибки
customerRouter.patch('/:id', validateUserId, validateUserUpdateBody, updateCustomer) // проверяем id и тело запроса - исключаем подмену роли и токена
customerRouter.delete('/:id', validateUserId, deleteCustomer) // проверяем id перед удалением

export default customerRouter
