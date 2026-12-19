import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Button from '../components/ui/Button'

interface Course {
    id: string
    title: string
    description: string | null
    createdAt: string
    published?: boolean
}

function ProfilePage() {
    const { user, logout } = useAuth()
    const navigate = useNavigate()

    const [courses, setCourses] = useState<Course[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState('')
    const [deleting, setDeleting] = useState(false)
    const [deletionError, setDeletionError] = useState('')

    async function deleteAccount(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        if (!window.confirm('Удалить аккаунт и личные результаты?')) return
        setDeleting(true)
        setDeletionError('')
        try {
            const response = await fetch('http://localhost:8080/api/auth/me', {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: fields.get('password') }),
            })
            if (!response.ok) {
                const failure = await response.json().catch(() => null)
                throw new Error(failure?.detail || 'Не удалось удалить аккаунт')
            }
            await logout()
            navigate('/login', { replace: true })
        } catch (reason) {
            setDeletionError(reason instanceof Error ? reason.message : 'Не удалось удалить аккаунт')
        } finally { setDeleting(false) }
    }

    const isTeacher = user?.role === 'TEACHER'

    const roleName = {
        STUDENT: 'Студент',
        TEACHER: 'Преподаватель',
        MODERATOR: 'Модератор',
        ADMIN: 'Администратор',
    }[user?.role ?? 'STUDENT'] ?? 'Пользователь'

    const initials = user?.name
        ?.split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || 'U'

    useEffect(() => {
        async function loadCourses() {
            setIsLoading(true)
            setError('')

            try {
                const token = localStorage.getItem('token')

                const endpoint = isTeacher
                    ? `http://localhost:8080/api/courses/my`
                    : `http://localhost:8080/api/courses`

                const response = await fetch(endpoint, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                })

                if (!response.ok) {
                    throw new Error('Не удалось загрузить курсы')
                }

                const data: Course[] = await response.json()

                const visibleCourses = isTeacher
                    ? data.filter((course) => course.published === true)
                    : data

                setCourses(visibleCourses)
            } catch (error) {
                console.error('[PROFILE] Ошибка загрузки курсов:', error)
                setError('Не удалось загрузить курсы')
            } finally {
                setIsLoading(false)
            }
        }

        loadCourses()
    }, [isTeacher])

    const courseCount = courses.length

    return (
        <div className="min-h-screen bg-[#0b0b12] text-white">
            <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:px-10">
                <header className="mb-8 flex items-center justify-between gap-4">
                    <div>
                        <p className="text-sm text-gray-500">
                            LoomisLMS / Профиль
                        </p>

                        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                            Мой профиль
                        </h1>
                    </div>

                    <button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        className="
                            inline-flex shrink-0 items-center gap-2
                            rounded-xl border border-white/10
                            bg-white/[0.03] px-4 py-3
                            text-sm font-medium text-gray-300
                            transition hover:border-violet-400/30
                            hover:bg-violet-500/10 hover:text-white
                        "
                    >
                        <span aria-hidden="true">←</span>
                        <span className="hidden sm:inline">
                            На дашборд
                        </span>
                        <span className="sm:hidden">
                            Назад
                        </span>
                    </button>
                </header>

                <section className="
                    relative mb-6 overflow-hidden rounded-3xl
                    border border-violet-400/20
                    bg-gradient-to-br from-violet-700/25
                    via-[#171326] to-[#11111b]
                    p-6 sm:p-9
                ">
                    <div className="
                        pointer-events-none absolute -right-20 -top-24
                        h-72 w-72 rounded-full
                        bg-violet-500/20 blur-3xl
                    " />

                    <div className="
                        pointer-events-none absolute -bottom-32
                        left-1/3 h-64 w-64 rounded-full
                        bg-indigo-500/10 blur-3xl
                    " />

                    <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
                        <div className="
                            flex h-24 w-24 shrink-0
                            items-center justify-center
                            rounded-3xl border border-violet-300/30
                            bg-gradient-to-br from-violet-500/30
                            to-indigo-500/20
                            text-4xl font-bold text-violet-200
                            shadow-xl shadow-violet-950/30
                        ">
                            {initials}
                        </div>

                        <div className="min-w-0 flex-1">
                            <span className="
                                inline-flex items-center gap-2
                                rounded-full border border-violet-300/20
                                bg-violet-300/10 px-3 py-1
                                text-xs font-medium text-violet-200
                            ">
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
                                {roleName}
                            </span>

                            <h2 className="mt-3 break-words text-2xl font-bold sm:text-3xl">
                                {user?.name || 'Пользователь'}
                            </h2>

                            <p className="mt-2 break-all text-sm text-gray-400">
                                {user?.email}
                            </p>
                        </div>
                    </div>
                </section>

                <section className="mb-8">
                    <div className="mb-5">
                        <h3 className="text-xl font-semibold">
                            Статистика аккаунта
                        </h3>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        <StatCard
                            icon="▤"
                            label={isTeacher ? 'Опубликованные курсы' : 'Доступные курсы'}
                            value={isLoading ? '—' : String(courseCount)}
                        />

                        <StatCard
                            icon="◇"
                            label="Тип аккаунта"
                            value={roleName}
                        />

                        <StatCard
                            icon="✉"
                            label="Профиль"
                            value={user?.email ? 'Заполнен' : 'Не заполнен'}
                        />
                    </div>
                </section>

                <section className="
                    overflow-hidden rounded-2xl
                    border border-white/10 bg-[#12121d]
                ">
                    <div className="
                        flex flex-wrap items-center justify-between
                        gap-4 border-b border-white/5
                        p-6 sm:p-8
                    ">
                        <h3 className="text-xl font-semibold">
                            {isTeacher
                                ? 'Мои опубликованные курсы'
                                : 'Доступные курсы'}
                        </h3>

                        <span className="
                            rounded-xl border border-violet-400/15
                            bg-violet-500/10 px-3 py-2
                            text-sm font-medium text-violet-300
                        ">
                            {isLoading ? '...' : `${courseCount} курсов`}
                        </span>
                    </div>

                    <div className="p-6 sm:p-8">
                        {isLoading ? (
                            <div className="
                                flex min-h-48 items-center
                                justify-center text-sm text-gray-500
                            ">
                                Загружаем курсы...
                            </div>
                        ) : error ? (
                            <div className="
                                flex min-h-48 flex-col
                                items-center justify-center
                                text-center
                            ">
                                <div className="
                                    mb-4 flex h-14 w-14
                                    items-center justify-center
                                    rounded-2xl bg-red-400/10
                                    text-2xl text-red-300
                                ">
                                    !
                                </div>

                                <p className="font-medium text-red-300">
                                    {error}
                                </p>

                                <button
                                    type="button"
                                    onClick={() => window.location.reload()}
                                    className="
                                        mt-4 rounded-lg
                                        border border-white/10
                                        px-4 py-2 text-sm
                                        text-gray-300 transition
                                        hover:bg-white/5
                                    "
                                >
                                    Повторить
                                </button>
                            </div>
                        ) : courses.length === 0 ? (
                            <div className="
                                flex min-h-52 flex-col
                                items-center justify-center
                                rounded-2xl border border-dashed
                                border-white/10 bg-white/[0.02]
                                px-6 text-center
                            ">
                                <div className="
                                    mb-4 flex h-14 w-14
                                    items-center justify-center
                                    rounded-2xl bg-violet-500/10
                                    text-2xl text-violet-300
                                ">
                                    ▤
                                </div>

                                <h4 className="font-medium">
                                    {isTeacher
                                        ? 'Нет опубликованных курсов'
                                        : 'Нет доступных курсов'}
                                </h4>
                            </div>
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2">
                                {courses.map((course) => (
                                    <Link
                                        key={course.id}
                                        to={`/courses/${course.id}`}
                                        className="
                                            group flex h-full
                                            flex-col rounded-2xl
                                            border border-white/10
                                            bg-white/[0.02] p-5
                                            text-left transition
                                            hover:border-violet-500/40
                                            hover:bg-violet-500/[0.04]
                                        "
                                    >
                                        <div className="
                                            mb-5 flex items-center
                                            justify-between
                                        ">
                                            <div className="
                                                flex h-11 w-11
                                                items-center justify-center
                                                rounded-xl bg-violet-500/10
                                                text-xl text-violet-300
                                            ">
                                                ▤
                                            </div>

                                            <span className="
                                                rounded-lg bg-emerald-400/10
                                                px-2.5 py-1 text-xs
                                                font-medium text-emerald-300
                                            ">
                                                Опубликован
                                            </span>
                                        </div>

                                        <h4 className="
                                            text-base font-semibold
                                            text-gray-100 transition
                                            group-hover:text-violet-200
                                        ">
                                            {course.title}
                                        </h4>

                                        <p className="
                                            mt-2 line-clamp-3
                                            text-sm leading-6 text-gray-500
                                        ">
                                            {course.description ||
                                                'Описание курса пока отсутствует'}
                                        </p>

                                        <div className="
                                            mt-5 flex items-center
                                            justify-end border-t
                                            border-white/5 pt-4
                                            text-xs text-gray-500
                                        ">
                                            <span className="
                                                text-base text-violet-300
                                                transition group-hover:translate-x-1
                                            ">
                                                →
                                            </span>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                <details className="mt-8 rounded-xl border border-white/10 p-4">
                    <summary className="cursor-pointer text-sm text-rose-300">Удаление аккаунта</summary>
                    <form onSubmit={deleteAccount} className="mt-4 max-w-sm space-y-3">
                        <p className="text-sm text-gray-300">Введите пароль. Опубликованные курсы сохранятся с обезличенным автором.</p>
                        <label className="block text-sm">Пароль
                            <input name="password" type="password" autoComplete="current-password" required maxLength={72}
                                className="mt-1 block w-full rounded-lg border border-white/10 bg-[#0b0b12] p-2" />
                        </label>
                        {deletionError && <p role="alert" className="text-sm text-rose-300">{deletionError}</p>}
                        <Button type="submit" variant="danger" size="sm" disabled={deleting}>Удалить аккаунт</Button>
                    </form>
                </details>
                <footer className="
                    mt-10 border-t border-white/10
                    pt-6 text-center text-xs text-gray-600
                ">
                    © 2026 LoomisLMS · Learning Management System
                </footer>
            </main>
        </div>
    )
}

interface StatCardProps {
    icon: string
    label: string
    value: string
}

function StatCard({
                      icon,
                      label,
                      value,
                  }: StatCardProps) {
    return (
        <div className="
            rounded-2xl border border-white/10
            bg-[#12121d] p-5 transition
            hover:border-violet-500/30
        ">
            <div className="mb-5 flex items-center justify-between gap-3">
                <p className="text-sm text-gray-400">
                    {label}
                </p>

                <div className="
                    flex h-10 w-10 shrink-0
                    items-center justify-center
                    rounded-xl bg-violet-500/10
                    text-lg text-violet-300
                ">
                    {icon}
                </div>
            </div>

            <p className="break-words text-2xl font-bold">
                {value}
            </p>
        </div>
    )
}

export default ProfilePage
