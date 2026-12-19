
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '../components/ui/Button'
import StudentLessonTabs from '../components/lesson/StudentLessonTabs'
import TaskDiscussion from '../components/lesson/TaskDiscussion'
import CourseNavigation from '../components/course/CourseNavigation'
import CourseProgress, { learningStatusLabels, type Progress } from '../components/course/CourseProgress'
import UnenrollButton from '../components/course/UnenrollButton'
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

    const preview = user?.role === 'TEACHER' || user?.role === 'ADMIN'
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
    const [progressRevision, setProgressRevision] = useState(0)
    const [initialProgress, setInitialProgress] = useState<Progress | null>(null)
    const [progress, setProgress] = useState<Progress | null>(null)
    const [activityError, setActivityError] = useState('')
    const [completing, setCompleting] = useState(false)
    const refreshProgress = useCallback(() => setProgressRevision(value => value + 1), [])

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
                    fetch(preview ? courseUrl : `${courseUrl}/learning`, { headers, signal }),
                    fetch(`${courseUrl}/modules${viewSuffix}`, { headers, signal }),
                ])

                if (!preview && courseResponse.status === 403) {
                    if (!signal.aborted) navigate(`/courses/${courseId}`, { replace: true })
                    return
                }
                if (!courseResponse.ok || !modulesResponse.ok) {
                    throw new Error('Не удалось загрузить курс')
                }

                const courseData: Course = await courseResponse.json()
                const modulesData: Module[] = await modulesResponse.json()
                let overview: Progress | null = null
                if (!preview) {
                    const response = await fetch(`${courseUrl}/progress`, { headers, signal })
                    if (!response.ok) throw new Error('Не удалось загрузить прогресс курса')
                    overview = await response.json()
                }
                if (signal.aborted) return

                setCourse(courseData)
                setModules(modulesData)
                setInitialProgress(overview)
                setProgress(overview)
                const next = overview?.lessons.find(lesson => lesson.status !== 'COMPLETED')
                if (next) {
                    const nextModuleLessons = await loadModuleLessons(next.moduleId, signal)
                    if (signal.aborted || manualSelection.current) return
                    setExpandedModule(next.moduleId)
                    setInitialLessonStatus(null)
                    const nextLesson = nextModuleLessons?.find(lesson => lesson.id === next.lessonId)
                    if (nextLesson) openLesson(next.moduleId, nextLesson)
                } else void openFirstLesson(modulesData)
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
    }, [courseId, courseUrl, courseLoadAttempt, loadModuleLessons, navigate, openLesson, preview, viewSuffix])

    const selectedLessonId = selectedLesson?.id
    const selectedModuleId = selectedLesson?.moduleId
    const activityUrl = selectedLessonId && selectedModuleId
        ? `${courseUrl}/modules/${selectedModuleId}/lessons/${selectedLessonId}/activity` : ''

    useEffect(() => {
        if (preview || !activityUrl) return
        const controller = new AbortController()
        const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` }
        void fetch(activityUrl, { method: 'PUT', headers, signal: controller.signal })
            .then(response => { if (response.ok && !controller.signal.aborted) refreshProgress() })
            .catch(() => { /* The lesson itself remains open if recording the visit fails. */ })
        return () => controller.abort()
    }, [activityUrl, preview, refreshProgress])

    async function completeLesson() {
        if (!activityUrl) return
        setActivityError('')
        setCompleting(true)
        try {
            const response = await fetch(`${activityUrl}?complete=true`, {
                method: 'PUT', headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            })
            if (!response.ok) throw new Error('Не удалось завершить урок')
            refreshProgress()
        } catch {
            setActivityError('Не удалось завершить урок. Повторите попытку.')
        } finally {
            setCompleting(false)
        }
    }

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
        setActivityError('')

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

    const lessonProgress = progress?.lessons.find(item => item.lessonId === selectedLessonId)
    const lessonIndex = progress?.lessons.findIndex(item => item.lessonId === selectedLessonId) ?? -1
    const nextLesson = lessonIndex >= 0 ? progress?.lessons[lessonIndex + 1] : undefined

    async function openNextLesson() {
        const signal = courseRequest.current?.signal
        if (!nextLesson || !signal || signal.aborted) return
        const nextLessons = lessons[nextLesson.moduleId] ?? await loadModuleLessons(nextLesson.moduleId, signal)
        const lesson = nextLessons?.find(item => item.id === nextLesson.lessonId)
        if (signal.aborted) return
        setExpandedModule(nextLesson.moduleId)
        if (lesson) selectLesson(nextLesson.moduleId, lesson)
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
                    {!preview && <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
                        <div className="w-full max-w-md"><CourseProgress courseId={courseId} revision={progressRevision}
                            initial={initialProgress} onLoad={setProgress} /></div>
                        <UnenrollButton courseId={courseId} title={course.title}
                            onUnenrolled={() => navigate(`/courses/${courseId}`, { replace: true })} />
                    </div>}
                </div>

                <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
                    <CourseNavigation
                        modules={modules}
                        lessons={lessons}
                        expandedModule={expandedModule}
                        loadingModules={loadingModules}
                        moduleErrors={moduleErrors}
                        selectedLessonId={selectedLesson?.id ?? null}
                        progress={progress}
                        onToggleModule={toggleModule}
                        onRetryModule={requestModuleLessons}
                        onOpenLesson={selectLesson}
                    />

                    {selectedLesson ? (
                        <section key={selectedLesson.id} className="min-w-0 rounded-2xl border border-white/10
                            bg-[#12121d] p-4 sm:p-8">
                            <h3 className="mb-6 text-2xl font-bold wrap-break-word">
                                {selectedLesson.title}
                            </h3>

                            <StudentLessonTabs
                                courseId={courseId}
                                moduleId={selectedLesson.moduleId}
                                lessonId={selectedLesson.id}
                                preview={preview}
                                onProgressChange={refreshProgress}
                            />
                            {lessonProgress && <footer className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
                                <span className={lessonProgress.status === 'COMPLETED' ? 'text-sm text-emerald-300' : 'text-sm text-gray-400'}>
                                    {learningStatusLabels[lessonProgress.status]}
                                </span>
                                {lessonProgress.canCompleteManually && lessonProgress.status !== 'COMPLETED' && (
                                    <Button disabled={completing} onClick={() => void completeLesson()}>Завершить урок</Button>
                                )}
                                {nextLesson && (
                                    <Button onClick={() => void openNextLesson()}>Следующий урок →</Button>
                                )}
                                {activityError && <span role="alert" className="text-sm text-rose-300">{activityError}</span>}
                            </footer>}
                            <TaskDiscussion title="Обсуждение урока"
                                path={`/api/courses/${courseId}/modules/${selectedLesson.moduleId}/lessons/${selectedLesson.id}/comments`} />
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
