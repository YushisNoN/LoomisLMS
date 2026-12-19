import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '../components/ui/Button'
import MarkdownPreview from '../components/editor/MarkdownPreview'
import CourseProgress from '../components/course/CourseProgress'
import UnenrollButton from '../components/course/UnenrollButton'
import CourseReviews from '../components/course/CourseReviews'
import { useAuth } from '../context/AuthContext'

interface Course { id: string; title: string; description: string | null; privateCourse?: boolean; subject?: string; author?: string }
interface Lesson { id: string; title: string; position: number }
interface Module { id: string; title: string; description: string | null; position: number; lessons?: Lesson[] }

function CourseSyllabusPage() {
    const { id = '' } = useParams()
    const navigate = useNavigate()
    const { user } = useAuth()
    const isStudent = user?.role === 'STUDENT'
    const [course, setCourse] = useState<Course | null>(null)
    const [modules, setModules] = useState<Module[]>([])
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [isEnrolled, setIsEnrolled] = useState(false)
    const [accessCode, setAccessCode] = useState('')
    const token = localStorage.getItem('token')

    useEffect(() => {
        const controller = new AbortController()
        const headers = { Authorization: `Bearer ${token}` }
        Promise.all([
            fetch(`http://localhost:8080/api/courses/${id}/student`, { headers, signal: controller.signal }),
            fetch(`http://localhost:8080/api/courses/${id}/modules/student`, { headers, signal: controller.signal }),
            isStudent ? fetch(`http://localhost:8080/api/courses/my/enrolled`, { headers, signal: controller.signal }) : null,
        ]).then(async ([courseResponse, modulesResponse, enrolledResponse]) => {
            if (!courseResponse.ok || !modulesResponse.ok || (enrolledResponse && !enrolledResponse.ok)) throw new Error('Не удалось загрузить программу курса')
            const [courseData, moduleData, enrolledCourses]: [Course, Module[], Course[]] = await Promise.all([
                courseResponse.json(), modulesResponse.json(), enrolledResponse?.json() ?? [],
            ])
            const withLessons = await Promise.all(moduleData.map(async module => {
                const response = await fetch(`http://localhost:8080/api/courses/${id}/modules/${module.id}/lessons/student`, {
                    headers, signal: controller.signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить список уроков')
                return { ...module, lessons: await response.json() as Lesson[] }
            }))
            setCourse(courseData)
            setModules(withLessons)
            setIsEnrolled(enrolledCourses.some(enrolledCourse => enrolledCourse.id === id))
        }).catch(reason => {
            if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Ошибка загрузки')
        }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
        return () => controller.abort()
    }, [id, token, isStudent])

    async function enroll() {
        if (!course) return
        if (!user) {
            navigate('/login')
            return
        }
        if (isEnrolled) {
            navigate(`/learn/courses/${id}`)
            return
        }
        if (course.privateCourse && accessCode.length < 4) {
            setError('Введите код доступа из 4–6 символов.')
            return
        }
        setBusy(true)
        setError('')
        try {
            const response = await fetch(`http://localhost:8080/api/courses/${id}/enroll`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ accessCode: course.privateCourse ? accessCode : null }),
            })
            if (!response.ok) throw new Error(response.status === 403 ? 'Неверный код доступа' : 'Не удалось записаться')
            navigate(`/learn/courses/${id}`)
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Не удалось записаться')
        } finally { setBusy(false) }
    }

    if (loading) return <main className="min-h-screen bg-[#0b0b12] p-10 text-gray-300">Загружаем программу курса…</main>
    if (error && !course) return <main className="min-h-screen bg-[#0b0b12] p-10 text-red-400">{error}</main>
    if (!course) return null

    return <main className="min-h-screen bg-[#0b0b12] px-5 py-8 text-white sm:px-10">
        <div className="mx-auto max-w-4xl">
            <Button variant="secondary" onClick={() => navigate(-1)}>← Назад</Button>
            <header className="my-8 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-violet-950/60 via-[#151522] to-[#12121d] p-7 sm:p-10">
                <p className="text-sm font-medium text-violet-300">Программа курса</p>
                <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{course.title}</h1>
                {(course.subject || course.author) && <p className="mt-2 text-sm text-gray-300">
                    {[course.subject, course.author].filter(Boolean).join(' · ')}
                </p>}
                <div className="mt-5 max-w-3xl text-gray-300">
                    {course.description
                        ? <MarkdownPreview content={course.description} />
                        : <p className="leading-7 text-gray-400">Описание курса пока не добавлено.</p>}
                </div>
                {isEnrolled && <div className="max-w-md"><CourseProgress key={id} courseId={id} /></div>}
                <div className="mt-7 flex flex-wrap items-end gap-3">
                    {isStudent && course.privateCourse && !isEnrolled && <label className="min-w-56 flex-1 text-sm text-gray-300">
                        Код доступа
                        <input value={accessCode} onChange={event => setAccessCode(event.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6))}
                            minLength={4} maxLength={6} placeholder="4–6 символов" className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0b12] px-4 py-3 font-mono tracking-widest outline-none focus:border-violet-500" />
                    </label>}
                    {(!user || isStudent) && <Button disabled={busy || (isStudent && !isEnrolled && !!course.privateCourse && accessCode.length < 4)} onClick={enroll}>
                        {!user ? 'Войти, чтобы записаться' : busy ? 'Записываем…' : isEnrolled ? 'Продолжить обучение' : 'Записаться на курс'}
                    </Button>}
                    {isEnrolled && <UnenrollButton courseId={id} title={course.title} onUnenrolled={() => {
                        setIsEnrolled(false)
                        setAccessCode('')
                    }} />}
                </div>
                {isStudent && course.privateCourse && !isEnrolled && <p className="mt-2 text-xs text-gray-500">Для приватного курса введите код, полученный от преподавателя.</p>}
                {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
            </header>
            <section className="rounded-2xl border border-white/10 bg-[#12121d] p-7">
                <h2 className="text-xl font-semibold">Программа и модули</h2>
                {modules.length ? <ol className="mt-5 space-y-3">{modules.map((module, index) => <li key={module.id} className="rounded-xl border border-white/10 p-4">
                    <h3 className="font-medium">{index + 1}. {module.title}</h3>
                    {module.description && <p className="mt-2 text-sm leading-6 text-gray-400">{module.description}</p>}
                    {module.lessons?.length ? <ol className="mt-4 space-y-2 border-l border-violet-500/20 pl-4">
                        {module.lessons.map((lesson, lessonIndex) => <li key={lesson.id} className="flex items-center gap-3 text-sm text-gray-300">
                            <span className="text-xs tabular-nums text-gray-500">{index + 1}.{lessonIndex + 1}</span>
                            <span>{lesson.title}</span>
                        </li>)}
                    </ol> : <p className="mt-3 text-sm text-gray-500">Уроки скоро появятся.</p>}
                </li>)}</ol> : <p className="mt-4 text-sm text-gray-400">Модули пока не добавлены.</p>}
            </section>
            <CourseReviews key={id} courseId={id} enrolled={isEnrolled} />
        </div>
    </main>
}

export default CourseSyllabusPage
