import { useEffect } from 'react'

type UseEnterSubmit = {
    onChange: React.Dispatch<React.SetStateAction<boolean>>
    placeholderRef: React.RefObject<HTMLDivElement>
}

export const useEnterSubmit = ({
    placeholderRef,
    onChange,
}: UseEnterSubmit) => {
    useEffect(() => {
        const placeholderEl = placeholderRef.current
        if (!placeholderEl) return

        const handleEnterKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Enter') {
                onChange((isOpen: boolean) => !isOpen)
            }
        }
        placeholderEl.addEventListener('keydown', handleEnterKeyDown)

        return () => {
            placeholderEl.removeEventListener('keydown', handleEnterKeyDown)
        }
    // Эффект должен сработать один раз при монтировании - повесить keydown на placeholderEl и снять при размонтировании; placeholderRef и onChange стабильны - добавление их в зависимости не нужно и может вызвать лишние срабатывания
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
}
