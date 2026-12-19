import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import LessonTaskEditor from '../components/lesson/LessonTaskEditor'
import TaskDiscussion from '../components/lesson/TaskDiscussion'
import Button from '../components/ui/Button'

interface Lesson {
    id: string
    title: string
}

function LessonPage() {
    const { id, moduleId, lessonId } = useParams()
    const lessonUrl = `http://localhost:8080/api/courses/${id}/modules/${moduleId}/lessons/${lessonId}`
    return <LessonDetails key={lessonUrl} lessonUrl={lessonUrl} courseId={id} moduleId={moduleId} lessonId={lessonId} />
}

function LessonDetails({ lessonUrl, courseId, moduleId, lessonId }: { lessonUrl: string, courseId?: string, moduleId?: string, lessonId?: string }) {
    const [lesson, setLesson] = useState<Lesson | null>(null)
    const [title, setTitle] = useState('')
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        const controller = new AbortController()

        async function loadLesson() {
            try {
                const response = await fetch(lessonUrl, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                    signal: controller.signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить урок.')
                const data: Lesson = await response.json()
                if (controller.signal.aborted) return
                setLesson(data)
                setTitle(data.title)
            } catch {
                if (!controller.signal.aborted) setError('Не удалось загрузить урок.')
            }
        }

        void loadLesson()
        return () => controller.abort()
    }, [lessonUrl])

    async function saveTitle(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!lesson || !title.trim() || saving) return
        setSaving(true)
        setError('')
        try {
            const response = await fetch(lessonUrl, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ title }),
            })
            if (!response.ok) throw new Error('Не удалось сохранить название урока.')
            const data: Lesson = await response.json()
            setLesson(data)
            setTitle(data.title)
        } catch {
            setError('Не удалось сохранить название урока.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
            <Link to={`/teacher/courses/${courseId}`} className="text-sm text-violet-300 hover:underline">
                ← К курсу
            </Link>
            <h1 className="mb-4 mt-4 text-2xl font-bold">{lesson?.title ?? 'Урок'}</h1>
            {error && <p role="status" className="mb-4 text-red-400">{error}</p>}
            {!lesson && !error && <p role="status">Загружаем урок…</p>}
            {lesson && (
                <div className="rounded-2xl border border-white/10 bg-[#12121d] p-4 sm:p-6">
                    <form onSubmit={saveTitle} className="flex flex-wrap items-end gap-3">
                        <label className="min-w-0 flex-1 text-sm">
                            Название урока
                            <input
                                value={title}
                                onChange={event => setTitle(event.target.value)}
                                maxLength={150}
                                required
                                className="mt-1 block w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2"
                            />
                        </label>
                        <Button type="submit" disabled={saving || !title.trim() || title.trim() === lesson.title}>
                            {saving ? 'Сохраняем…' : 'Сохранить название'}
                        </Button>
                    </form>
                    <LessonTaskEditor lessonUrl={lessonUrl} courseId={courseId} moduleId={moduleId} lessonId={lessonId} />
                    <TaskDiscussion key={lessonId} title="Обсуждение урока"
                        path={`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/comments`} />
                </div>
            )}
        </main>
    )
}

export default LessonPage
