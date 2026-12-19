import { useCallback, useEffect, useState } from 'react'
import MarkdownPreview from '../editor/MarkdownPreview'
import Button from '../ui/Button'
import SolutionEditor from './SolutionEditor'
import type { ProgrammingLanguage, TaskOutcome } from './lessonTasks'

interface Submission {
    id: string; runId: number; languageId: string; status: string; details: string | null
    sourceCode: string; submittedAt: string
}
interface PreviewResult { submitId: number; status: string; output: string; error: string; details: string; completed: boolean }
interface SampleTest { input: string; output: string }
interface SampleResult { state: 'WAITING' | 'RUNNING' | 'DONE' | 'ERROR'; status?: string; passed?: boolean; actual?: string; details?: string }
interface Props {
    courseId: string; moduleId: string; lessonId: string; taskId: string
    statement: string | null; languages: ProgrammingLanguage[]; preview: boolean
    timeLimitMs?: number; memoryLimitMb?: number; maxAttempts?: number
    sampleTests?: SampleTest[]
    onOutcomeChange?: (taskId: string, outcome: TaskOutcome) => void
}

const api = 'http://localhost:8080'
const pendingStates = new Set(['PENDING', 'COMPILING', 'RUNNING', 'PD', 'CG', 'CD', 'RU', 'AV', 'QUEUED'])
const failedVerdicts = new Set(['WA', 'PE', 'CE', 'RT', 'TL', 'WT', 'ML', 'SE', 'RE', 'TLE', 'MLE'])

function bestSubmissionOutcome(submissions: Submission[]): TaskOutcome | null {
    const statuses = new Set(submissions.map(item => item.status.toUpperCase()))
    if (statuses.has('OK') || statuses.has('AC')) return 'PASSED'
    if (statuses.has('PT')) return 'PARTIAL'
    if ([...statuses].some(status => failedVerdicts.has(status))) return 'INCORRECT'
    return null
}
const statusNames: Record<string, string> = {
    PENDING: 'В очереди', COMPILING: 'Компиляция', RUNNING: 'Проверка', PR: 'На рассмотрении', CG: 'Компиляция',
    PD: 'В очереди', RU: 'Выполняется', CD: 'Скомпилировано', AV: 'Готово к запуску',
    RT: 'Ошибка выполнения', TL: 'Превышено время', WT: 'Превышено время', ML: 'Превышена память', CF: 'Ошибка проверки',
    OK: 'Принято', AC: 'Принято', PT: 'Набраны не все баллы', WA: 'Неверный ответ', PE: 'Ошибка формата', CE: 'Ошибка компиляции',
    RE: 'Ошибка выполнения', TLE: 'Превышено время', MLE: 'Превышена память', IE: 'Ошибка проверяющей системы',
}

function outcomeColor(status: string) {
    if (pendingStates.has(status)) return 'bg-amber-500/10 text-amber-200 ring-1 ring-amber-400/20'
    if (status === 'PT') return 'bg-amber-500/10 text-amber-200 ring-1 ring-amber-400/20'
    if (status === 'OK' || status === 'AC') return 'bg-emerald-500/10 text-emerald-200 ring-1 ring-emerald-400/20'
    return 'bg-rose-500/10 text-rose-200 ring-1 ring-rose-400/20'
}

async function readResponse<T>(response: Response): Promise<T> {
    const body = await response.text()
    if (!body) throw new Error(`Сервер вернул пустой ответ (${response.status}). Проверьте соединение с Ejudge.`)
    try { return JSON.parse(body) as T }
    catch { throw new Error(body.slice(0, 500) || `Сервер вернул некорректный ответ (${response.status}).`) }
}

