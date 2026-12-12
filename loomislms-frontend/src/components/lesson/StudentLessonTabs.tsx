import { useEffect, useState } from 'react'
import MarkdownPreview from '../editor/MarkdownPreview'
import TaskMedia from './TaskMedia'
import StudentCodingTask from './StudentCodingTask'
import StudentTest from './StudentTest'
import { lessonTaskIcons, lessonTaskLabels, type LessonTask } from './lessonTasks'

interface Props {
    courseId: string
    moduleId: string
    lessonId: string
    preview: boolean
}

function StudentLessonTabs({ courseId, moduleId, lessonId, preview }: Props) {
    const [tasks, setTasks] = useState<LessonTask[]>([])
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
    const [loadAttempt, setLoadAttempt] = useState(0)
    const [activeTaskId, setActiveTaskId] = useState<string | null>(null)
    const [openedTasks, setOpenedTasks] = useState<string[]>([])

    useEffect(() => {
        const controller = new AbortController()
        const courseUrl = `http://localhost:8080/api/courses/${courseId}`
        const lessonUrl = `${courseUrl}/modules/${moduleId}/lessons/${lessonId}`
        const tasksUrl = preview ? `${lessonUrl}/tasks` : `${lessonUrl}/tasks/student`

        async function loadTasks() {
            try {
                const response = await fetch(tasksUrl, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                    signal: controller.signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить задания')

                const data: LessonTask[] = await response.json()
                if (controller.signal.aborted) return
                setTasks(data)
                setStatus('ready')
            } catch {
                if (!controller.signal.aborted) setStatus('error')
            }
        }

        void loadTasks()
        return () => controller.abort()
    }, [courseId, moduleId, lessonId, loadAttempt, preview])

    function selectTask(taskId: string) {
        const currentId = activeTask?.id
        if (currentId && !openedTasks.includes(currentId)) {
            setOpenedTasks([...openedTasks, currentId])
        }
        setActiveTaskId(taskId)
    }

    const activeTask = tasks.find(task => task.id === activeTaskId) ?? tasks[0]
    const tabClass = 'grid size-11 shrink-0 place-items-center rounded-md border '
        + 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10 '
        + 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 '
        + 'aria-pressed:border-violet-400 aria-pressed:bg-violet-500/20 aria-pressed:text-violet-100'

    return (
        <div>
            <div
                role="group"
                aria-label="Содержимое урока"
                className="mb-5 flex gap-2 overflow-x-auto border-b border-white/10 pb-2"
            >
                {tasks.map((task, index) => {
                    const Icon = lessonTaskIcons[task.type]
                    const label = `${index + 1}. ${lessonTaskLabels[task.type]}`
                    const tabLabel = task.title ? `${task.title} — ${label}` : label

                    return (
                        <button
                            key={task.id}
                            type="button"
                            className={tabClass}
                            title={tabLabel}
                            aria-label={tabLabel}
                            aria-pressed={activeTask?.id === task.id}
                            onClick={() => selectTask(task.id)}
                        >
                            <Icon aria-hidden="true" className="size-5" />
                        </button>
                    )
                })}
            </div>

            {status === 'loading' && (
                <p role="status" className="mb-4 text-sm text-gray-400">Загружаем задания…</p>
            )}
            {status === 'error' && (
                <div className="mb-4 text-sm text-red-400">
                    <span role="status">Не удалось загрузить задания. </span>
                    <button
                        type="button"
                        className="text-violet-300 underline"
                        onClick={() => {
                            setStatus('loading')
                            setLoadAttempt(attempt => attempt + 1)
                        }}
                    >
                        Повторить
                    </button>
                </div>
            )}

            {status === 'ready' && !activeTask && (
                <p className="text-gray-400">В уроке пока нет заданий.</p>
            )}
            {activeTask?.title && (
                <h4 className="mb-4 text-lg font-semibold wrap-break-word">
                    {activeTask.title}
                </h4>
            )}
            {activeTask?.type === 'THEORY' && (
                <MarkdownPreview content={activeTask.statement ?? ''} />
            )}
            {(activeTask?.type === 'VIDEO' || activeTask?.type === 'PRESENTATION') && (
                <TaskMedia key={activeTask.id} task={activeTask} />
            )}
            {tasks.filter(task => task.type === 'CODING_TASK' && (openedTasks.includes(task.id) || activeTask?.id === task.id)).map(task => (
                <div key={task.id} hidden={task.id !== activeTask?.id}>
                    <StudentCodingTask statement={task.statement} languages={task.languages} preview={preview} />
                </div>
            ))}
            {tasks.filter(task => task.type === 'TEST' && (openedTasks.includes(task.id) || activeTask?.id === task.id)).map(task => (
                <div key={task.id} hidden={task.id !== activeTask?.id}>
                    <StudentTest
                        courseId={courseId}
                        moduleId={moduleId}
                        lessonId={lessonId}
                        taskId={task.id}
                        preview={preview}
                    />
                </div>
            ))}
        </div>
    )
}

export default StudentLessonTabs
