import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import Button from '../components/ui/Button'
import CourseProgress from '../components/course/CourseProgress'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'

interface Course {
    id: string
    title: string
    description: string | null
    privateCourse?: boolean
    createdAt: string
    author?: string
    subject?: string | null
    rating?: number | null
}

function DashboardPage({ showCourses = false }: { showCourses?: boolean }) {
    const { user, logout } = useAuth()
    const navigate = useNavigate()
    const [params, setParams] = useSearchParams()
    const searchInput = useRef<HTMLInputElement>(null)

    const [courses, setCourses] = useState<Course[]>([])
    const [enrolledCourseIds, setEnrolledCourseIds] = useState<Set<string>>(new Set())
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState('')
    const [enrollingId, setEnrollingId] = useState<string | null>(null)
    const [enrollmentCourse, setEnrollmentCourse] = useState<Course | null>(null)
    const [accessCode, setAccessCode] = useState('')
    const [enrollmentError, setEnrollmentError] = useState('')
    const search = params.get('q') ?? ''
    const visibilityFilter = params.get('visibility') ?? 'ALL'
    const authorFilter = params.get('author') ?? ''
    const subjectFilter = params.get('subject') ?? ''
    const minimumRating = Number(params.get('rating')) || 0
    function filterBy(key: string, value: string) {
        setParams(previous => {
            const next = new URLSearchParams(previous)
            if (value) next.set(key, value)
            else next.delete(key)
            return next
        }, { replace: true, preventScrollReset: true })
    }

    const isTeacher = user?.role === 'TEACHER'
    const isStudent = user?.role === 'STUDENT'
    const isStaff = user?.role === 'MODERATOR' || user?.role === 'ADMIN'

    const menuLinkClass =
        'flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition ' +
        'text-gray-400 hover:bg-white/5 hover:text-white ' +
        'aria-[current=page]:bg-violet-600/15 aria-[current=page]:font-medium aria-[current=page]:text-violet-300'

    useEffect(() => {
        if (isStaff && !showCourses) return
        const controller = new AbortController()
        const { signal } = controller

        async function loadCourses() {
            setIsLoading(true)
            setError('')

            try {
                const token = localStorage.getItem('token')

                const endpoint = showCourses
                    ? '/api/courses'
                    : isTeacher
                        ? '/api/courses/my'
                        : '/api/courses/my/enrolled'

                const response = await fetch(`http://localhost:8080${endpoint}`, {
    headers: {
        Authorization: `Bearer ${token}`,
        },
    signal,
    })

if (!response.ok) {
    throw new Error('Не удалось загрузить курсы')
}

const data: Course[] = await response.json()

let enrolledIds = new Set(!isTeacher && !showCourses ? data.map(course => course.id) : [])
if (isStudent && showCourses) {
    const enrolledResponse = await fetch(`http://localhost:8080/api/courses/my/enrolled`, {
        headers: { Authorization: `Bearer ${token}` }, signal,
    })
    if (!enrolledResponse.ok) throw new Error('Не удалось проверить запись на курсы')
    const enrolledCourses: Course[] = await enrolledResponse.json()
    enrolledIds = new Set(enrolledCourses.map(course => course.id))
}

if (!signal.aborted) {
    setCourses(data)
    setEnrolledCourseIds(enrolledIds)
}
} catch (error) {
    if (!signal.aborted) {
        console.error('[COURSES] Ошибка загрузки:', error)
        setError('Не удалось загрузить курсы')
    }
} finally {
    if (!signal.aborted) {
        setIsLoading(false)
    }
}
}

void loadCourses()

return () => controller.abort()
}, [isTeacher, isStudent, isStaff, user?.id, showCourses])

useEffect(() => {
    if (!showCourses) return
    function focusSearch(event: KeyboardEvent) {
        if (event.key === '/' && !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))) {
            event.preventDefault()
            searchInput.current?.focus()
        }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
}, [showCourses])

