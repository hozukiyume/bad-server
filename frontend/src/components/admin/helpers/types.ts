import { IProduct } from '../../../utils/types'

export interface ProductFormValues
    extends Pick<IProduct, 'title' | 'description' | 'price'> {}

export type FilterValue = string | number | { value: string } | undefined // значение фильтра: либо простое поле ввода, либо выбранный пункт селекта