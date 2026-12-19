import { useCallback, useEffect, useState } from 'react'
import { Check, Minus, X } from 'lucide-react'
import MarkdownPreview from '../editor/MarkdownPreview'
import TaskMedia from './TaskMedia'
import StudentCodingTask from './StudentCodingTask'
import StudentTest from './StudentTest'
import TaskDiscussion from './TaskDiscussion'
import WrittenTask from './WrittenTask'
import { lessonTaskIcons, lessonTaskLabels, taskOutcomeRank, type LessonTask, type TaskOutcome } from './lessonTasks'

const outcomeStyles = {
    PASSED: { label: 'Пройдено', icon: Check, color: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 aria-pressed:border-emerald-400 aria-pressed:bg-emerald-500/25' },
    PARTIAL: { label: 'Частичный результат', icon: Minus, color: 'border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 aria-pressed:border-amber-400 aria-pressed:bg-amber-500/25' },
    INCORRECT: { label: 'Неверный ответ или ошибка', icon: X, color: 'border-rose-400/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 aria-pressed:border-rose-400 aria-pressed:bg-rose-500/25' },
}

function isPdfPresentation(task: LessonTask) {
    return task.type === 'PRESENTATION' && task.mediaContentType === 'application/pdf' && !!task.mediaUrl
}

interface Props {
    courseId: string
    moduleId: string
    lessonId: string
    preview: boolean
    onProgressChange?: () => void
}

function StudentLessonTabs({ courseId, moduleId, lessonId, preview, onProgressChange }: Props) {
    const [tasks, setTasks] = useState<LessonTask[]>([])
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
    const [loadAttempt, setLoadAttempt] = useState(0)
    const [activeTaskId, setActiveTaskId] = useState<string | null>(null)
    const [openedTasks, setOpenedTasks] = useState<string[]>([])
    const updateOutcome = useCallback((taskId: string, outcome: TaskOutcome) => {
        setTasks(previous => previous.map(task => {
            if (task.id !== taskId || (task.outcome && taskOutcomeRank[task.outcome] >= taskOutcomeRank[outcome])) return task
            return { ...task, outcome }
        }))
        if (outcome !== 'INCORRECT') onProgressChange?.()
    }, [onProgressChange])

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
    const neutralTab = 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10 aria-pressed:border-violet-400 aria-pressed:bg-violet-500/20 aria-pressed:text-violet-100'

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
                    const outcome = !preview && task.outcome ? outcomeStyles[task.outcome] : null
                    const tabLabel = [task.title, label, outcome?.label].filter(Boolean).join(' · ')

                    return (
                        <button
                            key={task.id}
                            type="button"
                            className={`relative grid size-11 shrink-0 place-items-center rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 ${outcome?.color ?? neutralTab}`}
                            title={tabLabel}
                            aria-label={tabLabel}
                            aria-pressed={activeTask?.id === task.id}
                            onClick={() => selectTask(task.id)}
                        >
                            <Icon aria-hidden="true" className="size-5" />
                            {outcome && <outcome.icon aria-hidden="true" className="absolute right-0.5 top-0.5 size-3" />}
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
            {activeTask?.type === 'WRITTEN' && <div>
                <MarkdownPreview content={activeTask.statement ?? ''} />
                {!preview && <WrittenTask key={activeTask.id}
                    url={`http://localhost:8080/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/tasks/${activeTask.id}/written`}
                    taskId={activeTask.id} onOutcomeChange={updateOutcome} />}
            </div>}
            {(activeTask?.type === 'VIDEO' || activeTask?.type === 'PRESENTATION') && !isPdfPresentation(activeTask) && (
                <TaskMedia key={activeTask.id} task={activeTask} />
            )}
            {tasks.filter(task => isPdfPresentation(task) && (openedTasks.includes(task.id) || activeTask?.id === task.id)).map(task => (
                <div key={task.id} hidden={task.id !== activeTask?.id}>
                    <TaskMedia task={task} />
                </div>
            ))}
            {tasks.filter(task => task.type === 'CODING_TASK' && (openedTasks.includes(task.id) || activeTask?.id === task.id)).map(task => (
                <div key={task.id} hidden={task.id !== activeTask?.id}>
                    <StudentCodingTask
                        courseId={courseId} moduleId={moduleId} lessonId={lessonId} taskId={task.id}
                        statement={task.statement} languages={task.languages} preview={preview}
                        timeLimitMs={task.timeLimitMs} memoryLimitMb={task.memoryLimitMb}
                        maxAttempts={task.maxAttempts}
                        onOutcomeChange={updateOutcome}
                    />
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
                        onOutcomeChange={updateOutcome}
                    />
                </div>
            ))}
            {activeTask && <TaskDiscussion key={`discussion:${activeTask.id}`}
                path={`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/tasks/${activeTask.id}/comments`} />}
        </div>
    )
}

export default StudentLessonTabs
