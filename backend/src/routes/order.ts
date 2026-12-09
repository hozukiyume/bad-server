import { Router } from 'express'
import {
    createOrder,
    deleteOrder,
    getOrderByNumber,
    getOrderCurrentUserByNumber,
    getOrders,
    getOrdersCurrentUser,
    updateOrder,
} from '../controllers/order'
import { roleGuardMiddleware } from '../middlewares/auth'
import {
    validateOrderBody,
    validateOrderId,
    validateOrderNumber,
    validateOrderStatusBody,
    validateOrdersQuery,
} from '../middlewares/validations'
import { Role } from '../models/user'

const orderRouter = Router()

orderRouter.post('/', validateOrderBody, createOrder) // создание заказа проверяем до контроллера
orderRouter.get('/all/me', validateOrdersQuery, getOrdersCurrentUser) // свои заказы: проверяем пагинацию и сортировку, иначе ?limit=1000000 выгрузит всю историю
orderRouter.get('/me/:orderNumber', validateOrderNumber, getOrderCurrentUserByNumber) // свой заказ по номеру: проверяем, что номер - целое ≥ 1, иначе строка даст CastError в Mongoose
orderRouter.get('/all', roleGuardMiddleware(Role.Admin), validateOrdersQuery, getOrders) // список всех заказов - только для админа, и валидация запроса
orderRouter.get('/:orderNumber', roleGuardMiddleware(Role.Admin), validateOrderNumber, getOrderByNumber) // любой заказ по номеру - только для админа, и валидация номера
orderRouter.patch('/:orderNumber', roleGuardMiddleware(Role.Admin), validateOrderNumber, validateOrderStatusBody, updateOrder) // смена статуса - только для админа; тело содержит только статус, и он должен быть из белого списка
orderRouter.delete('/:id', roleGuardMiddleware(Role.Admin), validateOrderId, deleteOrder) // удаление — только для админа; id проверяется как ObjectId

export default orderRouter
