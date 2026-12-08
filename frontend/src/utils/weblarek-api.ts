import { API_URL, CDN_URL } from '@constants'

import {
    ICustomerPaginationResult,
    ICustomerResult,
    IFile,
    IOrder,
    IOrderPaginationResult,
    IOrderResult,
    IProduct,
    IProductPaginationResult,
    ServerResponse,
    StatusType,
    UserLoginBodyDto,
    UserRegisterBodyDto,
    UserResponse,
    UserResponseToken,
} from '@types'
import { getCookie, setCookie } from './cookie'

export const enum RequestStatus {
    Idle = 'idle',
    Loading = 'loading',
    Success = 'success',
    Failed = 'failed',
}

export type ApiListResponse<Type> = {
    total: number
    items: Type[]
}

class Api {
    private readonly baseUrl: string
    protected options: RequestInit

    constructor(baseUrl: string, options: RequestInit = {}) {
        this.baseUrl = baseUrl
        this.options = {
            headers: {
                ...((options.headers as object) ?? {}),
            },
        }
    }

    protected handleResponse<T>(response: Response): Promise<T> {
        return response.ok
            ? response.json()
            : response
                  .json()
                  .then((err) =>
                      Promise.reject({ ...err, statusCode: response.status })
                  )
    }

    // CSRF-токен нужен на каждый изменяющий запрос (POST/PATCH/DELETE)- получаем его один раз и храним здесь, чтобы не запрашивать заново; при 403 (токен невалидный) - сбрасываем и получаем новый
    private csrfToken: string | null = null

    // Методы, которые не меняют состояние и CSRF им не нужен - бэкенд (doubleCsrfProtection) их пропускает
    private static readonly safeMethods = ['GET', 'HEAD', 'OPTIONS']

    private fetchCsrfToken = async (): Promise<string> => {
        // Бэкенд выдаёт токен - кладёт его в cookie и возвращает в теле
        const res = await fetch(`${this.baseUrl}/auth/csrf-token`, {
            method: 'GET',
            credentials: 'include', // чтобы cookie ушла с запросом и вернулась
        })
        const { csrfToken } = await this.handleResponse<{ csrfToken: string }>(res)
        this.csrfToken = csrfToken
        return csrfToken
    }

    protected async request<T>(
        endpoint: string,
        options: RequestInit,
        retryCsrf = true // если false - значит «повторить уже пробовали» - защита от бесконечного retry
    ): Promise<T> {
        const method = (options.method ?? 'GET').toUpperCase()
        // Меняет ли запрос данные? Если да - нужен CSRF-токен (POST/PATCH/DELETE требуют CSRF, GET/HEAD/OPTIONS - нет)
        const needsCsrf = !Api.safeMethods.includes(method)

        try {
            // Собираем заголовки - общие и конкретного запроса
            const headers: Record<string, string> = {
                ...((this.options.headers as Record<string, string>) ?? {}),
                ...((options.headers as Record<string, string>) ?? {}),
            }

            if (needsCsrf) {
                // Берём токен из кеша или запрашиваем новый
                headers['X-CSRF-Token'] =
                    this.csrfToken ?? (await this.fetchCsrfToken())
            }

            const res = await fetch(`${this.baseUrl}${endpoint}`, {
                ...options,
                headers,
                credentials: needsCsrf ? 'include' : options.credentials, // чтобы CSRF-cookie уходила с запросом
            })

            // 403 - токен не валидный; пробуем один раз - сбрасываем токен, получаем новый, повторяем запрос; false при повторе - чтобы не зациклиться, если и новый не сработает
            if (res.status === 403 && needsCsrf && retryCsrf) {
                this.csrfToken = null
                await this.fetchCsrfToken()
                return await this.request<T>(endpoint, options, false)
            }

            return await this.handleResponse<T>(res)
        } catch (error) {
            return Promise.reject(error)
        }
    }

    private refreshToken = () => {
        return this.request<UserResponseToken>('/auth/token', {
            method: 'GET',
            credentials: 'include',
        })
    }

    protected requestWithRefresh = async <T>(
        endpoint: string,
        options: RequestInit
    ) => {
        try {
            return await this.request<T>(endpoint, options)
        } catch (error) {
            const refreshData = await this.refreshToken()
            if (!refreshData.success) {
                return Promise.reject(refreshData)
            }
            setCookie('accessToken', refreshData.accessToken)
            return await this.request<T>(endpoint, {
                ...options,
                headers: {
                    ...options.headers,
                    Authorization: `Bearer ${getCookie('accessToken')}`,
                },
            })
        }
    }
}

export interface IWebLarekAPI {
    getProductList: (
        filters: Record<string, unknown>
    ) => Promise<IProductPaginationResult>
    getProductItem: (id: string) => Promise<IProduct>
    createOrder: (order: IOrder) => Promise<IOrderResult>
}

export class WebLarekAPI extends Api implements IWebLarekAPI {
    readonly cdn: string

    constructor(cdn: string, baseUrl: string, options?: RequestInit) {
        super(baseUrl, options)
        this.cdn = cdn
    }

    getProductItem = (id: string): Promise<IProduct> => {
        return this.request<IProduct>(`/product/${id}`, { method: 'GET' }).then(
            (data: IProduct) => ({
                ...data,
                image: {
                    ...data.image,
                    fileName: this.cdn + data.image.fileName,
                },
            })
        )
    }