useEffect(() => {
    if (!showCourses || isLoading) return
    const scroll = sessionStorage.getItem('catalog-scroll')
    if (scroll === null) return
    sessionStorage.removeItem('catalog-scroll')
    const frame = requestAnimationFrame(() => window.scrollTo(0, Number(scroll)))
    return () => cancelAnimationFrame(frame)
}, [isLoading, showCourses])

function rememberCatalogScroll() {
    if (showCourses) sessionStorage.setItem('catalog-scroll', String(window.scrollY))
}

async function handleEnroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await enrollCourse(accessCode)
}

async function enrollCourse(code: string | null) {
    const course = enrollmentCourse
    if (!course) return
    try {
        setEnrollingId(course.id)
        setEnrollmentError('')

        const token = localStorage.getItem('token')

        const response = await fetch(
            `http://localhost:8080/api/courses/${course.id}/enroll`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ accessCode: code }),
            }
        )

        if (!response.ok) {
            if (response.status === 403) throw new Error('Код не подошёл. Проверьте его и попробуйте ещё раз.')
            throw new Error('Не удалось записаться на курс')
        }

        navigate(`/learn/courses/${course.id}`)
    } catch (error) {
        setEnrollmentError(error instanceof Error ? error.message : 'Не удалось записаться на курс')
    } finally {
        setEnrollingId(null)
    }
}

const filteredCourses = useMemo(() => courses.filter(course => {
    const query = search.trim().toLocaleLowerCase('ru')
    const matchesSearch = !query || `${course.title} ${course.author ?? ''} ${course.subject ?? ''} ${course.description ?? ''}`.toLocaleLowerCase('ru').includes(query)
    const matchesVisibility = visibilityFilter === 'ALL'
        || (visibilityFilter === 'PRIVATE' ? course.privateCourse : !course.privateCourse)
    return matchesSearch && matchesVisibility && (!authorFilter || course.author === authorFilter)
        && (!subjectFilter || course.subject === subjectFilter) && (course.rating ?? 0) >= minimumRating
}), [authorFilter, courses, minimumRating, search, subjectFilter, visibilityFilter])
const authors = [...new Set(courses.flatMap(course => course.author ? [course.author] : []))].sort()
const subjects = [...new Set(courses.flatMap(course => course.subject ? [course.subject] : []))].sort()

if (isStaff && !showCourses) return <Navigate to="/moderation" replace />

