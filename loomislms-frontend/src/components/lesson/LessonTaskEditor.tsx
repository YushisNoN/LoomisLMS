import { ArrowDown, ArrowUp, Plus, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import MarkdownEditor from '../editor/MarkdownEditor'
import Button from '../ui/Button'
import ProgrammingLanguagePicker from './ProgrammingLanguagePicker'
import TestQuestionEditor from './TestQuestionEditor'
import { lessonTaskIcons, lessonTaskLabels, type LessonTask, type ProgrammingLanguage } from './lessonTasks'

interface Props {
    lessonUrl: string
}

function LessonTaskEditor({ lessonUrl }: Props) {
    const tasksUrl = `${lessonUrl}/tasks`
    const [tasks, setTasks] = useState<LessonTask[]>([])
    const [title, setTitle] = useState('')
    const [type, setType] = useState<LessonTask['type']>('THEORY')
    const [statement, setStatement] = useState('')
    const [media, setMedia] = useState<File | null>(null)
    const [uploadedFileId, setUploadedFileId] = useState<string | null>(null)
    const [editor, setEditor] = useState<LessonTask | 'create' | null>(null)
    const editing = editor === 'create' ? null : editor
    const [moving, setMoving] = useState(false)
    const mediaInput = useRef<HTMLInputElement>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [availableLanguages, setAvailableLanguages] = useState<ProgrammingLanguage[] | null>(null)
    const [languageError, setLanguageError] = useState('')
    const [newLanguageIds, setNewLanguageIds] = useState<string[] | null>(null)
    const [saveError, setSaveError] = useState('')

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

        async function loadLanguages() {
            try {
                const response = await fetch(`${tasksUrl}/languages`, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                    signal: controller.signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить языки')
                const data: ProgrammingLanguage[] = await response.json()
                if (!controller.signal.aborted) setAvailableLanguages(data)
            } catch {
                if (!controller.signal.aborted) setLanguageError('Не удалось загрузить языки.')
            }
        }

        void loadTasks()
        void loadLanguages()
        return () => controller.abort()
    }, [tasksUrl])

    const selectedLanguages = newLanguageIds ?? availableLanguages?.map(language => language.id) ?? []
    const isMedia = type === 'VIDEO' || type === 'PRESENTATION'
    const missingContent = (type === 'THEORY' && !statement.trim())
        || (type === 'CODING_TASK' && (!statement.trim() || ((!editing || !!availableLanguages?.length) && !selectedLanguages.length)))
        || (isMedia && !editing && !media && !(type === 'VIDEO' && statement.trim()))

    function openEditor(next: LessonTask | 'create') {
        const task = next === 'create' ? null : next
        setEditor(next)
        setSaveError('')
        setTitle(task?.title ?? '')
        setType(task?.type ?? 'THEORY')
        setStatement(task?.type === 'VIDEO' && !task.statement?.startsWith('https://')
            ? '' : task?.statement ?? '')
        setNewLanguageIds(task?.languages.map(language => language.id) ?? null)
        setMedia(null)
        setUploadedFileId(null)
        if (mediaInput.current) mediaInput.current.value = ''
    }

    async function moveTask(index: number, direction: -1 | 1) {
        const target = index + direction
        if (moving || saving || target < 0 || target >= tasks.length) return

        const ids = tasks.map(task => task.id)
        ids.splice(target, 0, ids.splice(index, 1)[0])
        setMoving(true)
        setError('')
        try {
            const response = await fetch(`${tasksUrl}/order`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ taskIds: ids }),
            })
            if (!response.ok) throw new Error('Не удалось сохранить порядок заданий.')
            setTasks(await response.json())
        } catch {
            setError('Не удалось сохранить порядок заданий. Обновите страницу и попробуйте ещё раз.')
        } finally {
            setMoving(false)
        }
    }

    async function saveTask(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (saving || moving || missingContent) return

        setSaving(true)
        setSaveError('')
        try {
            const authorization = `Bearer ${localStorage.getItem('token')}`
            let fileId = uploadedFileId
            if (isMedia && media && !fileId) {
                const formData = new FormData()
                formData.append('file', media)
                const upload = await fetch(`${lessonUrl}/files`, {
                    method: 'POST',
                    headers: { Authorization: authorization },
                    body: formData,
                })
                if (!upload.ok) throw new Error('Не удалось загрузить файл.')
                const file: { id: string } = await upload.json()
                fileId = file.id
                setUploadedFileId(file.id)
            }

            const response = await fetch(editing ? `${tasksUrl}/${editing.id}` : tasksUrl, {
                method: editing ? 'PUT' : 'POST',
                headers: {
                    Authorization: authorization,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    title, type, fileId,
                    statement: type === 'PRESENTATION' || media ? null : statement,
                    languageIds: type === 'CODING_TASK' && availableLanguages?.length ? selectedLanguages : null,
                }),
            })
            if (!response.ok) throw new Error('Не удалось сохранить задание. Проверьте поля и попробуйте ещё раз.')

            const task: LessonTask = await response.json()
            setTasks(previous => editing
                ? previous.map(item => item.id === task.id ? task : item)
                : [...previous, task])
            if (task.type === 'TEST') openEditor(task)
            else setEditor(null)
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : 'Не удалось сохранить задание.')
        } finally {
            setSaving(false)
        }
    }

    const fieldClass = 'mt-1 w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-2'

    const form = (
        <form onSubmit={saveTask} className="mt-3 space-y-4 rounded-xl border border-white/10 p-4">
            <h3 className="font-semibold">{editing ? lessonTaskLabels[type] : 'Новое задание'}</h3>
            <label className="block text-sm">
                Название задания (необязательно)
                <input
                    className={fieldClass}
                    value={title}
                    onChange={event => setTitle(event.target.value)}
                    maxLength={150}
                />
            </label>
            {!editing && (
                <label className="block text-sm">
                    Тип задания
                    <select
                        className={fieldClass}
                        value={type}
                        disabled={saving}
                        onChange={event => {
                            setType(event.target.value as LessonTask['type'])
                            setStatement('')
                            setMedia(null)
                            setUploadedFileId(null)
                        }}
                    >
                        {Object.entries(lessonTaskLabels).map(([id, label]) => (
                            <option key={id} value={id}>{label}</option>
                        ))}
                    </select>
                </label>
            )}
            {isMedia && (
                <fieldset className="space-y-2">
                    <legend className="text-sm">{type === 'VIDEO' ? 'Видеофайл' : 'Презентация'}</legend>
                    <input
                        ref={mediaInput}
                        type="file"
                        accept={type === 'VIDEO' ? 'video/mp4,video/webm' : '.pdf,.pptx'}
                        onChange={event => {
                            setMedia(event.target.files?.[0] ?? null)
                            setUploadedFileId(null)
                        }}
                        hidden
                    />
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" disabled={saving}
                            onClick={() => mediaInput.current?.click()}>
                            <Upload aria-hidden="true" size={16} />
                            {media || editing?.mediaUrl ? 'Заменить файл' : 'Выбрать файл'}
                        </Button>
                        <span className="min-w-0 wrap-anywhere text-sm text-gray-400">
                            {media?.name ?? (editing?.mediaUrl
                                ? 'Файл прикреплён'
                                : type === 'VIDEO' ? 'MP4 или WebM' : 'PDF или PPTX')}
                        </span>
                        {media && (
                            <Button variant="ghost" size="sm" disabled={saving} onClick={() => {
                                setMedia(null)
                                setUploadedFileId(null)
                                if (mediaInput.current) mediaInput.current.value = ''
                            }}>Убрать файл</Button>
                        )}
                    </div>
                </fieldset>
            )}
            {type === 'VIDEO' && !media && (
                <label className="block text-sm">
                    Или ссылка на YouTube
                    <input type="url" className={fieldClass} value={statement}
                        onChange={event => setStatement(event.target.value)} />
                </label>
            )}
            {(type === 'THEORY' || type === 'CODING_TASK') && (
                <>
                    {type === 'CODING_TASK' && !!availableLanguages?.length && (
                        <ProgrammingLanguagePicker
                            languages={availableLanguages}
                            selected={selectedLanguages}
                            disabled={saving}
                            onChange={setNewLanguageIds}
                        />
                    )}
                    {type === 'CODING_TASK' && availableLanguages?.length === 0 && (
                        <p role="status" className="text-sm text-gray-400">
                            В системе пока нет доступных языков.
                        </p>
                    )}
                    <MarkdownEditor
                        title={type === 'THEORY' ? lessonTaskLabels.THEORY : 'Условие задачи'}
                        value={statement}
                        onChange={setStatement}
                        placeholder={type === 'THEORY' ? 'Введите текст' : 'Опишите задачу, формат ввода и вывода'}
                    />
                </>
            )}
            {type === 'CODING_TASK' && languageError && (
                <p role="status" className="text-sm text-red-400">{languageError}</p>
            )}
            {saveError && <p role="alert" className="text-sm text-red-400">{saveError}</p>}
            <div className="flex flex-wrap gap-2">
                <Button
                    type="submit"
                    disabled={loading || saving || moving || missingContent}
                >
                    {saving ? 'Сохраняем…' : editing ? 'Сохранить задание' : 'Добавить задание'}
                </Button>
                <Button variant="ghost" disabled={saving} onClick={() => setEditor(null)}>Отмена</Button>
            </div>
        </form>
    )

    return (
        <section className="mt-8 border-t border-white/10 pt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">Задания урока</h2>
                <Button size="sm" disabled={loading || saving} aria-expanded={editor === 'create'}
                    onClick={() => editor === 'create' ? setEditor(null) : openEditor('create')}>
                    <Plus aria-hidden="true" size={16} />
                    Добавить задание
                </Button>
            </div>

            {loading && <p role="status" className="text-gray-400">Загружаем задания…</p>}
            {error && <p role="alert" className="mb-4 text-red-400">{error}</p>}
            {editor === 'create' && form}
            {!loading && !error && !tasks.length && editor !== 'create' && (
                <p className="text-sm text-gray-400">В уроке пока нет заданий.</p>
            )}
            <ol className="divide-y divide-white/10">
                {tasks.map((task, index) => {
                    const Icon = lessonTaskIcons[task.type]
                    const label = lessonTaskLabels[task.type]
                    const expanded = editing?.id === task.id
                    return (
                        <li key={task.id} className="py-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <span className="w-6 shrink-0 text-sm tabular-nums text-gray-400">{index + 1}.</span>
                                    <span title={label} role="img" aria-label={label}
                                        className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 text-violet-300">
                                        <Icon aria-hidden="true" size={18} />
                                    </span>
                                    <span className="min-w-0 wrap-anywhere font-medium">{task.title ?? label}</span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    <Button size="sm" variant="ghost" title="Переместить вверх"
                                        aria-label={`Переместить задание ${index + 1} вверх`}
                                        disabled={index === 0 || moving || saving}
                                        onClick={() => moveTask(index, -1)}>
                                        <ArrowUp aria-hidden="true" size={16} />
                                    </Button>
                                    <Button size="sm" variant="ghost" title="Переместить вниз"
                                        aria-label={`Переместить задание ${index + 1} вниз`}
                                        disabled={index === tasks.length - 1 || moving || saving}
                                        onClick={() => moveTask(index, 1)}>
                                        <ArrowDown aria-hidden="true" size={16} />
                                    </Button>
                                    <Button size="sm" variant="ghost" className="w-28" disabled={saving}
                                        aria-expanded={expanded}
                                        aria-label={`${expanded ? 'Свернуть' : 'Редактировать'} задание ${index + 1}`}
                                        onClick={() => expanded ? setEditor(null) : openEditor(task)}>
                                        {expanded ? 'Свернуть' : 'Редактировать'}
                                    </Button>
                                </div>
                            </div>
                            {expanded && (
                                <>
                                    {form}
                                    {task.type === 'TEST' && (
                                        <div className="mt-4">
                                            <TestQuestionEditor taskUrl={`${tasksUrl}/${task.id}`} />
                                        </div>
                                    )}
                                </>
                            )}
                        </li>
                    )
                })}
            </ol>
        </section>
    )
}

export default LessonTaskEditor
