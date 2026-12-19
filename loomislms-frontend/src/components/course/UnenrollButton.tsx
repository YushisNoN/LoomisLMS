import { useId, useRef, useState } from 'react'
import Button from '../ui/Button'

export default function UnenrollButton({ courseId, title, onUnenrolled }: {
    courseId: string
    title: string
    onUnenrolled: () => void
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const titleId = useId()
    const descriptionId = useId()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    async function unenroll() {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            const response = await fetch(`http://localhost:8080/api/courses/${courseId}/enroll`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            })
            if (!response.ok) throw new Error('Не удалось отписаться от курса')
            dialog.current?.close()
            onUnenrolled()
        } catch {
            setError('Не удалось отписаться от курса. Попробуй ещё раз.')
        } finally {
            setBusy(false)
        }
    }

    return <>
        <Button size="sm" variant="ghost" className="hover:text-rose-300" onClick={() => {
            setError('')
            dialog.current?.showModal()
        }}>Отписаться от курса</Button>
        <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
            onCancel={event => { if (busy) event.preventDefault() }}
            className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-white/10 bg-[#151522] p-6 text-white backdrop:bg-black/70">
            <h2 id={titleId} className="text-lg font-semibold">Отписаться от курса?</h2>
            <p id={descriptionId} className="mt-3 text-sm text-gray-300">
                «{title}» исчезнет из списка моих курсов. Результаты и комментарии сохранятся.
            </p>
            {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Остаться</Button>
                <Button variant="danger" disabled={busy} onClick={() => void unenroll()}>{busy ? 'Отписываем…' : 'Отписаться'}</Button>
            </div>
        </dialog>
    </>
}
