import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BarChart3 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

type TaskType = 'CODING_TASK' | 'TEST' | 'WRITTEN'
type Course = { id: string; title: string; published: boolean }
type Student = { id: string; name: string; submissions: number; accepted: number; solved: number; completedLessons: number }
type Task = { id: string; title: string; lesson: string; type: TaskType; submissions: number; accepted: number }
type Run = {
    id: string; studentId: string; student: string; taskId: string; task: string; type: TaskType
    status: string; accepted: boolean; details: string | null; language: string | null; submittedAt: string
}
type Analytics = {
    studentCount: number; submissionCount: number; moduleCount: number; lessonCount: number
    students: Student[]; tasks: Task[]; submissions: Run[]
    moduleProgress: { id: string; title: string; lessons: number; completedStudents: number }[]
}
type AttemptDetails = { sourceCode: string | null; questions: { text: string; correct: boolean }[] }
type Load<T> = { data: T } | { error: string }

const api = `http://localhost:8080/api/courses`
const card = 'rounded-2xl border border-white/10 bg-[#12121d] p-5 sm:p-6'
const selectClass = 'w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2.5 text-sm text-gray-100'
const linkClass = 'text-left text-violet-300 hover:text-violet-200 hover:underline'
const taskTypeLabel = { CODING_TASK: 'Код', TEST: 'Тест', WRITTEN: 'Развёрнутый ответ' }
const pending = new Set(['PENDING', 'QUEUED', 'COMPILING', 'RUNNING', 'PD', 'CG', 'CD', 'RU', 'AV', 'PR'])
const statusNames: Record<string, string> = {
    OK: 'Принято', AC: 'Принято', PT: 'Частично', WA: 'Неверный ответ', PE: 'Ошибка формата',
    CE: 'Ошибка компиляции', RT: 'Ошибка выполнения', TL: 'Превышено время', WT: 'Превышено время',
    ML: 'Превышена память', CF: 'Ошибка системы',
}
const resultGroups = [
    { key: 'accepted', label: 'Успешно', color: 'bg-emerald-400', text: 'text-emerald-300' },
    { key: 'partial', label: 'Частично', color: 'bg-amber-400', text: 'text-amber-300' },
    { key: 'pending', label: 'На проверке', color: 'bg-slate-400', text: 'text-slate-300' },
    { key: 'failed', label: 'Ошибки', color: 'bg-rose-400', text: 'text-rose-300' },
] as const
const percent = (count: number, total: number) => total ? Math.round(count / total * 100) : 0

function resultGroup(run: Run) {
    if (run.accepted) return 'accepted'
    if (run.status === 'PT') return 'partial'
    return pending.has(run.status) ? 'pending' : 'failed'
}

function useAnalyticsData<T>(url: string, error: string) {
    const [result, setResult] = useState<Load<T> | null>(null)
    const [retry, setRetry] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            try {
                const response = await fetch(url, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                    signal: controller.signal,
                })
                if (!response.ok) throw new Error(error)
                const data: T = await response.json()
                if (!controller.signal.aborted) setResult({ data })
            } catch {
                if (!controller.signal.aborted) setResult({ error })
            }
        }
        void load()
        return () => controller.abort()
    }, [url, error, retry])
    return { result, reload: () => { setResult(null); setRetry(value => value + 1) } }
}

function LoadError({ error, retry }: { error: string; retry: () => void }) {
    return <p role="alert" className="text-sm text-rose-300">{error}.{' '}
        <button type="button" onClick={retry} className={linkClass}>Повторить</button>
    </p>
}

function Metrics({ items }: { items: { label: string; value: number | string }[] }) {
    return <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map(item => <div key={item.label} className={card}>
            <dt className="text-sm text-gray-400">{item.label}</dt>
            <dd className="mt-2 text-2xl font-semibold tabular-nums text-white">{item.value}</dd>
        </div>)}
    </dl>
}

