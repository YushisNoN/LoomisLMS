
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '../components/ui/Button'

interface Course {
    id: string
    title: string
    description: string | null
    createdAt: string
    subject?: string | null
    privateCourse?: boolean
}


interface Lesson {
    id: string
    title: string
    position: number
    createdAt: string
}

interface Module {
    id: string
    title: string
    description: string | null
    position: number
    createdAt: string
    lessons: Lesson[]
}

const API_URL = 'http://localhost:8080'
const fieldClass = 'w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-sm'

function CoursePage() {
    const { id } = useParams()
    const navigate = useNavigate()

    const [course, setCourse] = useState<Course | null>(null)
    const [modules, setModules] = useState<Module[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [savingSettings, setSavingSettings] = useState(false)
    const [deletingCourse, setDeletingCourse] = useState(false)

    const [expandedModules, setExpandedModules] = useState<string[]>([])

    const [moduleTitle, setModuleTitle] = useState('')
    const [moduleDescription, setModuleDescription] = useState('')
    const [creatingModule, setCreatingModule] = useState(false)

    const [lessonTitles, setLessonTitles] = useState<Record<string, string>>({})
    const [lessonAction, setLessonAction] = useState<{
        moduleId: string
        type: 'create' | 'delete' | 'move'
    } | null>(null)

    const token = localStorage.getItem('token')

    const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
    }

    async function loadCourse() {
        const response = await fetch(`${API_URL}/api/courses/${id}`, {
            headers
        })

        if (!response.ok) {
            throw new Error('Не удалось загрузить курс')
        }

        const data: Course = await response.json()
        setCourse(data)
    }

    async function saveCourseSettings(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSavingSettings(true)
        setError('')
        const fields = new FormData(event.currentTarget)
        try {
            const reply = await fetch(`${API_URL}/api/courses/${id}`, {
                method: 'PUT', headers,
                body: JSON.stringify({
                    title: fields.get('title'), subject: fields.get('subject'), description: fields.get('description'),
                    privateCourse: fields.has('privateCourse'), accessCode: fields.get('accessCode'),
                }),
            })
            if (!reply.ok) throw new Error('Не удалось сохранить курс. Проверьте название и код доступа.')
            setCourse(await reply.json())
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Не удалось сохранить курс')
        } finally {
            setSavingSettings(false)
        }
    }

    async function removeCourse() {
        if (!course || !window.confirm(`Удалить курс «${course.title}» вместе с модулями, уроками и результатами?`)) return
        setDeletingCourse(true)
        setError('')
        try {
            const reply = await fetch(`${API_URL}/api/courses/${id}`, { method: 'DELETE', headers })
            if (!reply.ok) throw new Error('Не удалось удалить курс')
            navigate('/teacher', { replace: true })
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Не удалось удалить курс')
        } finally {
            setDeletingCourse(false)
        }
    }

    async function saveModuleSettings(event: React.FormEvent<HTMLFormElement>, moduleId: string) {
        event.preventDefault()
        setSavingSettings(true)
        setError('')
        const fields = new FormData(event.currentTarget)
        try {
            const response = await fetch(`${API_URL}/api/courses/${id}/modules/${moduleId}`, {
                method: 'PUT', headers,
                body: JSON.stringify({ title: fields.get('title'), description: fields.get('description') }),
            })
            if (!response.ok) throw new Error('Не удалось сохранить модуль')
            const updated: Omit<Module, 'lessons'> = await response.json()
            setModules(current => current.map(module => module.id === moduleId ? { ...module, ...updated } : module))
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Не удалось сохранить модуль')
        } finally {
            setSavingSettings(false)
        }
    }

    async function loadModules() {
        const response = await fetch(
            `${API_URL}/api/courses/${id}/modules`,
            { headers }
        )

        if (!response.ok) {
            throw new Error('Не удалось загрузить модули')
        }

        const data: Omit<Module, 'lessons'>[] = await response.json()

        const modulesWithLessons = await Promise.all(
            data.map(async (module) => {
                const lessonsResponse = await fetch(
                    `${API_URL}/api/courses/${id}/modules/${module.id}/lessons`,
                    { headers }
                )

                if (!lessonsResponse.ok) {
                    throw new Error(`Не удалось загрузить уроки модуля "${module.title}"`)
                }

                const lessons: Lesson[] = await lessonsResponse.json()

                return {
                    ...module,
                    lessons
                }
            })
        )

        setModules(modulesWithLessons)
    }

    async function loadData() {
        try {
            setLoading(true)
            setError('')

            await loadCourse()
            await loadModules()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Произошла ошибка')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadData()
    }, [id])

    function toggleModule(moduleId: string) {
        setExpandedModules((current) =>
            current.includes(moduleId)
                ? current.filter((item) => item !== moduleId)
                : [...current, moduleId]
        )
    }

    async function createModule(e: React.FormEvent) {
        e.preventDefault()

        if (!moduleTitle.trim()) {
            return
        }

        try {
            setCreatingModule(true)
            setError('')

            const response = await fetch(
                `${API_URL}/api/courses/${id}/modules`,
                {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        title: moduleTitle,
                        description: moduleDescription
                    })
                }
            )

            if (!response.ok) {
                throw new Error('Не удалось создать модуль')
            }

            const newModule: Module = {
                ...(await response.json()),
                lessons: []
            }

            setModules((current) => [...current, newModule])
            setExpandedModules((current) => [...current, newModule.id])

            setModuleTitle('')
            setModuleDescription('')
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка создания модуля')
        } finally {
            setCreatingModule(false)
        }
    }

    async function deleteModule(moduleId: string) {
        if (!window.confirm('Удалить модуль вместе со всеми его уроками?')) {
            return
        }

        try {
            const response = await fetch(
                `${API_URL}/api/courses/${id}/modules/${moduleId}`,
                {
                    method: 'DELETE',
                    headers
                }
            )

            if (!response.ok) {
                throw new Error('Не удалось удалить модуль')
            }

            setModules((current) =>
                current.filter((module) => module.id !== moduleId)
            )

            setExpandedModules((current) =>
                current.filter((item) => item !== moduleId)
            )
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка удаления модуля')
        }
    }

    async function createLesson(moduleId: string, e: React.FormEvent) {
        e.preventDefault()

        const title = lessonTitles[moduleId]?.trim()

        if (!title || lessonAction) {
            return
        }

        try {
            setLessonAction({ moduleId, type: 'create' })
            setError('')

            const response = await fetch(
                `${API_URL}/api/courses/${id}/modules/${moduleId}/lessons`,
                {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ title })
                }
            )

            if (!response.ok) {
                throw new Error('Не удалось создать урок')
            }

            const newLesson: Lesson = await response.json()

            setModules((current) =>
                current.map((module) =>
                    module.id === moduleId
                        ? {
                            ...module,
                            lessons: [...module.lessons, newLesson]
                        }
                        : module
                )
            )

            setLessonTitles((current) => ({
                ...current,
                [moduleId]: ''
            }))
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка создания урока')
        } finally {
            setLessonAction(null)
        }
    }

    async function deleteLesson(moduleId: string, lessonId: string) {
        if (lessonAction || !window.confirm('Удалить этот урок?')) {
            return
        }

        try {
            setLessonAction({ moduleId, type: 'delete' })
            setError('')
            const response = await fetch(
                `${API_URL}/api/courses/${id}/modules/${moduleId}/lessons/${lessonId}`,
                {
                    method: 'DELETE',
                    headers
                }
            )

            if (!response.ok) {
                throw new Error('Не удалось удалить урок')
            }

            setModules((current) =>
                current.map((module) =>
                    module.id === moduleId
                        ? {
                            ...module,
                            lessons: module.lessons.filter(
                                (lesson) => lesson.id !== lessonId
                            )
                        }
                        : module
                )
            )
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка удаления урока')
        } finally {
            setLessonAction(null)
        }
    }

    async function moveLesson(module: Module, index: number, direction: -1 | 1) {
        const target = index + direction
        if (lessonAction || target < 0 || target >= module.lessons.length) {
            return
        }

        const lessons = [...module.lessons]
        const [lesson] = lessons.splice(index, 1)
        lessons.splice(target, 0, lesson)

        setLessonAction({ moduleId: module.id, type: 'move' })
        setError('')
        try {
            const response = await fetch(
                `${API_URL}/api/courses/${id}/modules/${module.id}/lessons/order`,
                {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({ lessonIds: lessons.map((item) => item.id) })
                }
            )

            if (!response.ok) {
                throw new Error('Не удалось сохранить порядок уроков')
            }

            const orderedLessons = lessons.map((item, position) => ({ ...item, position }))
            setModules((current) =>
                current.map((item) =>
                    item.id === module.id
                        ? { ...item, lessons: orderedLessons }
                        : item
                )
            )
        } catch {
            setError('Не удалось сохранить порядок уроков. Обновите страницу и попробуйте ещё раз.')
        } finally {
            setLessonAction(null)
        }
    }

    if (loading) {
        return (
            <div className="min-h-screen bg-[#0b0b12] text-white flex items-center justify-center">
                Загрузка курса...
            </div>
        )
    }

    if (!course) {
        return (
            <div className="min-h-screen bg-[#0b0b12] text-white p-8">
                <p className="text-red-400">{error || 'Курс не найден'}</p>
                <button
                    onClick={() => navigate('/teacher')}
                    className="mt-4 text-violet-400 hover:text-violet-300"
                >
                    Вернуться к курсам
                </button>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0b0b12] text-white">
            <div className="mx-auto max-w-5xl px-6 py-8">

                <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <button
                            onClick={() => navigate('/teacher')}
                            className="mb-3 text-sm text-gray-400 hover:text-white"
                        >
                            ← К курсам
                        </button>

                        <h1 className="text-3xl font-bold">
                            {course.title}
                        </h1>

                        {course.description && (
                            <p className="mt-2 text-gray-400">
                                {course.description}
                            </p>
                        )}
                    </div>

                    <Link to={`/teacher/analytics?course=${course.id}`}
                        className="rounded-xl border border-white/10 px-4 py-2 text-sm text-violet-200 hover:bg-white/5">
                        Аналитика курса
                    </Link>
                    <button
                        onClick={() => navigate('/dashboard')}
                        className="rounded-xl border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5"
                    >
                        На главную
                    </button>
                </div>

                {error && (
                    <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
                        {error}
                    </div>
                )}

                <details className="mb-6 rounded-xl border border-white/10 bg-[#12121d] p-4">
                    <summary className="cursor-pointer font-medium">Настройки курса</summary>
                    <form key={JSON.stringify(course)} onSubmit={saveCourseSettings} className="mt-4 space-y-3">
                        <label className="block text-sm">Название <input name="title" defaultValue={course.title} maxLength={150} required className={fieldClass} /></label>
                        <label className="block text-sm">Предмет <input name="subject" defaultValue={course.subject ?? ''} maxLength={100} className={fieldClass} /></label>
                        <label className="block text-sm">Описание <textarea name="description" defaultValue={course.description ?? ''} maxLength={1000} rows={4} className={fieldClass} /></label>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="privateCourse" defaultChecked={course.privateCourse} /> Приватный курс</label>
                        <label className="block text-sm">Новый код доступа
                            <input name="accessCode" pattern="[A-Za-z0-9]{4,6}" maxLength={6}
                                placeholder="Оставьте пустым, чтобы сохранить текущий" className={fieldClass} />
                        </label>
                        <div className="flex flex-wrap justify-between gap-2">
                            <Button type="submit" disabled={savingSettings || deletingCourse}>Сохранить курс</Button>
                            <Button variant="danger" onClick={() => void removeCourse()} disabled={savingSettings || deletingCourse}>Удалить курс</Button>
                        </div>
                    </form>
                </details>

                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-semibold">Модули курса</h2>
                        <p className="mt-1 text-sm text-gray-500">
                            Создавай модули и добавляй в них уроки
                        </p>
                    </div>

                    <span className="rounded-lg bg-violet-500/10 px-3 py-1.5 text-sm text-violet-300">
                        {modules.length} модулей
                    </span>
                </div>

                <div className="space-y-4">
                    {modules.map((module, index) => {
                        const expanded = expandedModules.includes(module.id)
                        const lessonActionPending = lessonAction !== null
                        const creatingLesson =
                            lessonAction?.type === 'create' && lessonAction.moduleId === module.id

                        return (
                            <div
                                key={module.id}
                                className="overflow-hidden rounded-2xl border border-white/10 bg-[#12121c]"
                            >
                                <div className="flex items-center gap-4 p-5">
                                    <button
                                        onClick={() => toggleModule(module.id)}
                                        className="flex min-w-0 flex-1 items-center gap-4 text-left"
                                    >
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 font-semibold text-violet-300">
                                            {index + 1}
                                        </span>

                                        <div className="min-w-0 flex-1">
                                            <h3 className="truncate font-semibold">
                                                {module.title}
                                            </h3>

                                            <p className="mt-1 text-sm text-gray-500">
                                                {module.lessons.length} уроков
                                            </p>
                                        </div>

                                        <span className="text-gray-500">
                                            {expanded ? '▲' : '▼'}
                                        </span>
                                    </button>

                                    <button
                                        onClick={() => deleteModule(module.id)}
                                        className="shrink-0 rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-red-500/10"
                                    >
                                        Удалить
                                    </button>
                                </div>

                                {module.description && (
                                    <p className="border-t border-white/5 px-5 py-3 text-sm text-gray-400">
                                        {module.description}
                                    </p>
                                )}

                                {expanded && (
                                    <div className="border-t border-white/10 bg-[#0e0e17] p-5">
                                        <details className="mb-4 rounded-lg border border-white/10 p-3">
                                            <summary className="cursor-pointer text-sm">Редактировать модуль</summary>
                                            <form onSubmit={event => void saveModuleSettings(event, module.id)} className="mt-3 space-y-2">
                                                <label className="block text-sm">Название <input name="title" defaultValue={module.title}
                                                    required maxLength={150} className={fieldClass} /></label>
                                                <label className="block text-sm">Описание <textarea name="description" defaultValue={module.description ?? ''}
                                                    rows={3} className={fieldClass} /></label>
                                                <Button size="sm" type="submit" disabled={savingSettings}>Сохранить модуль</Button>
                                            </form>
                                        </details>
                                        <div className="mb-4 flex items-center justify-between">
                                            <h4 className="font-medium text-gray-200">
                                                Уроки модуля
                                            </h4>

                                            <span className="text-xs text-gray-500">
                                                {module.lessons.length} шт.
                                            </span>
                                        </div>

                                        {module.lessons.length === 0 ? (
                                            <p className="mb-4 text-sm text-gray-500">
                                                В этом модуле пока нет уроков
                                            </p>
                                        ) : (
                                            <div className="mb-5 space-y-2">
                                                {module.lessons.map((lesson, lessonIndex) => (
                                                    <div
                                                        key={lesson.id}
                                                        className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3"
                                                    >
                                                        <span className="text-sm text-gray-500">
                                                            {lessonIndex + 1}.
                                                        </span>

                                                        <button
                                                            onClick={() =>
                                                                navigate(
                                                                    `/teacher/courses/${id}/modules/${module.id}/lessons/${lesson.id}`
                                                                )
                                                            }
                                                            className="min-w-0 flex-1 truncate text-left text-sm text-gray-200 hover:text-violet-300"
                                                        >
                                                            {lesson.title}
                                                        </button>

                                                        <div className="flex shrink-0 items-center gap-1">
                                                            <button
                                                                type="button"
                                                                title="Переместить вверх"
                                                                aria-label={`Переместить урок «${lesson.title}» вверх`}
                                                                disabled={lessonActionPending || lessonIndex === 0}
                                                                onClick={() => moveLesson(module, lessonIndex, -1)}
                                                                className="rounded-lg p-2 text-gray-400 hover:bg-white/5 disabled:opacity-40"
                                                            >
                                                                <ArrowUp aria-hidden="true" size={16} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                title="Переместить вниз"
                                                                aria-label={`Переместить урок «${lesson.title}» вниз`}
                                                                disabled={
                                                                    lessonActionPending ||
                                                                    lessonIndex === module.lessons.length - 1
                                                                }
                                                                onClick={() => moveLesson(module, lessonIndex, 1)}
                                                                className="rounded-lg p-2 text-gray-400 hover:bg-white/5 disabled:opacity-40"
                                                            >
                                                                <ArrowDown aria-hidden="true" size={16} />
                                                            </button>
                                                        </div>
                                                        <button
                                                            onClick={() =>
                                                                deleteLesson(module.id, lesson.id)
                                                            }
                                                            disabled={lessonActionPending}
                                                            className="rounded-lg px-2 py-1 text-xs text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                                                        >
                                                            Удалить
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <form
                                            onSubmit={(e) => createLesson(module.id, e)}
                                            className="rounded-xl border border-white/10 bg-[#12121c] p-4"
                                        >
                                            <h5 className="mb-3 text-sm font-medium">
                                                Добавить урок
                                            </h5>

                                            <div className="flex flex-col gap-3 sm:flex-row">
                                                <input
                                                    value={lessonTitles[module.id] || ''}
                                                    onChange={(e) =>
                                                        setLessonTitles((current) => ({
                                                            ...current,
                                                            [module.id]: e.target.value
                                                        }))
                                                    }
                                                    maxLength={150}
                                                    placeholder="Название урока"
                                                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0b0b12] px-4 py-2.5 text-sm outline-none focus:border-violet-500"
                                                />

                                                <button
                                                    type="submit"
                                                    disabled={lessonActionPending}
                                                    className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium hover:bg-violet-500 disabled:opacity-50"
                                                >
                                                    {creatingLesson ? 'Создание...' : 'Добавить'}
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>

                <form
                    onSubmit={createModule}
                    className="mt-8 rounded-2xl border border-dashed border-violet-500/30 bg-violet-500/[0.03] p-6"
                >
                    <h3 className="mb-4 text-lg font-semibold">
                        Создать новый модуль
                    </h3>

                    <div className="space-y-3">
                        <input
                            value={moduleTitle}
                            onChange={(e) => setModuleTitle(e.target.value)}
                            placeholder="Название модуля"
                            className="w-full rounded-xl border border-white/10 bg-[#12121c] px-4 py-3 text-sm outline-none focus:border-violet-500"
                        />

                        <textarea
                            value={moduleDescription}
                            onChange={(e) => setModuleDescription(e.target.value)}
                            placeholder="Описание модуля (необязательно)"
                            rows={3}
                            className="w-full resize-none rounded-xl border border-white/10 bg-[#12121c] px-4 py-3 text-sm outline-none focus:border-violet-500"
                        />

                        <button
                            type="submit"
                            disabled={creatingModule || !moduleTitle.trim()}
                            className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-medium hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {creatingModule ? 'Создание...' : '+ Создать модуль'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

export default CoursePage