return (
    <div className="min-h-screen bg-[#0b0b12] text-white">
        <div className="flex min-h-screen">

            {/* Sidebar */}
            <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#101019] p-6 lg:flex lg:flex-col">
                <div className="mb-12 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-xl font-bold shadow-lg shadow-violet-600/20">
                        L
                    </div>

                    <div>
                        <h1 className="text-xl font-bold tracking-wide">
                            Loomis<span className="text-violet-400">LMS</span>
                        </h1>
                        <p className="text-xs text-gray-500">
                            Learning platform
                        </p>
                    </div>
                </div>

                <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Меню
                </p>

                <nav className="space-y-2">
                    <Link
                        to={user ? '/dashboard' : '/login'}
                        aria-current={!showCourses ? 'page' : undefined}
                        className={menuLinkClass}
                    >
                        <span aria-hidden="true">▦</span>
                        {user ? 'Обзор' : 'Войти'}
                    </Link>

                    <Link
                        to="/courses"
                        aria-current={showCourses ? 'page' : undefined}
                        className={menuLinkClass}
                    >
                        <span aria-hidden="true">▤</span>
                        Каталог курсов
                    </Link>

                    {isTeacher ? <Link to="/teacher/analytics" className={menuLinkClass}>
                        <span aria-hidden="true">▥</span> Аналитика
                    </Link> : isStudent && <>
                        <div className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-gray-500">
                            <span aria-hidden="true">✓</span> Задания
                        </div>
                        <div className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-gray-500">
                            <span aria-hidden="true">▧</span> Расписание
                        </div>
                    </>}
                </nav>
            </aside>

            {/* Main content */}
            <main className="min-w-0 flex-1 p-5 sm:p-8 lg:p-10">
                <div className="mx-auto max-w-7xl">

                    {/* Header */}
                    <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            {showCourses ? (
                                <Link
                                    to="/dashboard"
                                    className="mb-2 inline-block text-sm text-violet-300 hover:underline"
                                >
                                    ← На дашборд
                                </Link>
                            ) : (
                                <p className="mb-2 text-sm text-gray-500">
                                    Главная / Обзор
                                </p>
                            )}

                            <h2 className="text-2xl font-bold sm:text-3xl">
                                {showCourses
                                    ? 'Каталог курсов'
                                    : `Добро пожаловать, ${user?.name?.split(' ')[0]}!`}
                            </h2>

                            {!showCourses && (
                                <p className="mt-2 text-sm text-gray-400">
                                    Продолжим твой путь к новым знаниям?
                                </p>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                            <Link to="/help" className="text-sm text-gray-300 hover:text-violet-200">Помощь</Link>
                            {isTeacher && (
                                <Link to="/teacher/analytics" className="rounded-xl border border-white/10 px-4 py-2 text-sm text-violet-200 hover:bg-white/5 lg:hidden">
                                    Аналитика
                                </Link>
                            )}
                            {!isTeacher && (
                                <Button variant={showCourses ? 'secondary' : 'primary'} onClick={() => navigate('/courses')}>
                                    Каталог курсов
                                </Button>
                            )}
                            <div className="hidden text-right sm:block">
                                <p className="text-sm font-medium">
                                    {user?.name}
                                </p>
                                <p className="text-xs text-gray-500">
                                    {user?.email}
                                </p>
                            </div>

                            {user && <Link
                                to="/profile"
                                title="Мой профиль"
                                aria-label="Открыть профиль"
                                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-violet-400/30 bg-violet-500/20 font-semibold text-violet-300 transition hover:bg-violet-500/30"
                            >
                                {user?.name?.charAt(0).toUpperCase()}
                            </Link>}

                            {isTeacher && (
                                <Button
                                    variant="secondary"
                                    onClick={() => navigate('/teacher')}
                                >
                                    Панель преподавателя
                                </Button>
                            )}

                            {user ? <Button
                                variant="secondary"
                                onClick={logout}
                            >
                                Выйти
                            </Button> : <Button variant="secondary" onClick={() => navigate('/login')}>Войти</Button>}
                        </div>
                    </header>

                    <div hidden={showCourses}>
                        {/* Welcome banner */}
                        <section className="relative mb-8 overflow-hidden rounded-3xl border border-violet-400/20 bg-gradient-to-r from-violet-700/30 via-indigo-700/20 to-[#171326] p-7 sm:p-10">
                            <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl" />

                            <div className="relative max-w-xl">
                                    <span className="mb-4 inline-block rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-1 text-xs font-medium text-violet-200">
                                        YOUR LEARNING SPACE
                                    </span>

                                <h3 className="text-2xl font-bold sm:text-3xl">
                                    Учись в своём темпе.
                                    <br />
                                    Достигай большего.
                                </h3>

                                <p className="mt-4 max-w-md text-sm leading-6 text-gray-300">
                                    Здесь будет отображаться твой учебный
                                    прогресс, доступные курсы и новые задания.
                                </p>
                            </div>
                        </section>

                        {/* Statistics */}
                        {!isTeacher && <section className="mb-10">
                            <div className="mb-5 flex items-center justify-between">
                                <h3 className="text-lg font-semibold">
                                    Моя статистика
                                </h3>
                                <span className="text-xs text-gray-500">
                                        Текущий прогресс
                                    </span>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                <Link
                                    to="/courses"
                                    className="group rounded-2xl focus-visible:outline-violet-400"
                                >
                                    <StatCard
                                        icon="▤"
                                        label="Мои курсы"
                                        value={String(courses.length)}
                                        description={isTeacher ? 'Созданные курсы' : 'Записанные курсы'}
                                    />
                                </Link>

                                <StatCard
                                    icon="✓"
                                    label="Активные задания"
                                    value="0"
                                    description="Нет активных заданий"
                                />

                                <StatCard
                                    icon="★"
                                    label="Завершённые курсы"
                                    value="0"
                                    description="Здесь появятся достижения"
                                />
                            </div>
                        </section>}
                    </div>

                    {/* Learning sections */}
                    <div className={showCourses || isTeacher ? undefined : 'grid gap-6 xl:grid-cols-3'}>

                        {/* Courses */}
                        <section className="rounded-2xl border border-white/10 bg-[#12121d] p-6 xl:col-span-2">
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <h3 className="text-lg font-semibold">
                                        {isTeacher && !showCourses
                                            ? 'Созданные курсы'
                                            : showCourses
                                                ? 'Доступные курсы'
                                                : 'Продолжить обучение'}
                                    </h3>

                                    {!showCourses && (
                                        <p className="mt-1 text-sm text-gray-500">
                                            {isTeacher
                                                ? 'Управление курсами'
                                                : 'Твои текущие курсы'}
                                        </p>
                                    )}
                                </div>

                                <span className="rounded-lg bg-white/5 px-3 py-1.5 text-xs text-gray-400">
                                        {showCourses ? filteredCourses.length : courses.length} курсов
                                    </span>
                            </div>

                            {showCourses && (
                                <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                                    <label className="sr-only" htmlFor="course-search">Поиск по курсам</label>
                                    <input ref={searchInput} id="course-search" type="search" value={search}
                                        onChange={event => filterBy('q', event.target.value)}
                                        placeholder="Название, автор, предмет"
                                        className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-4 py-3 text-sm outline-none transition placeholder:text-gray-500 focus:border-violet-500" />
                                    <label className="sr-only" htmlFor="course-visibility">Тип курса</label>
                                    <select id="course-visibility" value={visibilityFilter}
                                        onChange={event => filterBy('visibility', event.target.value === 'ALL' ? '' : event.target.value)}
                                        className="rounded-xl border border-white/10 bg-[#0b0b12] px-4 py-3 text-sm text-white outline-none focus:border-violet-500">
                                        <option value="ALL">Все курсы</option>
                                        <option value="PUBLIC">Открытые</option>
                                        <option value="PRIVATE">По коду</option>
                                    </select>
                                    <select aria-label="Автор курса" value={authorFilter} onChange={event => filterBy('author', event.target.value)}
                                        className="rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-3 text-sm">
                                        <option value="">Все авторы</option>
                                        {authors.map(author => <option key={author}>{author}</option>)}
                                    </select>
                                    <select aria-label="Предмет курса" value={subjectFilter} onChange={event => filterBy('subject', event.target.value)}
                                        className="rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-3 text-sm">
                                        <option value="">Все предметы</option>
                                        {subjects.map(subject => <option key={subject}>{subject}</option>)}
                                    </select>
                                    <select aria-label="Рейтинг курса" value={minimumRating}
                                        onChange={event => filterBy('rating', event.target.value === '0' ? '' : event.target.value)}
                                        className="rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-3 text-sm">
                                        <option value={0}>Любой рейтинг</option>
                                        <option value={4}>От 4 из 5</option>
                                        <option value={4.5}>От 4,5 из 5</option>
                                    </select>
                                </div>
                            )}

                            {isLoading ? (
                                <div className="flex min-h-56 items-center justify-center text-sm text-gray-500">
                                    Загружаем курсы...
                                </div>
                            ) : error ? (
                                <div className="flex min-h-56 items-center justify-center text-sm text-red-400">
                                    {error}
                                </div>
                            ) : courses.length === 0 ? (
                                <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-6 text-center">
                                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/10 text-2xl text-violet-300">
                                        ▤
                                    </div>

                                    <h4 className="font-medium">
                                        {showCourses
                                            ? 'Пока нет доступных курсов'
                                            : isTeacher
                                                ? 'Пока нет курсов'
                                                : 'Ты пока не записан ни на один курс'}
                                    </h4>

                                    <p className="mt-2 max-w-sm text-sm leading-6 text-gray-500">
                                        {isTeacher
                                            ? 'Курсы можно создать в панели преподавателя.'
                                            : showCourses
                                                ? 'Опубликованные курсы появятся здесь.'
                                                : 'Загляни в каталог и выбери курс для обучения.'}
                                    </p>

                                    {!showCourses && !isTeacher && (
                                        <Link
                                            to="/courses"
                                            className="mt-4 text-sm text-violet-300 hover:text-violet-200"
                                        >
                                            Перейти в каталог →
                                        </Link>
                                    )}
                                </div>
                            ) : showCourses && filteredCourses.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-white/10 px-6 py-12 text-center">
                                    <h4 className="font-medium">Подходящие курсы не найдены</h4>
                                    <p className="mt-2 text-sm text-gray-500">Измените запрос или выберите другой тип курса.</p>
                                </div>
                            ) : (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    {(showCourses ? filteredCourses : courses).map((course) => (
                                        <div
                                            key={course.id}
                                            className="rounded-xl border border-white/10 bg-white/[0.02] p-5 transition hover:border-violet-500/40"
                                        >
                                            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-xl text-violet-300">
                                                ▤
                                            </div>

                                            <h4 className="font-semibold">
                                                {course.title}
                                            </h4>
                                            {(course.subject || course.author) && <p className="mt-1 text-xs text-gray-400">
                                                {[course.subject, course.author].filter(Boolean).join(' · ')}
                                            </p>}
                                            {course.rating != null && <p className="mt-1 text-sm text-amber-200">
                                                ★ {course.rating.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} / 5
                                            </p>}

                                            <p className="mt-2 text-sm leading-6 text-gray-500">
                                                {course.description || 'Описание пока отсутствует'}
                                            </p>

                                            {isStudent && (!showCourses || enrolledCourseIds.has(course.id)) && (
                                                <CourseProgress courseId={course.id} />
                                            )}

                                            {showCourses && course.privateCourse && (
                                                <span className="mt-3 inline-flex rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-xs text-amber-200">
                                                    Доступ по коду
                                                </span>
                                            )}

                                            {showCourses && isStudent ? (
                                                <div className="mt-4 flex flex-wrap items-center gap-3">
                                                    <Link to={`/courses/${course.id}`} onClick={rememberCatalogScroll}
                                                        className="text-sm text-violet-300 hover:text-violet-200">
                                                        Подробнее о курсе →
                                                    </Link>
                                                    {enrolledCourseIds.has(course.id) ? (
                                                        <Button onClick={() => navigate(`/learn/courses/${course.id}`)}>
                                                            Продолжить
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            onClick={() => { setEnrollmentCourse(course); setEnrollmentError(''); setAccessCode('') }}
                                                            disabled={enrollingId !== null}
                                                        >Записаться</Button>
                                                    )}
                                                </div>
                                            ) : (
                                                <Link
                                                    to={showCourses ? `/courses/${course.id}` : `/learn/courses/${course.id}`}
                                                    onClick={rememberCatalogScroll}
                                                    className="mt-4 inline-block text-sm text-violet-300 hover:text-violet-200"
                                                >
                                                    Открыть курс →
                                                </Link>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* Tasks */}
                        <section
                            hidden={showCourses || isTeacher}
                            className="rounded-2xl border border-white/10 bg-[#12121d] p-6"
                        >
                            <h3 className="text-lg font-semibold">
                                Ближайшие задания
                            </h3>

                            <p className="mt-1 text-sm text-gray-500">
                                Твои учебные задачи
                            </p>

                            <div className="flex min-h-56 flex-col items-center justify-center text-center">
                                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-2xl text-indigo-300">
                                    ✓
                                </div>

                                <h4 className="font-medium">
                                    Всё спокойно
                                </h4>

                                <p className="mt-2 text-sm leading-6 text-gray-500">
                                    Новые задания появятся здесь.
                                </p>
                            </div>
                        </section>
                    </div>

                    <footer className="mt-10 border-t border-white/10 pt-6 text-center text-xs text-gray-600">
                        © 2026 LoomisLMS · Learning Management System
                    </footer>
                </div>
            </main>
        </div>
        {enrollmentCourse && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                onMouseDown={event => { if (event.target === event.currentTarget && !enrollingId) setEnrollmentCourse(null) }}>
                <section role="dialog" aria-modal="true" aria-labelledby="enroll-title"
                    className="w-full max-w-md rounded-2xl border border-white/10 bg-[#151522] p-6 shadow-2xl shadow-black/50">
                    <div className="mb-5 flex items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-violet-300">Запись на курс</p>
                            <h2 id="enroll-title" className="mt-2 text-xl font-semibold">{enrollmentCourse.title}</h2>
                        </div>
                        <button type="button" aria-label="Закрыть" disabled={!!enrollingId}
                            onClick={() => setEnrollmentCourse(null)} className="rounded-lg px-2 py-1 text-gray-400 hover:bg-white/5 hover:text-white">✕</button>
                    </div>
                    {enrollmentCourse.privateCourse ? (
                        <form onSubmit={handleEnroll} className="space-y-4">
                            <p className="text-sm leading-6 text-gray-400">Этот курс доступен по приглашению. Введите код, который дал преподаватель.</p>
                            <label htmlFor="enrollment-code" className="block text-sm font-medium text-gray-200">Код доступа</label>
                            <input id="enrollment-code" autoFocus autoComplete="one-time-code" value={accessCode}
                                onChange={event => setAccessCode(event.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6))}
                                minLength={4} maxLength={6} pattern="[A-Za-z0-9]{4,6}" required
                                placeholder="Например, AB12CD"
                                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-4 py-3 text-center font-mono text-lg tracking-[0.2em] outline-none transition placeholder:text-sm placeholder:tracking-normal focus:border-violet-500" />
                            {enrollmentError && <p role="alert" className="text-sm text-red-400">{enrollmentError}</p>}
                            <div className="flex justify-end gap-2 pt-2">
                                <Button variant="ghost" disabled={!!enrollingId} onClick={() => setEnrollmentCourse(null)}>Отмена</Button>
                                <Button type="submit" disabled={!!enrollingId || accessCode.length < 4}>{enrollingId ? 'Записываем…' : 'Подтвердить код'}</Button>
                            </div>
                        </form>
                    ) : (
                        <div>
                            <p className="text-sm leading-6 text-gray-400">После записи курс появится в разделе «Мои курсы».</p>
                            {enrollmentError && <p role="alert" className="mt-3 text-sm text-red-400">{enrollmentError}</p>}
                            <div className="mt-6 flex justify-end gap-2">
                                <Button variant="ghost" disabled={!!enrollingId} onClick={() => setEnrollmentCourse(null)}>Отмена</Button>
                                <Button disabled={!!enrollingId} onClick={() => void enrollCourse(null)}>
                                    {enrollingId ? 'Записываем…' : 'Записаться'}
                                </Button>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        )}
    </div>
)
}

interface StatCardProps {
    icon: string
    label: string
    value: string
    description: string
}

function StatCard({ icon, label, value, description }: StatCardProps) {
    return (
        <div className="rounded-2xl border border-white/10 bg-[#12121d] p-5 transition group-hover:border-violet-500/30">
            <div className="mb-5 flex items-center justify-between">
                <p className="text-sm text-gray-400">
                    {label}
                </p>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-lg text-violet-300">
                    {icon}
                </div>
            </div>

            <p className="text-3xl font-bold">
                {value}
            </p>

            <p className="mt-2 text-xs text-gray-500">
                {description}
            </p>
        </div>
    )
}

export default DashboardPage
