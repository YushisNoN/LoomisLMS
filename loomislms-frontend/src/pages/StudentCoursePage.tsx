
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '../components/ui/Button'
import StudentLessonTabs from '../components/lesson/StudentLessonTabs'
import CourseNavigation from '../components/course/CourseNavigation'
import type { Lesson, Module } from '../components/course/courseTypes'
import { useAuth } from '../context/AuthContext'

interface Course {
    id: string
    title: string
    createdAt: string
}

type SelectedLesson = Lesson & { moduleId: string }

function StudentCoursePage() {
    const { id = '' } = useParams()
    const { user } = useAuth()

    const preview = user?.role === 'TEACHER'
    return <StudentCourse key={`${id}:${preview}`} courseId={id} preview={preview} />
}

function StudentCourse({ courseId, preview }: { courseId: string; preview: boolean }) {
    const navigate = useNavigate()
    const courseUrl = `http://localhost:8080/api/courses/${courseId}`

    const viewSuffix = preview ? '' : '/student'

    const [course, setCourse] = useState<Course | null>(null)
    const [modules, setModules] = useState<Module[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState('')
    const [courseLoadAttempt, setCourseLoadAttempt] = useState(0)

    const [lessons, setLessons] = useState<Record<string, Lesson[]>>({})
    const [expandedModule, setExpandedModule] = useState<string | null>(null)
    const [loadingModules, setLoadingModules] = useState<Record<string, boolean>>({})
    const [moduleErrors, setModuleErrors] = useState<Record<string, string>>({})

    const [selectedLesson, setSelectedLesson] = useState<SelectedLesson | null>(null)
    const [initialLessonStatus, setInitialLessonStatus] =
        useState<'loading' | 'empty' | null>('loading')

    const manualSelection = useRef(false)
    const courseRequest = useRef<AbortController | null>(null)
    const moduleRequests = useRef(new Map<string, Promise<Lesson[] | null>>())

    const loadModuleLessons = useCallback((moduleId: string, signal: AbortSignal) => {
        const requests = moduleRequests.current
        const pending = requests.get(moduleId)
        if (pending) return pending

        setLoadingModules(previous => ({ ...previous, [moduleId]: true }))
        setModuleErrors(previous => ({ ...previous, [moduleId]: '' }))

        async function fetchLessons() {
            try {
                const token = localStorage.getItem('token')
                const url = `${courseUrl}/modules/${moduleId}/lessons${viewSuffix}`
                const response = await fetch(url, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal,
                })

                if (!response.ok) throw new Error('Не удалось загрузить уроки')

                const data: Lesson[] = await response.json()
                if (signal.aborted) return null

                setLessons(previous => ({ ...previous, [moduleId]: data }))
                return data
            } catch (error) {
                if (signal.aborted) return null
                console.error('[STUDENT LESSONS] Ошибка:', error)
                setModuleErrors(previous => ({
                    ...previous,
                    [moduleId]: 'Не удалось загрузить уроки',
                }))
                return null
            } finally {
                if (!signal.aborted) {
                    requests.delete(moduleId)
                    setLoadingModules(previous => ({ ...previous, [moduleId]: false }))
                }
            }
        }

        const request = fetchLessons()
        requests.set(moduleId, request)
        return request
    }, [courseUrl, viewSuffix])

    const openLesson = useCallback((moduleId: string, lesson: Lesson) => {
        setSelectedLesson({ ...lesson, moduleId })
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        courseRequest.current = controller
        const requests = moduleRequests.current

        async function openFirstLesson(courseModules: Module[]) {
            for (const module of courseModules) {
                const moduleLessons = await loadModuleLessons(module.id, signal)
                if (signal.aborted || manualSelection.current) return

                if (moduleLessons === null) {
                    setExpandedModule(module.id)
                    setInitialLessonStatus(null)
                    return
                }

                const firstLesson = moduleLessons[0]
                if (firstLesson) {
                    setExpandedModule(module.id)
                    setInitialLessonStatus(null)
                    openLesson(module.id, firstLesson)
                    return
                }
            }

            setInitialLessonStatus('empty')
        }

        async function loadCourse() {
            try {
                const token = localStorage.getItem('token')
                const headers = { Authorization: `Bearer ${token}` }
                const [courseResponse, modulesResponse] = await Promise.all([
                    fetch(`${courseUrl}${viewSuffix}`, { headers, signal }),
                    fetch(`${courseUrl}/modules${viewSuffix}`, { headers, signal }),
                ])

                if (!courseResponse.ok || !modulesResponse.ok) {
                    throw new Error('Не удалось загрузить курс')
                }

                const courseData: Course = await courseResponse.json()
                const modulesData: Module[] = await modulesResponse.json()
                if (signal.aborted) return

                setCourse(courseData)
                setModules(modulesData)
                void openFirstLesson(modulesData)
            } catch (error) {
                if (signal.aborted) return
                console.error('[STUDENT COURSE] Ошибка:', error)
                setError('Не удалось загрузить курс. Возможно, он больше недоступен.')
            } finally {
                if (!signal.aborted) setIsLoading(false)
            }
        }

        void loadCourse()

        return () => {
            controller.abort()
            requests.clear()
        }
    }, [courseUrl, courseLoadAttempt, loadModuleLessons, openLesson, viewSuffix])

    function toggleModule(moduleId: string) {
        manualSelection.current = true
        setInitialLessonStatus(null)

        if (expandedModule === moduleId) {
            setExpandedModule(null)
            return
        }

        setExpandedModule(moduleId)
        requestModuleLessons(moduleId)
    }

    function requestModuleLessons(moduleId: string) {
        const signal = courseRequest.current?.signal
        if (signal && !signal.aborted && !lessons[moduleId]) {
            void loadModuleLessons(moduleId, signal)
        }
    }

    function selectLesson(moduleId: string, lesson: Lesson) {
        manualSelection.current = true
        setInitialLessonStatus(null)
        if (selectedLesson?.id === lesson.id) return

        openLesson(moduleId, lesson)
    }

    function retryCourse() {
        setIsLoading(true)
        setError('')
        setCourseLoadAttempt(attempt => attempt + 1)
    }

    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#0b0b12] text-gray-400">
                Загружаем курс...
            </div>
        )
    }

    if (error || !course) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center
                gap-4 bg-[#0b0b12] px-6 text-center text-white">
                <p role="status" className="text-red-400">
                    {error || 'Курс не найден'}
                </p>

                <Button onClick={retryCourse}>Повторить загрузку</Button>
                <Button
                    variant="secondary"
                    onClick={() => navigate('/dashboard')}
                >
                    Вернуться в Dashboard
                </Button>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0b0b12] text-white">
            <header className="border-b border-white/10 bg-[#101019]">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
                    <div>
                        <h1 className="text-xl font-bold">
                            Loomis<span className="text-violet-400">LMS</span>
                        </h1>

                        <p className="text-xs text-gray-500">
                            {preview ? 'Предпросмотр курса' : 'Обучение'}
                        </p>
                    </div>

                    <Button
                        variant="secondary"
                        onClick={() => navigate('/dashboard')}
                    >
                        ← Дашборд
                    </Button>
                </div>
            </header>

            <main className="mx-auto max-w-6xl py-10 pl-13 pr-4 lg:px-6">
                <div className="mb-10">
                    <p className="mb-3 text-sm text-gray-500">
                        Dashboard / Мои курсы / {course.title}
                    </p>

                    <h2 className="text-3xl font-bold">
                        {course.title}
                    </h2>
                </div>

                <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
                    <CourseNavigation
                        modules={modules}
                        lessons={lessons}
                        expandedModule={expandedModule}
                        loadingModules={loadingModules}
                        moduleErrors={moduleErrors}
                        selectedLessonId={selectedLesson?.id ?? null}
                        onToggleModule={toggleModule}
                        onRetryModule={requestModuleLessons}
                        onOpenLesson={selectLesson}
                    />

                    {selectedLesson ? (
                        <section className="min-w-0 rounded-2xl border border-white/10
                            bg-[#12121d] p-4 sm:p-8">
                            <h3 className="mb-6 text-2xl font-bold wrap-break-word">
                                {selectedLesson.title}
                            </h3>

                            <StudentLessonTabs
                                key={selectedLesson.id}
                                courseId={courseId}
                                moduleId={selectedLesson.moduleId}
                                lessonId={selectedLesson.id}
                                preview={preview}
                            />
                        </section>
                    ) : (
                        <p
                            role="status"
                            className="rounded-2xl border border-white/10 bg-[#12121d]
                                px-6 py-10 text-center text-sm text-gray-400"
                        >
                            {initialLessonStatus === 'loading' && 'Ищем первый урок…'}
                            {initialLessonStatus === 'empty' && 'В курсе пока нет уроков.'}
                            {initialLessonStatus === null && (
                                'Откройте модуль и выберите урок в программе курса.'
                            )}
                        </p>
                    )}
                </div>
            </main>
        </div>
    )
}

export default StudentCoursePage