    getProductList = (
        filters: Record<string, unknown> = {}
    ): Promise<IProductPaginationResult> => {
        const queryParams = new URLSearchParams(
            filters as Record<string, string>
        ).toString()
        return this.request<IProductPaginationResult>(
            `/product?${queryParams}`,
            {
                method: 'GET',
            }
        ).then((data) => ({
            ...data,
            items: data.items.map((item) => ({
                ...item,
                image: {
                    ...item.image,
                    fileName: this.cdn + item.image.fileName,
                },
            })),
        }))
    }

    createOrder = (order: IOrder): Promise<IOrderResult> => {
        return this.requestWithRefresh<IOrderResult>('/order', {
            method: 'POST',
            body: JSON.stringify(order),
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getCookie('accessToken')}`,
            },
        }).then((data: IOrderResult) => data)
    }

    updateOrderStatus = (
        status: StatusType,
        orderNumber: string
    ): Promise<IOrderResult> => {
        return this.requestWithRefresh<IOrderResult>(`/order/${orderNumber}`, {
            method: 'PATCH',
            body: JSON.stringify({ status }),
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getCookie('accessToken')}`,
            },
        })
    }

    getAllOrders = (
        filters: Record<string, unknown> = {}
    ): Promise<IOrderPaginationResult> => {
        const queryParams = new URLSearchParams(
            filters as Record<string, string>
        ).toString()
        return this.requestWithRefresh<IOrderPaginationResult>(
            `/order/all?${queryParams}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${getCookie('accessToken')}`,
                },
            }
        )
    }

    getCurrentUserOrders = (
        filters: Record<string, unknown> = {}
    ): Promise<IOrderPaginationResult> => {
        const queryParams = new URLSearchParams(
            filters as Record<string, string>
        ).toString()
        return this.requestWithRefresh<IOrderPaginationResult>(
            `/order/all/me?${queryParams}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${getCookie('accessToken')}`,
                },
            }
        )
    }

    getOrderByNumber = (orderNumber: string): Promise<IOrderResult> => {
        return this.requestWithRefresh<IOrderResult>(`/order/${orderNumber}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${getCookie('accessToken')}` },
        })
    }

    getOrderCurrentUserByNumber = (
        orderNumber: string
    ): Promise<IOrderResult> => {
        return this.requestWithRefresh<IOrderResult>(
            `/order/me/${orderNumber}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${getCookie('accessToken')}`,
                },
            }
        )
    }

    loginUser = (data: UserLoginBodyDto) => {
        return this.request<UserResponseToken>('/auth/login', {
            method: 'POST',
            body: JSON.stringify(data),
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
        })
    }

    registerUser = (data: UserRegisterBodyDto) => {
        return this.request<UserResponseToken>('/auth/register', {
            method: 'POST',
            body: JSON.stringify(data),
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
        })
    }

    getUser = () => {
        return this.requestWithRefresh<UserResponse>('/auth/user', {
            method: 'GET',
            headers: { Authorization: `Bearer ${getCookie('accessToken')}` },
        })
    }

    getUserRoles = () => {
        return this.requestWithRefresh<string[]>('/auth/user/roles', {
            method: 'GET',
            headers: { Authorization: `Bearer ${getCookie('accessToken')}` },
        })
    }

    getAllCustomers = (
        filters: Record<string, unknown> = {}
    ): Promise<ICustomerPaginationResult> => {
        const queryParams = new URLSearchParams(
            filters as Record<string, string>
        ).toString()
        return this.requestWithRefresh<ICustomerPaginationResult>(
            `/customers?${queryParams}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${getCookie('accessToken')}`,
                },
            }
        )
    }

    getCustomerById = (idCustomer: string) => {
        return this.requestWithRefresh<ICustomerResult>(
            `/customers/${idCustomer}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${getCookie('accessToken')}`,
                },
            }
        )
    }

    logoutUser = () => {
        return this.request<ServerResponse<unknown>>('/auth/logout', {
            method: 'GET',
            credentials: 'include',
        })
    }

    createProduct = (data: Omit<IProduct, '_id'>) => {
        // console.log(data) - мусор от отладки, в продакшене засоряет консоль и может раскрывать данные (например, если в data что-то чувствительное)
        return this.requestWithRefresh<IProduct>('/product', {
            method: 'POST',
            body: JSON.stringify(data),
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getCookie('accessToken')}`,
            },
        }).then((data: IProduct) => ({
            ...data,
            image: {
                ...data.image,
                fileName: this.cdn + data.image.fileName,
            },
        }))
    }

    uploadFile = (data: FormData) => {
        return this.requestWithRefresh<IFile>('/upload', {
            method: 'POST',
            body: data,
            headers: {
                Authorization: `Bearer ${getCookie('accessToken')}`,
            },
        }).then((data) => ({
            ...data,
            fileName: data.fileName,
        }))
    }

    updateProduct = (data: Partial<Omit<IProduct, '_id'>>, id: string) => {
        return this.requestWithRefresh<IProduct>(`/product/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data),
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getCookie('accessToken')}`,
            },
        }).then((data: IProduct) => ({
            ...data,
            image: {
                ...data.image,
                fileName: this.cdn + data.image.fileName,
            },
        }))
    }

    deleteProduct = (id: string) => {
        return this.requestWithRefresh<IProduct>(`/product/${id}`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${getCookie('accessToken')}`,
            },
        })
    }
}

export default new WebLarekAPI(CDN_URL, API_URL)
