import { useEffect, useState, type FormEvent } from 'react'
import Button from '../ui/Button'
import type { TaskOutcome } from './lessonTasks'

type Attempt = { id: string; student: string; answer: string; accepted: boolean | null; feedback: string | null; submittedAt: string }
const textareaClass = 'w-full resize-y rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-sm'
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}`, 'Content-Type': 'application/json' })

export default function WrittenTask({ url, taskId, teacher = false, onOutcomeChange }: {
    url: string; taskId: string; teacher?: boolean; onOutcomeChange?: (taskId: string, outcome: TaskOutcome) => void
}) {
    const [attempts, setAttempts] = useState<Attempt[] | null>(null)
    const [answer, setAnswer] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [revision, setRevision] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        void fetch(url, { headers: headers(), signal: controller.signal })
            .then(async response => {
                if (!response.ok) throw new Error()
                const data: Attempt[] = await response.json()
                if (!controller.signal.aborted) { setAttempts(data); setError('') }
            }).catch(() => { if (!controller.signal.aborted) setError('Не удалось загрузить ответы') })
        return () => controller.abort()
    }, [revision, url])

    const pending = !teacher && attempts?.some(attempt => attempt.accepted === null)
    useEffect(() => {
        if (!pending) return
        const timer = window.setInterval(() => setRevision(value => value + 1), 10_000)
        return () => window.clearInterval(timer)
    }, [pending])

    const outcome = attempts?.some(attempt => attempt.accepted === true) ? 'PASSED'
        : attempts?.some(attempt => attempt.accepted === false) ? 'INCORRECT' : null
    useEffect(() => {
        if (!teacher && outcome) onOutcomeChange?.(taskId, outcome)
    }, [onOutcomeChange, outcome, teacher, taskId])

    async function post(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setBusy(true)
        setError('')
        try {
            const response = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify({ answer }) })
            if (!response.ok) throw new Error()
            const attempt: Attempt = await response.json()
            setAttempts(previous => [attempt, ...(previous ?? [])])
            setAnswer('')
            setRevision(value => value + 1)
        } catch { setError('Не удалось отправить ответ') }
        finally { setBusy(false) }
    }

    async function grade(event: FormEvent<HTMLFormElement>, id: string) {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setBusy(true)
        setError('')
        try {
            const response = await fetch(`${url}/${id}`, { method: 'PUT', headers: headers(),
                body: JSON.stringify({ accepted: data.get('verdict') === 'accepted', feedback: data.get('feedback') }),
            })
            if (!response.ok) throw new Error()
            const checked: Attempt = await response.json()
            setAttempts(previous => (previous ?? []).map(attempt => attempt.id === checked.id ? checked : attempt))
        } catch { setError('Не удалось сохранить проверку') }
        finally { setBusy(false) }
    }

    return <section className="mt-4 space-y-4">
        {!teacher && <form onSubmit={post} className="space-y-2">
            <label className="block text-sm">Ваш ответ
                <textarea value={answer} rows={5} maxLength={10_000} onChange={event => setAnswer(event.target.value)}
                    className={textareaClass} required />
            </label>
            <Button type="submit" size="sm" disabled={busy || !answer.trim()}>Отправить преподавателю</Button>
        </form>}
        <div className="flex items-center justify-between gap-3">
            <h4 className="font-semibold">{teacher ? 'Ответы студентов' : 'Мои ответы'}</h4>
            <Button size="sm" variant="ghost" onClick={() => setRevision(value => value + 1)}>Обновить</Button>
        </div>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {!attempts && !error && <p role="status" className="text-sm text-gray-400">Загружаем ответы…</p>}
        {attempts?.length === 0 && <p className="text-sm text-gray-400">Ответов пока нет.</p>}
        {attempts?.map(attempt => <article key={attempt.id} className="space-y-2 rounded-xl border border-white/10 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
                {teacher && <strong>{attempt.student}</strong>}
                <span className={attempt.accepted === null ? 'text-amber-300' : attempt.accepted ? 'text-emerald-300' : 'text-rose-300'}>
                    {attempt.accepted === null ? 'На проверке' : attempt.accepted ? 'Принято' : 'Нужно исправить'}
                </span>
                <time dateTime={attempt.submittedAt} className="ml-auto text-xs text-gray-400">{new Date(attempt.submittedAt).toLocaleString('ru-RU')}</time>
            </div>
            <p className="whitespace-pre-wrap wrap-break-word text-sm">{attempt.answer}</p>
            {attempt.feedback && <p className="whitespace-pre-wrap text-sm text-gray-300">{attempt.feedback}</p>}
            {teacher && <details>
                <summary className="cursor-pointer text-sm text-violet-300">Проверить ответ</summary>
                <form key={`${attempt.accepted}:${attempt.feedback}`} onSubmit={event => void grade(event, attempt.id)}
                    className="mt-2 space-y-2">
                    <label className="block text-sm">Отзыв преподавателя
                        <textarea name="feedback" rows={2} defaultValue={attempt.feedback ?? ''} maxLength={2000} className={textareaClass} />
                    </label>
                    <label className="flex items-center gap-2 text-sm">Вердикт
                        <select name="verdict" defaultValue={attempt.accepted === false ? 'retry' : 'accepted'}
                            className="rounded-lg border border-white/10 bg-[#0b0b12] p-2">
                            <option value="accepted">Принято</option><option value="retry">Нужно исправить</option>
                        </select>
                    </label>
                    <Button type="submit" size="sm" disabled={busy}>Сохранить проверку</Button>
                </form>
            </details>}
        </article>)}
    </section>
}