function StudentCodingTask({ courseId, moduleId, lessonId, taskId, statement, languages, preview, timeLimitMs, memoryLimitMb, maxAttempts = 0, sampleTests = [], onOutcomeChange }: Props) {
    const [code, setCode] = useState('')
    const [languageId, setLanguageId] = useState(languages[0]?.id ?? '')
    const [input, setInput] = useState('')
    const [checking, setChecking] = useState(false)
    const [sending, setSending] = useState(false)
    const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)
    const [message, setMessage] = useState('')
    const [submissions, setSubmissions] = useState<Submission[]>([])
    const [expandedSubmission, setExpandedSubmission] = useState<string | null>(null)
    const [suiteResults, setSuiteResults] = useState<SampleResult[]>([])
    const [runningSuite, setRunningSuite] = useState(false)
    const taskUrl = `${api}/api/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/tasks/${taskId}`
    const authorization = `Bearer ${localStorage.getItem('token')}`

    const loadSubmissions = useCallback(async () => {
        if (preview) return
        try {
            const response = await fetch(`${taskUrl}/submissions`, { headers: { Authorization: authorization } })
            if (response.ok) setSubmissions(await response.json())
            else if (response.status === 403) {
                const body = await response.text().then(text => {
                    try { return JSON.parse(text) as { detail?: string; message?: string } }
                    catch { return {} }
                })
                setMessage(body.detail || body.message || 'Нет доступа: войдите под аккаунтом студента и проверьте запись на курс.')
            }
        } catch { /* keep the last loaded history visible while offline */ }
    }, [preview, taskUrl, authorization])

    useEffect(() => { void loadSubmissions() }, [loadSubmissions])
    const outcome = bestSubmissionOutcome(submissions)
    useEffect(() => {
        if (!preview && outcome) onOutcomeChange?.(taskId, outcome)
    }, [preview, outcome, onOutcomeChange, taskId])

    useEffect(() => {
        if (preview || !submissions.some(item => pendingStates.has(item.status.toUpperCase()))) return
        const timer = window.setInterval(() => void loadSubmissions(), 3000)
        return () => window.clearInterval(timer)
    }, [preview, submissions, loadSubmissions])

    async function checkCode() {
        if (!code.trim() || !languageId) return
        setChecking(true); setMessage(''); setPreviewResult(null)
        try {
            const response = await fetch(`${taskUrl}/submissions/preview`, {
                method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' },
                body: JSON.stringify({ sourceCode: code, languageId, input }),
            })
            const accepted = await readResponse<PreviewResult & { detail?: string }>(response)
            if (!response.ok) throw new Error(accepted.detail || (response.status === 403
                ? 'Нет доступа: проверьте роль аккаунта и запись на курс.' : 'Не удалось запустить проверку'))
            let result = accepted
            for (let attempt = 0; attempt < 12 && !result.completed; attempt++) {
                await new Promise(resolve => window.setTimeout(resolve, 1000))
                const statusResponse = await fetch(`${taskUrl}/submissions/preview-status/${accepted.submitId}`, {
                    headers: { Authorization: authorization },
                })
                const update = await readResponse<PreviewResult & { detail?: string }>(statusResponse)
                if (!statusResponse.ok) throw new Error(update.detail || 'Не удалось получить результат запуска')
                result = update
                setPreviewResult(result)
            }
            setPreviewResult(result)
            if (!result.completed) setMessage('Запуск ещё выполняется. Обновите страницу проверки чуть позже.')
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Не удалось проверить код')
        } finally { setChecking(false) }
    }

    async function checkAllSamples() {
        if (runningSuite || !code.trim() || !languageId || !sampleTests.length) return
        setRunningSuite(true)
        setMessage('')
        setSuiteResults(sampleTests.map(() => ({ state: 'WAITING' })))
        try {
            for (let index = 0; index < sampleTests.length; index++) {
                setSuiteResults(current => current.map((item, i) => i === index ? { state: 'RUNNING' } : item))
                try {
                    const test = sampleTests[index]
                    const response = await fetch(`${taskUrl}/submissions/preview`, {
                        method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ sourceCode: code, languageId, input: test.input }),
                    })
                    const accepted = await readResponse<PreviewResult & { detail?: string }>(response)
                    if (!response.ok) throw new Error(accepted.detail || 'Не удалось запустить пример')
                    let result = accepted
                    for (let attempt = 0; attempt < 20 && !result.completed; attempt++) {
                        await new Promise(resolve => window.setTimeout(resolve, 1000))
                        const statusResponse = await fetch(`${taskUrl}/submissions/preview-status/${accepted.submitId}`, {
                            headers: { Authorization: authorization },
                        })
                        if (!statusResponse.ok) throw new Error('Не удалось получить результат запуска')
                        result = await readResponse<PreviewResult>(statusResponse)
                    }
                    const normalized = (value: string) => value.replace(/\r\n/g, '\n').trimEnd()
                    const passed = result.completed && ['OK', 'AC'].includes(result.status.toUpperCase())
                        && normalized(result.output) === normalized(test.output)
                    setSuiteResults(current => current.map((item, i) => i === index ? {
                        state: result.completed ? 'DONE' : 'ERROR', status: result.status,
                        passed, actual: result.output,
                        details: result.completed ? result.error || result.details : 'Проверка не завершилась за 20 секунд. Запустите этот тест повторно.',
                    } : item))
                } catch (error) {
                    setSuiteResults(current => current.map((item, i) => i === index ? {
                        state: 'ERROR', details: error instanceof Error ? error.message : 'Ошибка запуска',
                    } : item))
                }
            }
        } finally { setRunningSuite(false) }
    }

    async function submitCode() {
        if (!code.trim() || !languageId) return
        setSending(true); setMessage('')
        try {
            const response = await fetch(`${taskUrl}/submissions`, {
                method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' },
                body: JSON.stringify({ sourceCode: code, languageId }),
            })
            if (!response.ok) {
                const body = await response.text().then(text => {
                    try { return JSON.parse(text) as { detail?: string; message?: string } }
                    catch { return { detail: text } }
                })
                throw new Error(body.detail || body.message || (response.status === 403
                    ? 'Нет доступа: войдите под аккаунтом студента и проверьте запись на курс.'
                    : response.status === 429 ? 'Попытки закончились' : 'Не удалось отправить решение'))
            }
            const saved = await readResponse<Submission>(response)
            setSubmissions(previous => [saved, ...previous])
            setMessage(`Решение отправлено. Посылка №${saved.runId}.`)
        } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось отправить решение') }
        finally { setSending(false) }
    }

    const attemptsLeft = maxAttempts > 0 ? Math.max(0, maxAttempts - submissions.length) : null
    async function loadSourceFile(file: File) {
        try {
            if (!file.size || file.size > 256 * 1024) throw new Error('Выберите текстовый файл размером до 256 КБ')
            const source = await file.text()
            if (!source.trim() || source.length > 65_536 || source.includes('\0') || source.includes('\uFFFD')) {
                throw new Error('Исходный код должен быть в UTF-8 и содержать до 65 536 символов')
            }
            setCode(source)
            setMessage(`Загружен исходный код из файла ${file.name}.`)
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Не удалось прочитать исходный файл')
        }
    }
    const actualOutput = previewResult?.output ?? ''
    return <div className="space-y-5">
        {statement && <MarkdownPreview content={statement} />}
        {(timeLimitMs || memoryLimitMb) && <div className="flex flex-wrap gap-2 text-xs text-gray-400">
            {timeLimitMs && <span className="rounded-lg bg-white/5 px-3 py-1.5">Время: {timeLimitMs} мс</span>}
            {memoryLimitMb && <span className="rounded-lg bg-white/5 px-3 py-1.5">Память: {memoryLimitMb} МБ</span>}
        </div>}
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0b12] focus-within:border-violet-500/60">
            <SolutionEditor languages={languages} code={code} languageId={languageId} onCodeChange={setCode}
                onLanguageChange={setLanguageId} onRun={checkCode} running={checking} disabled={!languages.length} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-3 py-3">
                <label className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-xs text-violet-200 focus-within:ring-2 focus-within:ring-violet-400">
                    Загрузить файл с кодом
                    <input type="file" className="sr-only" disabled={!languages.length || sending}
                        onChange={event => {
                            const file = event.currentTarget.files?.[0]
                            event.currentTarget.value = ''
                            if (file) void loadSourceFile(file)
                        }} />
                </label>
                {attemptsLeft !== null && <span className="text-xs text-gray-400">Осталось попыток: {attemptsLeft}</span>}
                {!preview && <Button onClick={submitCode} disabled={sending || !code.trim() || !languages.length || attemptsLeft === 0}>
                    {sending ? 'Отправляем…' : 'Отправить на проверку'}
                </Button>}
            </div>
        </div>

        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0b12]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <h4 className="text-sm font-medium">Проверка на своих данных</h4>
                {preview && sampleTests.length > 0 && <Button size="sm" variant="secondary" onClick={() => void checkAllSamples()}
                    disabled={runningSuite || !code.trim() || !languageId}>
                    {runningSuite ? 'Проверяем тесты…' : `Проверить все тесты (${sampleTests.length})`}
                </Button>}
            </div>
            <div className="grid gap-3 p-4 md:grid-cols-2">
                <label className="text-xs text-gray-400 md:col-span-2">Входные данные
                    <textarea value={input} onChange={event => setInput(event.target.value)} rows={5}
                        className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-[#11111a] p-3 font-mono text-sm text-gray-100 outline-none focus:border-violet-500" />
                </label>
            </div>
            {previewResult && <div className="border-t border-white/10 p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                    <span className={`rounded-full px-2.5 py-1 font-medium ${outcomeColor(previewResult.status.toUpperCase())}`}>{statusNames[previewResult.status.toUpperCase()] ?? previewResult.status}</span>
                </div>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 font-mono text-xs text-gray-300">{actualOutput || 'Программа пока не вывела данные'}</pre>
                {(previewResult.error || previewResult.details) && <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-rose-950/30 p-3 font-mono text-xs text-rose-200">{previewResult.error || previewResult.details}</pre>}
            </div>}
            {preview && suiteResults.length > 0 && <ol className="divide-y divide-white/5 border-t border-white/10">
                {suiteResults.map((result, index) => <li key={index} className="space-y-2 px-4 py-3 text-xs">
                    <div className="flex items-center gap-2"><span className="text-gray-500">Тест {index + 1}</span>
                        <span className={`rounded-full px-2.5 py-1 ${result.state === 'ERROR' || (result.state === 'DONE' && !result.passed) ? outcomeColor('WA') : result.passed ? outcomeColor('AC') : outcomeColor('PENDING')}`}>
                            {result.state === 'WAITING' ? 'Ожидает' : result.state === 'RUNNING' ? 'Выполняется' : result.state === 'ERROR' ? 'Ошибка' : result.passed ? 'Пройден' : `Не пройден · ${statusNames[result.status?.toUpperCase() ?? ''] ?? result.status ?? 'ответ отличается'}`}
                        </span>
                    </div>
                    {result.state !== 'WAITING' && <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded bg-black/30 p-2 font-mono text-gray-300">{result.actual || result.details || 'Вывод пуст'}</pre>}
                </li>)}
            </ol>}
        </section>
        {message && <p role="status" className="text-sm text-violet-200">{message}</p>}

        {!preview && <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0b12]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <h4 className="text-sm font-medium">Мои посылки</h4><span className="text-xs text-gray-500">{submissions.length}</span>
            </div>
            {submissions.length === 0 ? <p className="px-4 py-6 text-sm text-gray-500">Пока нет отправленных решений.</p> :
                <ol className="divide-y divide-white/5">{submissions.map((submission, index) => {
                    const expanded = expandedSubmission === submission.id
                    const status = submission.status.toUpperCase()
                    return <li key={submission.id}>
                        <button type="button" onClick={() => setExpandedSubmission(expanded ? null : submission.id)}
                            className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-white/[0.03]">
                            <span className="w-8 text-xs tabular-nums text-gray-500">#{submissions.length - index}</span>
                            <span className={`rounded-full px-2.5 py-1 text-xs ${outcomeColor(status)}`}>
                                {statusNames[status] ?? status}
                            </span>
                            <span className="text-xs text-gray-400">{languages.find(language => language.id === submission.languageId)?.label ?? submission.languageId}</span>
                            <time className="ml-auto text-xs text-gray-500">{new Date(submission.submittedAt).toLocaleString()}</time>
                            <span aria-hidden="true" className="text-gray-500">{expanded ? '⌃' : '⌄'}</span>
                        </button>
                        {expanded && <div className="space-y-3 bg-white/[0.02] px-4 py-4">
                            {submission.details && <pre className="whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-xs text-gray-300">{submission.details}</pre>}
                            <details><summary className="cursor-pointer text-xs text-violet-300">Показать исходный код</summary>
                                <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 font-mono text-xs text-gray-300">{submission.sourceCode}</pre>
                            </details>
                        </div>}
                    </li>
                })}</ol>}
        </section>}
    </div>
}

export default StudentCodingTask
