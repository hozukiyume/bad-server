import { useEffect } from 'react'

type UseOutsideClickClose = {
    isOpen: boolean
    onChange: (newValue: boolean) => void
    onClose?: () => void
    rootRef: React.RefObject<HTMLDivElement>
}

export const useOutsideClickClose = ({
    isOpen,
    rootRef,
    onClose,
    onChange,
}: UseOutsideClickClose) => {
    useEffect(() => {
        const handleClick = (event: MouseEvent) => {
            const { target } = event
            if (target instanceof Node && !rootRef.current?.contains(target)) {
                isOpen && onClose?.()
                onChange?.(false)
            }
        }

        window.addEventListener('mousedown', handleClick)

        return () => {
            window.removeEventListener('mousedown', handleClick)
        }
    // rootRef не в зависимостях: useRef возвращает стабильный объект и добавление ничего не меняет; а isOpen/onClose/onChange - меняются и без них обработчик использовал бы устаревшие значения
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [onClose, onChange, isOpen])
}
