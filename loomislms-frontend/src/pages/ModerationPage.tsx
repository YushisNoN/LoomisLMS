import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import Button from '../components/ui/Button'
import { useAuth } from '../context/AuthContext'

type Role = 'STUDENT' | 'TEACHER' | 'MODERATOR' | 'ADMIN'
type Account = { id: string; name: string; email: string; role: Role; blocked: boolean; blockedUntil: string | null; commentsRestricted: boolean }
type Course = { id: string; title: string; subject: string | null; description: string | null; author: string }
type Review = { id: string; author: string; rating: number; feedback: string }
const roleNames: Record<Role, string> = { STUDENT: 'Студент', TEACHER: 'Преподаватель', MODERATOR: 'Модератор', ADMIN: 'Администратор' }
const panel = 'space-y-3 rounded-xl border border-white/10 bg-[#12121d] p-4'
const field = 'w-full rounded-lg border border-white/10 bg-[#0b0b12] p-2 text-sm'

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`http://localhost:8080/api/moderation${path}`, {
        ...options,
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'Content-Type': 'application/json' },
    })
    if (!response.ok) {
        const error = await response.json().catch(() => null)
        throw new Error(error?.detail || 'Не удалось выполнить действие')
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>
}

function CourseReviews({ courseId }: { courseId: string }) {
    const [reviews, setReviews] = useState<Review[] | null>(null)
    const [error, setError] = useState('')
    useEffect(() => {
        const controller = new AbortController()
        void api<Review[]>(`/courses/${courseId}/reviews`, { signal: controller.signal })
            .then(setReviews).catch(reason => { if (!controller.signal.aborted) setError(reason.message) })
        return () => controller.abort()
    }, [courseId])

    async function remove(id: string) {
        const reason = window.prompt('Причина удаления отзыва')
        if (!reason?.trim()) return
        setError('')
        try {
            await api(`/reviews/${id}/remove`, { method: 'POST', body: JSON.stringify({ reason }) })
            setReviews(previous => previous?.filter(review => review.id !== id) ?? [])
        } catch (error) { setError((error as Error).message) }
    }

    return <div className="space-y-2 border-t border-white/10 pt-3">
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {!reviews && !error && <p className="text-sm text-gray-400">Загружаем отзывы…</p>}
        {reviews?.length === 0 && <p className="text-sm text-gray-400">Отзывов нет.</p>}
        {reviews?.map(review => <div className="rounded-lg bg-white/5 p-3" key={review.id}>
            <p className="text-sm">{review.author} · <span className="text-amber-300">{review.rating} / 5</span></p>
            <p className="whitespace-pre-wrap wrap-break-word text-sm text-gray-300">{review.feedback}</p>
            <Button size="sm" variant="ghost" className="mt-2 text-rose-300" onClick={() => void remove(review.id)}>Удалить отзыв</Button>
        </div>)}
    </div>
}

