import { useEffect, useState, type FormEvent } from 'react'
import Button from '../ui/Button'

type Entry = { id: string; author: string; rating: number; feedback: string; updatedAt: string; mine: boolean }
type Reviews = { average: number; canReview: boolean; reviews: Entry[] }

export default function CourseReviews({ courseId, enrolled }: { courseId: string; enrolled: boolean }) {
    const url = `http://localhost:8080/api/courses/${courseId}/reviews`
    const token = localStorage.getItem('token')
    const [reviews, setReviews] = useState<Reviews | null>(null)
    const [rating, setRating] = useState(5)
    const [feedback, setFeedback] = useState('')
    const [revision, setRevision] = useState(0)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        const request = new AbortController()
        const headers = token ? { Authorization: `Bearer ${token}` } : undefined
        void fetch(url, { headers, signal: request.signal }).then(async response => {
            if (!response.ok) throw new Error()
            const data: Reviews = await response.json()
            if (request.signal.aborted) return
            setReviews(data)
            const own = data.reviews.find(review => review.mine)
            setRating(own?.rating ?? 5)
            setFeedback(own?.feedback ?? '')
            setError('')
        }).catch(() => { if (!request.signal.aborted) setError('Не удалось загрузить отзывы.') })
        return () => request.abort()
    }, [enrolled, revision, token, url])

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        setError('')
        try {
            const response = await fetch(url, {
                method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ rating, feedback }),
            })
            if (!response.ok) throw new Error()
            setRevision(value => value + 1)
        } catch {
            setError('Не удалось сохранить отзыв. Проверьте, что завершён хотя бы один модуль.')
        } finally {
            setSaving(false)
        }
    }

    return <section className="mt-6 space-y-4 rounded-2xl border border-white/10 bg-[#12121d] p-5 sm:p-7">
        <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-xl font-semibold">Отзывы</h2>
            {!!reviews?.reviews.length && <p className="rounded-lg bg-amber-400/10 px-2 py-1 text-sm text-amber-200">
                ★ {reviews.average.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} / 5 · {reviews.reviews.length}
            </p>}
        </div>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {!reviews && !error && <p role="status" className="text-sm text-gray-400">Загружаем отзывы…</p>}
        {reviews?.reviews.length === 0 && <p className="text-sm text-gray-400">Отзывов пока нет.</p>}
        {reviews?.reviews.map(review => <article key={review.id} className="rounded-xl border border-white/10 p-3">
            <header className="flex flex-wrap items-center gap-3 text-sm">
                <strong>{review.author}</strong><span className="text-amber-200" aria-label={`${review.rating} из 5`}>{'★'.repeat(review.rating)}</span>
                <time dateTime={review.updatedAt} className="text-xs text-gray-400">{new Date(review.updatedAt).toLocaleDateString('ru-RU')}</time>
            </header>
            {review.feedback && <p className="mt-2 whitespace-pre-wrap wrap-break-word text-sm text-gray-300">{review.feedback}</p>}
        </article>)}
        {enrolled && reviews && (reviews.canReview ? <form onSubmit={save} className="space-y-3 border-t border-white/10 pt-4">
            <label className="flex items-center gap-3 text-sm">
                Оценка
                <select value={rating} onChange={event => setRating(Number(event.target.value))}
                    className="rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2">
                    {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} ★</option>)}
                </select>
            </label>
            <label className="block text-sm">Отзыв
                <textarea value={feedback} onChange={event => setFeedback(event.target.value)} maxLength={2000} rows={3}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0b12] p-3" />
            </label>
            <Button type="submit" size="sm" disabled={saving}>{reviews.reviews.some(review => review.mine) ? 'Обновить отзыв' : 'Оставить отзыв'}</Button>
        </form> : <p className="text-sm text-gray-400">Чтобы оценить курс, завершите хотя бы один модуль.</p>)}
    </section>
}
