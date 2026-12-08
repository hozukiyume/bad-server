import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Outlet, useNavigate } from 'react-router-dom'
import { useActionCreators } from '../../services/hooks'
import { userActions, userSelectors } from '../../services/slice/user'
import { AppRoute } from '../../utils/constants'

export default function AdminPage() {
    const { checkUserRoles } = useActionCreators(userActions)
    const isAdmin = useSelector(userSelectors.isAdmin)
    const [loading, setLoading] = useState(true)
    const navigate = useNavigate()

    useEffect(() => {
        checkUserRoles().finally(() => {
            setLoading(false)
        })
    // Эффект должен сработать один раз при монтировании - проверить роли; setLoading и checkUserRoles стабильны - добавление в зависимости не нужно т.к. может вызвать бесконечный цикл при изменении
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (!loading && !isAdmin) {
            navigate(AppRoute.Main)
        }
    }, [loading, isAdmin, navigate])

    return <Outlet />
}
