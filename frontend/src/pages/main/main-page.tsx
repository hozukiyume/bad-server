import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import Card from '../../components/card/card'
import Gallery from '../../components/gallery/gallery'
import { useActionCreators } from '../../services/hooks'
import {
    productsActions,
    productsSelector,
} from '../../services/slice/products'

export default function MainPage() {
    const { getProducts } = useActionCreators(productsActions)
    useEffect(() => {
        getProducts({ limit: 10 }) // приводим к соответствию с PAGINATION.maxLimit на бэкенде
    // Эффект должен сработать один раз при монтировании - загрузить товары; getProducts стабилен - добавление в зависимости не нужно т.к. может вызвать бесконечный цикл
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const products = useSelector(productsSelector.selectProducts)

    return (
        <Gallery>
            {products.map((product) => (
                <Card key={product._id} dataCard={product} component={Link} />
            ))}
        </Gallery>
    )
}
