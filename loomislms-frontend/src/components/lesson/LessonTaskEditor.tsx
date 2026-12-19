import { ArrowDown, ArrowUp, Plus, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import MarkdownEditor from '../editor/MarkdownEditor'
import Button from '../ui/Button'
import ProgrammingLanguagePicker from './ProgrammingLanguagePicker'
import TestQuestionEditor from './TestQuestionEditor'
import StudentCodingTask from './StudentCodingTask'
import TaskDiscussion from './TaskDiscussion'
import WrittenTask from './WrittenTask'
import { lessonTaskIcons, lessonTaskLabels, type LessonTask, type ProgrammingLanguage } from './lessonTasks'

interface Props {
    lessonUrl: string
    courseId?: string
    moduleId?: string
    lessonId?: string
}

function LessonTaskEditor({ lessonUrl, courseId, moduleId, lessonId }: Props) {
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
    const testsFileInput = useRef<HTMLInputElement>(null)
    const testPairsInput = useRef<HTMLInputElement>(null)
    const checkerFileInput = useRef<HTMLInputElement>(null)
    const validatorFileInput = useRef<HTMLInputElement>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [settingsLoading, setSettingsLoading] = useState(false)
    const [error, setError] = useState('')
    const [availableLanguages, setAvailableLanguages] = useState<ProgrammingLanguage[] | null>(null)
    const [languageError, setLanguageError] = useState('')
    const [newLanguageIds, setNewLanguageIds] = useState<string[] | null>(null)
    const [saveError, setSaveError] = useState('')
    const [points, setPoints] = useState(100)
    const [timeLimitMs, setTimeLimitMs] = useState(2000)
    const [memoryLimitMb, setMemoryLimitMb] = useState(256)
    const [maxAttempts, setMaxAttempts] = useState(0)
    const [tests, setTests] = useState([{ input: '', output: '' }])
    const [checkerMode, setCheckerMode] = useState('EXACT')
    const [customCheckerSource, setCustomCheckerSource] = useState('')
    const [customValidatorSource, setCustomValidatorSource] = useState('')
    const [previewTask, setPreviewTask] = useState<LessonTask | null>(null)
    const [discussionTaskId, setDiscussionTaskId] = useState<string | null>(null)
    const [writtenTaskId, setWrittenTaskId] = useState<string | null>(null)
    const [previewTests, setPreviewTests] = useState<{ input: string; output: string }[]>([])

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
    const missingContent = ((type === 'THEORY' || type === 'WRITTEN') && !statement.trim())
        || (type === 'CODING_TASK' && (!title.trim() || !statement.trim() || ((!editing || !!availableLanguages?.length) && !selectedLanguages.length)))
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
        setPoints(task?.points ?? 100)
        setTimeLimitMs(task?.timeLimitMs ?? 2000)
        setMemoryLimitMb(task?.memoryLimitMb ?? 256)
        setMaxAttempts(task?.maxAttempts ?? 0)
        setTests([{ input: '', output: '' }])
        setCheckerMode('EXACT')
        setCustomCheckerSource('')
        setCustomValidatorSource('')
        setMedia(null)
        setUploadedFileId(null)
        if (mediaInput.current) mediaInput.current.value = ''
        if (task?.type === 'CODING_TASK') {
            setSettingsLoading(true)
            void fetch(`${tasksUrl}/${task.id}/coding-settings`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            }).then(async response => {
                if (!response.ok) return
                const settings = await response.json()
                setTests(settings.tests?.length ? settings.tests : [{ input: '', output: '' }])
                setCheckerMode(settings.checkerMode ?? 'EXACT')
                setCustomCheckerSource(settings.customCheckerSource ?? '')
                setCustomValidatorSource(settings.customValidatorSource ?? '')
                setPoints(settings.points ?? 100)
                setTimeLimitMs(settings.timeLimitMs ?? 2000)
                setMemoryLimitMb(settings.memoryLimitMb ?? 256)
                setMaxAttempts(settings.maxAttempts ?? 0)
            }).catch(() => setSaveError('Не удалось загрузить настройки тестов.'))
                .finally(() => setSettingsLoading(false))
        }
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

    async function importTests(file?: File) {
        if (!file) return
        setSaveError('')
        try {
            if (file.size > 2_000_000) throw new Error('Файл тестов должен быть меньше 2 МБ.')
            const parsed: unknown = JSON.parse(await file.text())
            const values = Array.isArray(parsed) ? parsed : (parsed as { tests?: unknown })?.tests
            if (!Array.isArray(values) || values.length < 1 || values.length > 200
                || values.some(item => !item || typeof item.input !== 'string' || typeof item.output !== 'string')) {
                throw new Error('Ожидается JSON-массив тестов вида [{"input":"...","output":"..."}] (от 1 до 200).')
            }
            setTests(values as { input: string; output: string }[])
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : 'Не удалось прочитать файл тестов.')
        } finally {
            if (testsFileInput.current) testsFileInput.current.value = ''
        }
    }

    async function importTestPairs(files?: FileList | null) {
        if (!files?.length) return
        setSaveError('')
        try {
            const selected = Array.from(files)
            const totalSize = selected.reduce((sum, file) => sum + file.size, 0)
            if (totalSize > 2_000_000) throw new Error('Общий размер файлов тестов должен быть меньше 2 МБ.')
            const byName = new Map(selected.map(file => [file.name, file]))
            const answers = selected.filter(file => file.name.toLowerCase().endsWith('.ans'))
            if (!answers.length) throw new Error('Выберите входной файл и файл ответа с расширением .ans, например test и test.ans.')
            const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
            answers.sort((a, b) => collator.compare(a.name, b.name))
            if (answers.length > 200) throw new Error('Можно загрузить не более 200 пар тестов.')
            const pairs = await Promise.all(answers.map(async answerFile => {
                const inputName = answerFile.name.slice(0, -4)
                const inputFile = byName.get(inputName)
                if (!inputFile || inputFile === answerFile) {
                    throw new Error(`Для файла ${answerFile.name} не найден входной файл ${inputName}.`)
                }
                return { input: await inputFile.text(), output: await answerFile.text() }
            }))
            setTests(pairs)
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : 'Не удалось прочитать пары файлов тестов.')
        } finally {
            if (testPairsInput.current) testPairsInput.current.value = ''
        }
    }

    async function loadSourceFile(file: File | undefined, target: 'checker' | 'validator') {
        if (!file) return
        if (file.size > 100_000) {
            setSaveError('Исходный код должен быть меньше 100 КБ.')
            return
        }
        const source = await file.text()
        if (target === 'checker') {
            setCheckerMode('CUSTOM')
            setCustomCheckerSource(source)
        } else setCustomValidatorSource(source)
        if (checkerFileInput.current) checkerFileInput.current.value = ''
        if (validatorFileInput.current) validatorFileInput.current.value = ''
    }

    async function showStudentPreview(task: LessonTask) {
        setPreviewTask(task)
        setEditor(null)
        setSaveError('')
        try {
            const response = await fetch(`${tasksUrl}/${task.id}/coding-settings`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            })
            if (!response.ok) throw new Error('Не удалось загрузить тесты для предпросмотра.')
            const settings = await response.json()
            setPreviewTests(settings.tests ?? [])
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : 'Не удалось открыть предпросмотр.')
        }
    }

    async function saveTask(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (saving || moving || settingsLoading || missingContent) return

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
            if (task.type === 'CODING_TASK') {
                const configResponse = await fetch(`${tasksUrl}/${task.id}/coding-settings`, {
                    method: 'PUT',
                    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        points, timeLimitMs, memoryLimitMb, maxAttempts,
                        tests, checkerMode, customCheckerSource: checkerMode === 'CUSTOM' ? customCheckerSource : null,
                        customValidatorSource: customValidatorSource || null,
                    }),
                })
                if (!configResponse.ok) throw new Error('Задание сохранено, но настройки проверки не сохранились. Откройте его и сохраните ещё раз.')
                Object.assign(task, await configResponse.json())
            }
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
                {type === 'CODING_TASK' ? 'Название задачи' : 'Название задания (необязательно)'}
                <input
                    className={fieldClass}
                    value={title}
                    onChange={event => setTitle(event.target.value)}
                    maxLength={150}
                    required={type === 'CODING_TASK'}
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
            {(type === 'THEORY' || type === 'CODING_TASK' || type === 'WRITTEN') && (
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
            {type === 'CODING_TASK' && (
                <fieldset className="space-y-3 rounded-xl border border-white/10 p-4">
                    <legend className="px-1 text-sm font-medium">Оценивание и ограничения</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-sm">Баллы
                            <input type="number" min={0} max={10000} value={points} onChange={event => setPoints(Number(event.target.value))} className={fieldClass} />
                        </label>
                        <label className="text-sm">Время, мс
                            <input type="number" min={100} max={60000} step={100} value={timeLimitMs} onChange={event => setTimeLimitMs(Number(event.target.value))} className={fieldClass} />
                        </label>
                        <label className="text-sm">Память, МБ
                            <input type="number" min={16} max={4096} step={16} value={memoryLimitMb} onChange={event => setMemoryLimitMb(Number(event.target.value))} className={fieldClass} />
                        </label>
                        <label className="text-sm">Максимум посылок (0 — без лимита)
                            <input type="number" min={0} max={1000} value={maxAttempts} onChange={event => setMaxAttempts(Number(event.target.value))} className={fieldClass} />
                        </label>
                    </div>
                    <div className="border-t border-white/10 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-medium">Тесты и ответы</p>
                            <div className="flex gap-2">
                                <input ref={testsFileInput} type="file" accept=".json,application/json" hidden
                                    onChange={event => void importTests(event.target.files?.[0])} />
                                <input ref={testPairsInput} type="file" multiple accept=".ans,*/*" hidden
                                    onChange={event => void importTestPairs(event.target.files)} />
                                <Button type="button" size="sm" variant="secondary" onClick={() => testsFileInput.current?.click()}>Загрузить JSON</Button>
                                <Button type="button" size="sm" variant="secondary" onClick={() => testPairsInput.current?.click()}>Загрузить test + .ans</Button>
                                <Button type="button" size="sm" variant="ghost" onClick={() => setTests(value => [...value, { input: '', output: '' }])}>Добавить тест</Button>
                            </div>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">Можно загрузить JSON или пары файлов: входной файл и одноимённый файл ответа с расширением .ans (например, test и test.ans). Несколько пар выберите одновременно.</p>
                        {tests.map((test, index) => <div key={index} className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label className="text-sm">Входные данные #{index + 1}<textarea className={fieldClass} rows={3} value={test.input} onChange={event => setTests(value => value.map((item, i) => i === index ? { ...item, input: event.target.value } : item))} /></label>
                            <label className="text-sm">Ожидаемый ответ<textarea className={fieldClass} rows={3} value={test.output} onChange={event => setTests(value => value.map((item, i) => i === index ? { ...item, output: event.target.value } : item))} /></label>
                            {tests.length > 1 && <button type="button" className="text-left text-xs text-red-300 sm:col-span-2" onClick={() => setTests(value => value.filter((_, i) => i !== index))}>Удалить тест</button>}
                        </div>)}
                        <label className="mt-4 block text-sm">Чекер
                            <select className={fieldClass} value={checkerMode} onChange={event => setCheckerMode(event.target.value)}>
                                <option value="EXACT">Точное сравнение</option><option value="WHITESPACE">Игнорировать пробелы</option><option value="INTEGER">Сравнение целых чисел</option><option value="CUSTOM">Свой C чекер</option>
                            </select>
                        </label>
                        {checkerMode === 'CUSTOM' && <div className="mt-3 space-y-2">
                            <input ref={checkerFileInput} type="file" accept=".c,text/plain" hidden onChange={event => void loadSourceFile(event.target.files?.[0], 'checker')} />
                            <div className="flex items-center justify-between gap-3 text-sm"><span>Собственный чекер (C)</span>
                                <Button type="button" size="sm" variant="secondary" onClick={() => checkerFileInput.current?.click()}>Загрузить .c</Button></div>
                            <textarea className={`${fieldClass} font-mono`} rows={10} value={customCheckerSource} onChange={event => setCustomCheckerSource(event.target.value)} placeholder={'#include "checker.h"'} />
                        </div>}
                        <fieldset className="mt-4 space-y-2 rounded-lg border border-white/10 p-3">
                            <legend className="px-1 text-sm">Валидатор входных данных</legend>
                            <p className="text-xs text-gray-500">По умолчанию пользовательский ввод принимается без дополнительной проверки.</p>
                            <input ref={validatorFileInput} type="file" accept=".c,text/plain" hidden onChange={event => void loadSourceFile(event.target.files?.[0], 'validator')} />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-gray-400">{customValidatorSource ? 'Собственный валидатор загружен' : 'Валидатор не задан'}</span>
                                <div className="flex gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => validatorFileInput.current?.click()}>Загрузить .c</Button>
                                    {customValidatorSource && <Button type="button" size="sm" variant="ghost" onClick={() => setCustomValidatorSource('')}>Убрать</Button>}</div>
                            </div>
                            {customValidatorSource && <textarea aria-label="Исходный код валидатора" className={`${fieldClass} font-mono`} rows={8} value={customValidatorSource} onChange={event => setCustomValidatorSource(event.target.value)} />}
                        </fieldset>
                        <p className="mt-3 text-xs leading-5 text-gray-500">После сохранения задача, тесты и исходники чекера/валидатора автоматически отправятся в контест Ejudge.</p>
                    </div>
                </fieldset>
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
                                <div className="flex flex-wrap items-center gap-1">
                                    {courseId && moduleId && lessonId && <Button size="sm" variant="ghost"
                                        aria-expanded={discussionTaskId === task.id}
                                        onClick={() => setDiscussionTaskId(discussionTaskId === task.id ? null : task.id)}>
                                        Комментарии
                                    </Button>}
                                    {task.type === 'CODING_TASK' && <Button size="sm" variant="secondary"
                                        disabled={!courseId || !moduleId || !lessonId || saving}
                                        onClick={() => void showStudentPreview(task)}>
                                        Предпросмотр
                                    </Button>}
                                    {task.type === 'WRITTEN' && <Button size="sm" variant="secondary" aria-expanded={writtenTaskId === task.id}
                                        onClick={() => setWrittenTaskId(writtenTaskId === task.id ? null : task.id)}>Ответы</Button>}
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
                            {discussionTaskId === task.id && courseId && moduleId && lessonId && <TaskDiscussion
                                path={`/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/tasks/${task.id}/comments`} />}
                            {writtenTaskId === task.id && <WrittenTask url={`${tasksUrl}/${task.id}/written`} taskId={task.id} teacher />}
                        </li>
                    )
                })}
            </ol>
            {previewTask && courseId && moduleId && lessonId && <section className="mt-5 overflow-hidden rounded-2xl border border-violet-400/30 bg-[#12121d] p-4 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div><p className="text-xs uppercase tracking-wide text-violet-300">Предпросмотр ученика</p>
                        <h3 className="mt-1 text-lg font-semibold">{previewTask.title ?? 'Задача с кодом'}</h3></div>
                    <Button size="sm" variant="ghost" onClick={() => setPreviewTask(null)}>Закрыть предпросмотр</Button>
                </div>
                <StudentCodingTask courseId={courseId} moduleId={moduleId} lessonId={lessonId}
                    taskId={previewTask.id} statement={previewTask.statement} languages={previewTask.languages}
                    preview timeLimitMs={previewTask.timeLimitMs} memoryLimitMb={previewTask.memoryLimitMb}
                    maxAttempts={previewTask.maxAttempts} sampleTests={previewTests} />
            </section>}
        </section>
    )
}

export default LessonTaskEditor