export default function ModerationPage() {
    const { user, logout } = useAuth()
    const admin = user?.role === 'ADMIN'
    const allowed = admin || user?.role === 'MODERATOR'
    const [tab, setTab] = useState<'users' | 'courses'>('users')
    const [accounts, setAccounts] = useState<Account[] | null>(null)
    const [courses, setCourses] = useState<Course[] | null>(null)
    const [query, setQuery] = useState('')
    const [reviewCourse, setReviewCourse] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    useEffect(() => {
        if (!allowed) return
        const controller = new AbortController()
        if (tab === 'users') {
            void api<Account[]>('/users', { signal: controller.signal }).then(setAccounts)
                .catch(reason => { if (!controller.signal.aborted) setError(reason.message) })
        } else {
            void api<Course[]>('/courses', { signal: controller.signal }).then(setCourses)
                .catch(reason => { if (!controller.signal.aborted) setError(reason.message) })
        }
        return () => controller.abort()
    }, [allowed, tab])

    async function run(action: () => Promise<void>) {
        setBusy(true)
        setError('')
        try { await action() }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Не удалось выполнить действие') }
        finally { setBusy(false) }
    }
    function updateAccount(updated: Account) {
        setAccounts(previous => previous?.map(account => account.id === updated.id ? updated : account) ?? [])
    }
    function updateRestrictions(event: FormEvent<HTMLFormElement>, account: Account) {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        if (!window.confirm(`Сохранить ограничения для «${account.name}»?`)) return
        void run(async () => updateAccount(await api<Account>(`/users/${account.id}/restrictions`, {
            method: 'PUT', body: JSON.stringify({
                permanent: data.get('block') === 'permanent',
                hours: data.get('block') === 'temporary' ? Number(data.get('hours')) : 0,
                commentsRestricted: data.has('commentsRestricted'),
            }),
        })))
    }

    if (!allowed) return <Navigate to="/dashboard" replace />
    const search = query.trim().toLowerCase()
    return <main className="min-h-screen bg-[#0b0b12] p-5 text-white sm:p-8">
        <div className="mx-auto max-w-5xl space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-3xl font-bold">{admin ? 'Администрирование' : 'Модерация'}</h1>
                <div className="flex flex-wrap items-center gap-3 text-sm text-violet-200">
                    <Link to="/courses">Каталог</Link>
                    {admin && <Link to="/teacher">Кабинет преподавателя</Link>}
                    <Button size="sm" variant="secondary" onClick={logout}>Выйти</Button>
                </div>
            </header>
            <nav aria-label="Разделы модерации" className="flex gap-2">
                <Button variant={tab === 'users' ? 'primary' : 'secondary'} onClick={() => { setTab('users'); setQuery(''); setError('') }}>Пользователи</Button>
                <Button variant={tab === 'courses' ? 'primary' : 'secondary'} onClick={() => { setTab('courses'); setQuery(''); setError('') }}>Курсы</Button>
            </nav>
            <input type="search" className={field} aria-label="Поиск" placeholder={tab === 'users' ? 'Имя или email' : 'Название или автор'}
                value={query} onChange={event => setQuery(event.target.value)} />
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            {tab === 'users' && <div className="space-y-3">
                {!accounts && !error && <p role="status">Загружаем пользователей…</p>}
                {accounts?.filter(account => `${account.name} ${account.email}`.toLowerCase().includes(search)).map(account => (
                    <section key={account.id} className={panel}>
                        <h2 className="font-semibold">{account.name}</h2>
                        <p className="text-xs text-gray-400">{account.email} · {roleNames[account.role]}</p>
                        {account.blocked && <p className="text-sm text-rose-300">Заблокирован бессрочно</p>}
                        {!account.blocked && account.blockedUntil && new Date(account.blockedUntil) > new Date() &&
                            <p className="text-sm text-rose-300">Заблокирован до {new Date(account.blockedUntil).toLocaleString('ru-RU')}</p>}
                        {admin && <label className="flex items-center gap-2 text-sm">Роль
                            <select value={account.role} className={field} disabled={busy} onChange={event => {
                                const role = event.target.value as Role
                                if (window.confirm(`Назначить роль «${roleNames[role]}»?`)) {
                                    void run(async () => updateAccount(await api<Account>(`/users/${account.id}/role`, {
                                        method: 'PUT', body: JSON.stringify({ role }),
                                    })))
                                }
                            }}>
                                {Object.entries(roleNames).map(([role, name]) => <option key={role} value={role}>{name}</option>)}
                            </select>
                        </label>}
                        {user.id !== account.id && <form key={JSON.stringify(account)} onSubmit={event => updateRestrictions(event, account)}
                            className="grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-2">
                            <label className="text-sm">Доступ
                                <select name="block" className={field} defaultValue={account.blocked ? 'permanent' : 'none'}>
                                    <option value="none">Разрешён</option><option value="temporary">Заблокировать на срок</option>
                                    <option value="permanent">Заблокировать бессрочно</option>
                                </select>
                            </label>
                            <label className="text-sm">Часы для временной блокировки
                                <input name="hours" type="number" className={field} min={1} max={8760} defaultValue={24} required />
                            </label>
                            <label className="flex items-center gap-2 text-sm">
                                <input name="commentsRestricted" type="checkbox" defaultChecked={account.commentsRestricted} /> Ограничить комментарии
                            </label>
                            <Button type="submit" size="sm" variant="secondary" disabled={busy}>Сохранить ограничения</Button>
                        </form>}
                    </section>
                ))}
            </div>}
            {tab === 'courses' && <div className="space-y-3">
                {!courses && !error && <p role="status">Загружаем курсы…</p>}
                {courses?.filter(course => `${course.title} ${course.author}`.toLowerCase().includes(search)).map(course => (
                    <section key={course.id} className={panel}>
                        <h2 className="font-semibold">{course.title}</h2>
                        <p className="text-xs text-gray-400">{course.author}</p>
                        <form key={JSON.stringify(course)} className="space-y-2" onSubmit={event => {
                            event.preventDefault()
                            const body = Object.fromEntries(new FormData(event.currentTarget))
                            void run(async () => {
                                const updated = await api<Course>(`/courses/${course.id}`, { method: 'PUT', body: JSON.stringify(body) })
                                setCourses(previous => previous?.map(item => item.id === updated.id ? updated : item) ?? [])
                            })
                        }}>
                            <label className="block text-sm">Название <input name="title" defaultValue={course.title} maxLength={150} required className={field} /></label>
                            <label className="block text-sm">Предмет <input name="subject" defaultValue={course.subject ?? ''} maxLength={100} className={field} /></label>
                            <label className="block text-sm">Описание <textarea name="description" defaultValue={course.description ?? ''} maxLength={1000} className={field} /></label>
                            <Button type="submit" size="sm" disabled={busy}>Сохранить</Button>
                        </form>
                        <div className="flex flex-wrap items-center gap-3">
                            <Button variant="secondary" size="sm" onClick={() => setReviewCourse(reviewCourse === course.id ? '' : course.id)}>Отзывы</Button>
                            {admin && <Link className="text-sm text-violet-300" to={`/teacher/courses/${course.id}`}>Редактор курса</Link>}
                            <Button variant="danger" size="sm" disabled={busy} onClick={() => {
                                if (window.confirm(`Удалить курс «${course.title}» и его материалы?`)) void run(async () => {
                                    await api(`/courses/${course.id}`, { method: 'DELETE' })
                                    setCourses(previous => previous?.filter(item => item.id !== course.id) ?? [])
                                })
                            }}>Удалить курс</Button>
                        </div>
                        {reviewCourse === course.id && <CourseReviews courseId={course.id} />}
                    </section>
                ))}
            </div>}
        </div>
    </main>
}
