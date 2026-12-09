import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import MarkdownEditor from '../editor/MarkdownEditor'
import MarkdownPreview from '../editor/MarkdownPreview'
import { lessonTaskLabels, type LessonTask } from './lessonTasks'

interface Props {
    lessonUrl: string
}

function LessonTaskEditor({ lessonUrl }: Props) {
    const tasksUrl = `${lessonUrl}/tasks`
    const [tasks, setTasks] = useState<LessonTask[]>([])
    const [title, setTitle] = useState('')
    const [type, setType] = useState<LessonTask['type']>('TEST')
    const [statement, setStatement] = useState('')
    const [video, setVideo] = useState<File | null>(null)
    const videoInput = useRef<HTMLInputElement>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        const controller = new AbortController()

        async function loadTasks() {
            try {
                const response = await fetch(tasksUrl, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                    signal: controller.signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить задания')
                const data: LessonTask[] = await response.json()
                if (!controller.signal.aborted) setTasks(data)
            } catch {
                if (!controller.signal.aborted) setError('Не удалось загрузить список заданий.')
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }

        void loadTasks()
        return () => controller.abort()
    }, [tasksUrl])

    const missingContent = (type === 'CODING_TASK' && !statement.trim()) || (type === 'VIDEO' && !video)

    async function addTask(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (saving || missingContent) return

        setSaving(true)
        setError('')
        try {
            const authorization = `Bearer ${localStorage.getItem('token')}`
            let videoFileId: string | null = null
            if (type === 'VIDEO' && video) {
                const formData = new FormData()
                formData.append('file', video)
                const upload = await fetch(`${lessonUrl}/files`, {
                    method: 'POST',
                    headers: { Authorization: authorization },
                    body: formData,
                })
                if (!upload.ok) throw new Error('Не удалось загрузить видео.')
                const file: { id: string } = await upload.json()
                videoFileId = file.id
            }

            const response = await fetch(tasksUrl, {
                method: 'POST',
                headers: {
                    Authorization: authorization,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    title, type, videoFileId,
                    statement: type === 'CODING_TASK' ? statement : null,
                }),
            })
            if (!response.ok) throw new Error('Не удалось добавить задание. Попробуйте ещё раз.')

            const task: LessonTask = await response.json()
            setTasks(previous => [...previous, task])
            setTitle('')
            setStatement('')
            setVideo(null)
            if (videoInput.current) videoInput.current.value = ''
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось добавить задание.')
        } finally {
            setSaving(false)
        }
    }

    const fieldClass = 'mt-1 w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-2'

    return (
        <section className="mt-8 border-t border-white/10 pt-6">
            <h2 className="mb-4 text-xl font-semibold">Задания урока</h2>

            {loading && <p role="status" className="mb-4 text-gray-400">Загружаем задания…</p>}
            {error && <p role="status" className="mb-4 text-red-400">{error}</p>}
            {tasks.length > 0 && (
                <ul className="mb-5 divide-y divide-white/10">
                    {tasks.map(task => (
                        <li key={task.id} className="py-2 break-words">
                            {task.type === 'TEST' ? (
                                <Link
                                    to={`tasks/${task.id}/test`}
                                    className="text-violet-300 underline"
                                >
                                    {task.title ?? lessonTaskLabels[task.type]}
                                </Link>
                            ) : task.type === 'CODING_TASK' ? (
                                <details>
                                    <summary className="cursor-pointer">
                                        {task.title ?? lessonTaskLabels[task.type]}
                                    </summary>
                                    {task.statement && (
                                        <div className="mt-2">
                                            <MarkdownPreview content={task.statement} />
                                        </div>
                                    )}
                                </details>
                            ) : (task.title ?? lessonTaskLabels[task.type])}
                        </li>
                    ))}
                </ul>
            )}

            <form onSubmit={addTask} className="space-y-4">
                <label className="block text-sm">
                    Название задания (необязательно)
                    <input
                        className={fieldClass}
                        value={title}
                        onChange={event => setTitle(event.target.value)}
                        maxLength={150}
                    />
                </label>
                <label className="block text-sm">
                    Тип задания
                    <select
                        className={fieldClass}
                        value={type}
                        onChange={event => {
                            setType(event.target.value as LessonTask['type'])
                            setVideo(null)
                        }}
                    >
                        <option value="VIDEO">Видео</option>
                        <option value="TEST">Тест</option>
                        <option value="CODING_TASK">Задача на программирование</option>
                    </select>
                </label>
                {type === 'VIDEO' && (
                    <label className="block text-sm">
                        Видеофайл (MP4 или WebM)
                        <input
                            ref={videoInput}
                            type="file"
                            accept="video/mp4,video/webm"
                            className={fieldClass}
                            onChange={event => setVideo(event.target.files?.[0] ?? null)}
                            required
                        />
                    </label>
                )}
                {type === 'CODING_TASK' && (
                    <MarkdownEditor
                        title="Условие задачи"
                        value={statement}
                        onChange={setStatement}
                        placeholder="Опишите задачу, формат ввода и вывода"
                    />
                )}
                <button
                    type="submit"
                    disabled={loading || saving || missingContent}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-sm
                        hover:bg-violet-500 disabled:opacity-50"
                >
                    {saving ? 'Добавляем…' : 'Добавить задание'}
                </button>
            </form>
        </section>
    )
}

export default LessonTaskEditor