function ResultCharts({ runs }: { runs: Run[] }) {
    const counts = { accepted: 0, partial: 0, pending: 0, failed: 0 }
    const dates = new Map<string, number>()
    for (const run of runs) {
        counts[resultGroup(run)]++
        const date = new Date(run.submittedAt).toLocaleDateString('ru-RU')
        dates.set(date, (dates.get(date) ?? 0) + 1)
    }
    const days = [...dates.entries()].slice(0, 14).reverse()
    const maxCount = Math.max(1, ...days.map(([, count]) => count))

    return <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
            <h2 className="mb-4 font-semibold">Результаты попыток</h2>
            <div aria-hidden="true" className="mb-4 flex h-3 overflow-hidden rounded-full bg-white/5">
                {resultGroups.map(group => <div key={group.key} className={group.color}
                    style={{ flexGrow: counts[group.key], flexBasis: 0 }} />)}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {resultGroups.map(group => <div key={group.key} className="flex items-center justify-between gap-2">
                    <dt className={group.text}>{group.label}</dt><dd className="tabular-nums">{counts[group.key]}</dd>
                </div>)}
            </dl>
        </section>
        <section className={card}>
            <h2 className="font-semibold">Попытки по дням</h2>
            {days.length > 0 ? <ol className="mt-4 flex items-end gap-1.5 overflow-x-auto pb-1">
                {days.map(([date, count]) => <li key={date} className="min-w-9 flex-1 text-center" title={`${date} · ${count} попыток`}>
                    <div className="flex h-24 flex-col items-center justify-end gap-1">
                        <span className="text-xs tabular-nums text-violet-200">{count}</span>
                        <div aria-hidden="true" className="w-full max-w-8 rounded-t bg-violet-500/80"
                            style={{ height: `${count / maxCount * 70}px` }} />
                    </div>
                    <span className="text-[10px] text-gray-400" aria-label={date}>{date.slice(0, 5)}</span>
                </li>)}
            </ol> : <p className="mt-4 text-sm text-gray-400">Пока нет активности по выбранным фильтрам.</p>}
        </section>
    </div>
}

function AttemptBody({ courseId, run }: { courseId: string; run: Run }) {
    const { result, reload } = useAnalyticsData<AttemptDetails>(
        `${api}/${courseId}/analytics/attempts/${run.type}/${run.id}`, 'Не удалось загрузить детали попытки',
    )
    return <div className="space-y-3">
        {run.details && <p className="whitespace-pre-wrap text-sm text-gray-300">{run.details}</p>}
        {!result && <p role="status" className="text-xs text-gray-400">Загружаем детали…</p>}
        {result && 'error' in result && <LoadError error={result.error} retry={reload} />}
        {result && 'data' in result && (run.type !== 'TEST' ?
            <pre className="max-h-96 overflow-auto rounded-xl bg-[#090910] p-4 text-xs text-gray-200"><code>{result.data.sourceCode}</code></pre> :
            result.data.questions.length > 0 ? <ol className="space-y-2 text-sm">
                {result.data.questions.map((question, index) => <li key={index}>
                    <span className={question.correct ? 'text-emerald-300' : 'text-rose-300'}>
                        {question.correct ? 'Верно' : 'Неверно'}
                    </span>
                    {' · '}{question.text}
                </li>)}
            </ol> : <p className="text-xs text-gray-400">Разбор вопросов отсутствует.</p>)}
    </div>
}

function CourseReport({ courseId }: { courseId: string }) {
    const { result, reload } = useAnalyticsData<Analytics>(`${api}/${courseId}/analytics`, 'Не удалось загрузить аналитику курса')
    const [studentId, setStudentId] = useState('')
    const [taskId, setTaskId] = useState('')
    const [expanded, setExpanded] = useState('')
    const data = result && 'data' in result ? result.data : null
    const filteredRuns = useMemo(() => (data?.submissions ?? []).filter(run =>
        (!studentId || run.studentId === studentId) && (!taskId || run.taskId === taskId)),
    [data, studentId, taskId])

    if (!result) return <p role="status" className="text-gray-400">Загружаем аналитику курса…</p>
    if ('error' in result) return <LoadError error={result.error} retry={reload} />
    if (!data) return null
    const accepted = data.submissions.filter(run => run.accepted).length

    return <div className="space-y-5">
        <Metrics items={[
            { label: 'Студенты', value: data.studentCount },
            { label: 'Уроки и модули', value: `${data.lessonCount} уроков · ${data.moduleCount} мод.` },
            { label: 'Всего попыток', value: data.submissionCount },
            { label: 'Успешные попытки', value: `${accepted} · ${percent(accepted, data.submissionCount)}%` },
        ]} />

        <section className={card}>
            <h2 className="mb-4 font-semibold">Фильтры графиков и журнала</h2>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm text-gray-400"><span>Студент</span>
                    <select className={selectClass} value={studentId} onChange={event => { setStudentId(event.target.value); setExpanded('') }}>
                        <option value="">Все студенты</option>
                        {data.students.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}
                    </select>
                </label>
                <label className="space-y-1.5 text-sm text-gray-400"><span>Задание</span>
                    <select className={selectClass} value={taskId} onChange={event => { setTaskId(event.target.value); setExpanded('') }}>
                        <option value="">Все задания</option>
                        {data.tasks.map(task => <option key={task.id} value={task.id}>{task.lesson} · {task.title}</option>)}
                    </select>
                </label>
            </div>
        </section>
        <ResultCharts runs={filteredRuns} />
        <section className={card}>
            <h2 className="mb-4 font-semibold">Прохождение модулей</h2>
            {data.moduleProgress.length === 0 && <p className="text-sm text-gray-400">У курса пока нет модулей.</p>}
            <ul className="space-y-4">
                {data.moduleProgress.map(module => <li key={module.id} className="space-y-2">
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                        <span>{module.title}</span>
                        <span className="tabular-nums text-gray-300">{module.completedStudents} из {data.studentCount} студентов</span>
                    </div>
                    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-emerald-400"
                            style={{ width: `${percent(module.completedStudents, data.studentCount)}%` }} />
                    </div>
                </li>)}
            </ul>
        </section>

        <div className="grid items-start gap-4 lg:grid-cols-2">
            <section className={card}>
                <h2 className="mb-4 font-semibold">Статистика заданий</h2>
                {data.tasks.length === 0 && <p className="text-sm text-gray-400">В курсе пока нет тестов и задач с кодом.</p>}
                <ul className="space-y-4">
                    {data.tasks.map(task => <li key={task.id}>
                        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                            <button type="button" className={linkClass} aria-pressed={task.id === taskId}
                                onClick={() => { setTaskId(task.id); setExpanded('') }}>{task.title}</button>
                            <span className="tabular-nums text-gray-300">{task.accepted} из {task.submissions} успешно</span>
                        </div>
                        <p className="mb-2 text-xs text-gray-400">{task.lesson} · {taskTypeLabel[task.type]}</p>
                        <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${percent(task.accepted, task.submissions)}%` }} />
                        </div>
                    </li>)}
                </ul>
            </section>
            <section className={`${card} overflow-x-auto`}>
                <h2 className="mb-4 font-semibold">Студенты</h2>
                {data.students.length > 0 ? <table className="w-full min-w-[340px] text-left text-sm">
                    <thead className="text-xs text-gray-400"><tr>
                        <th scope="col" className="pb-3 pr-3">Студент</th>
                        <th scope="col" className="pb-3 pr-3">Попытки</th>
                        <th scope="col" className="pb-3 pr-3">Решено заданий</th>
                        <th scope="col" className="pb-3">Уроки</th>
                    </tr></thead>
                    <tbody>{data.students.map(student => <tr key={student.id} className="border-t border-white/10">
                        <td className="py-3 pr-3"><button type="button" className={linkClass} aria-pressed={studentId === student.id}
                            onClick={() => { setStudentId(student.id); setExpanded('') }}>{student.name}</button></td>
                        <td className="pr-3 tabular-nums">{student.submissions}</td>
                        <td className="pr-3 tabular-nums text-emerald-300">{student.solved}</td>
                        <td className="tabular-nums">{student.completedLessons} из {data.lessonCount}</td>
                    </tr>)}</tbody>
                </table> : <p className="text-sm text-gray-400">На курс пока никто не записался.</p>}
            </section>
        </div>

        <section className={card}>
            <h2 className="mb-4 font-semibold">Журнал попыток <span className="ml-2 text-sm text-gray-400">{filteredRuns.length}</span></h2>
            {filteredRuns.length === 0 ? <p className="text-sm text-gray-400">Попыток по выбранным фильтрам нет.</p> :
                <ol className="divide-y divide-white/10">
                    {filteredRuns.map(run => {
                        const key = `${run.type}/${run.id}`
                        const group = resultGroups.find(item => item.key === resultGroup(run))!
                        return <li key={key}>
                            <button type="button" aria-expanded={expanded === key} onClick={() => setExpanded(expanded === key ? '' : key)}
                                className="grid w-full gap-2 rounded-lg px-2 py-3 text-left text-sm hover:bg-white/5 sm:grid-cols-[1fr_1.5fr_1fr_10rem]">
                                <span>{run.student}</span>
                                <span className="text-gray-300">{run.task} <small className="text-gray-400">· {run.language ?? taskTypeLabel[run.type]}</small></span>
                                <span className={group.text}>{statusNames[run.status] ?? (group.key === 'pending' ? group.label : run.status)}</span>
                                <time dateTime={run.submittedAt} className="text-xs text-gray-400">{new Date(run.submittedAt).toLocaleString('ru-RU')}</time>
                            </button>
                            {expanded === key && <div className="px-2 pb-4"><AttemptBody courseId={courseId} run={run} /></div>}
                        </li>
                    })}
                </ol>}
        </section>
    </div>
}

export default function AnalyticsPage() {
    const { result, reload } = useAnalyticsData<Course[]>(`${api}/my`, 'Не удалось загрузить курсы')
    const [params, setParams] = useSearchParams()
    const selectedCourse = params.get('course') ?? ''
    const courses = result && 'data' in result ? result.data : []
    const courseId = courses.find(course => course.id === selectedCourse)?.id ?? courses[0]?.id
    const published = courses.filter(course => course.published).length

    return <main className="min-h-screen bg-[#0b0b12] px-5 py-8 text-white md:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
            <Link to="/teacher" className="inline-flex items-center gap-2 text-sm text-violet-300 hover:text-violet-200">
                <ArrowLeft aria-hidden="true" className="size-4" /> Кабинет преподавателя
            </Link>
            <header className="flex flex-wrap items-end justify-between gap-5 rounded-3xl border border-violet-400/20 bg-linear-to-br from-violet-950/65 to-[#151522] p-6 sm:p-8">
                <div>
                    <h1 className="flex items-center gap-3 text-3xl font-bold">
                        <BarChart3 aria-hidden="true" className="size-7 text-violet-300" /> Аналитика
                    </h1>
                    {courses.length > 0 && <p className="mt-3 text-sm text-gray-300">
                        Всего курсов {courses.length} · Опубликовано {published} · Черновиков {courses.length - published}
                    </p>}
                </div>
                {courses.length > 0 && <label className="w-full max-w-xs space-y-1.5 text-sm text-gray-300">
                    <span>Курс</span>
                    <select value={courseId} onChange={event => setParams({ course: event.target.value }, { replace: true })} className={selectClass}>
                        {courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
                    </select>
                </label>}
            </header>
            {!result && <p role="status" className="text-gray-400">Загружаем курсы…</p>}
            {result && 'error' in result && <LoadError error={result.error} retry={reload} />}
            {result && 'data' in result && courses.length === 0 && <p className="text-gray-400">Создай первый курс, чтобы открыть его аналитику.</p>}
            {courseId && <CourseReport key={courseId} courseId={courseId} />}
        </div>
    </main>
}
