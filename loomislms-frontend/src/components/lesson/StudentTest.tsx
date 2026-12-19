import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Button from '../ui/Button'

import type { TaskOutcome } from './lessonTasks'

interface Props {
    courseId: string
    moduleId: string
    lessonId: string
    taskId: string
    preview: boolean
    onOutcomeChange?: (taskId: string, outcome: TaskOutcome) => void
}

interface StudentQuestion {
    id: string
    question: string
    type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TEXT'
    options: { id: string; text: string }[]
}

interface TestResult {
    attemptId: string | null
    correctCount: number
    totalQuestions: number
    questionResults: QuestionResult[]
}

interface QuestionResult {
    questionId: string
    question: string
    correct: boolean
    correctAnswers: string[]
}

type TestState =
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'enrollment'; isEnrolling: boolean; error?: string }
    | { status: 'ready'; questions: StudentQuestion[]; resultUnavailable: boolean }

function authHeaders() {
    return { Authorization: `Bearer ${localStorage.getItem('token')}` }
}

function QuestionFields({ question, disabled }: {
    question: StudentQuestion
    disabled: boolean
}) {
    const optionInputType = question.type === 'SINGLE_CHOICE' ? 'radio' : 'checkbox'

    return (
        <fieldset
            disabled={disabled}
            className="min-w-0 space-y-3"
        >
            <legend className="mb-3 font-medium wrap-break-word">
                {question.question}
            </legend>
            {question.type === 'TEXT' ? (
                <input
                    type="text"
                    name={question.id}
                    aria-label="Текстовый ответ"
                    placeholder="Введите ответ"
                    className="w-full rounded-lg border border-white/10 bg-[#0b0b12]
                        px-3 py-2 text-white focus-visible:outline-violet-500"
                />
            ) : (
                question.options.map(option => (
                    <label
                        key={option.id}
                        className="flex cursor-pointer items-start gap-3 rounded-lg
                            border border-white/10 px-3 py-2 text-gray-300"
                    >
                        <input
                            type={optionInputType}
                            name={question.id}
                            value={option.id}
                            className="mt-1 shrink-0 accent-violet-500"
                        />
                        <span className="min-w-0 wrap-break-word">{option.text}</span>
                    </label>
                ))
            )}
        </fieldset>
    )
}

function QuestionReview({ result }: { result: QuestionResult }) {
    return (
        <li className="space-y-3 rounded-xl border border-white/10 bg-[#0b0b12] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 wrap-break-word font-medium">{result.question}</p>
                <span className={result.correct ? 'text-emerald-300' : 'text-red-300'}>
                    {result.correct ? 'Верно' : 'Неверно'}
                </span>
            </div>
            <details className="group">
                <summary className="w-fit cursor-pointer list-none rounded-lg border border-white/10
                    px-3 py-1.5 text-sm text-violet-200 hover:bg-white/5
                    focus-visible:outline-violet-400 [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Показать ответ</span>
                    <span className="hidden group-open:inline">Скрыть ответ</span>
                </summary>
                <ul className="mt-2 space-y-1 text-sm text-gray-300">
                    {result.correctAnswers.map((answer, index) => (
                        <li key={index} className="whitespace-pre-wrap wrap-break-word">{answer}</li>
                    ))}
                </ul>
            </details>
        </li>
    )
}

function StudentTest({ courseId, moduleId, lessonId, taskId, preview, onOutcomeChange }: Props) {
    const courseUrl = `http://localhost:8080/api/courses/${courseId}`
    const lessonUrl = `${courseUrl}/modules/${moduleId}/lessons/${lessonId}`
    const testUrl = `${lessonUrl}/tasks/${taskId}/questions/student`
    const attemptsUrl = `${testUrl}/attempts`
    const [state, setState] = useState<TestState>({ status: 'loading' })
    const [loadAttempt, setLoadAttempt] = useState(0)
    const [result, setResult] = useState<TestResult | null>(null)
    const [submitStatus, setSubmitStatus] = useState<'idle' | 'sending' | 'saved' | 'error'>('idle')
    const request = useRef<AbortController | null>(null)
    const resultElement = useRef<HTMLParagraphElement>(null)

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        request.current = controller

        async function loadLatestResult(): Promise<TestResult | null> {
            const response = await fetch(`${attemptsUrl}/latest`, {
                headers: authHeaders(),
                signal,
            })
            if (response.status === 204) return null
            if (!response.ok) throw new Error('Не удалось загрузить предыдущий результат')
            return response.json()
        }

        async function loadQuestions() {
            try {
                const response = await fetch(testUrl, {
                    headers: authHeaders(),
                    signal,
                })

                if (signal.aborted) return
                if (response.status === 403 && !preview) {
                    setState({ status: 'enrollment', isEnrolling: false })
                    return
                }
                if (!response.ok) throw new Error('Не удалось загрузить вопросы')

                const questions: StudentQuestion[] = await response.json()
                const savedResult = preview ? null : await loadLatestResult().catch(() => undefined)
                if (!signal.aborted) {
                    setResult(savedResult ?? null)
                    setState({
                        status: 'ready',
                        questions,
                        resultUnavailable: savedResult === undefined,
                    })
                }
            } catch {
                if (!signal.aborted) setState({ status: 'error' })
            }
        }

        void loadQuestions()
        return () => controller.abort()
    }, [testUrl, attemptsUrl, loadAttempt, preview])

    useEffect(() => {
        if (submitStatus === 'saved') resultElement.current?.focus()
    }, [submitStatus])

    function retryQuestions() {
        setState({ status: 'loading' })
        setLoadAttempt(attempt => attempt + 1)
    }

    async function enroll() {
        const signal = request.current?.signal
        if (!signal || signal.aborted) return

        setState({ status: 'enrollment', isEnrolling: true })
        try {
            const response = await fetch(`${courseUrl}/enroll`, {
                method: 'POST',
                headers: authHeaders(),
                signal,
            })

            if (!response.ok) throw new Error('Не удалось записаться на курс')
            if (!signal.aborted) retryQuestions()
        } catch {
            if (!signal.aborted) {
                setState({
                    status: 'enrollment',
                    isEnrolling: false,
                    error: 'Не удалось записаться на курс. Попробуйте ещё раз.',
                })
            }
        }
    }

    async function submitAnswers(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const signal = request.current?.signal
        if (!signal || signal.aborted || state.status !== 'ready' || submitStatus === 'sending') {
            return
        }

        const form = new FormData(event.currentTarget)
        const answers = state.questions.map(question => {
            const questionId = question.id
            if (question.type === 'TEXT') {
                return { questionId, textAnswer: String(form.get(questionId) ?? '') }
            }
            return { questionId, selectedOptionIds: form.getAll(questionId).map(String) }
        })

        setSubmitStatus('sending')
        try {
            const response = await fetch(preview ? `${testUrl}/preview` : attemptsUrl, {
                method: 'POST',
                headers: { ...authHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ answers }),
                signal,
            })
            if (!response.ok) throw new Error('Не удалось отправить ответы')

            const testResult: TestResult = await response.json()
            if (!signal.aborted) {
                setResult(testResult)
                if (!preview && testResult.totalQuestions > 0) {
                    const outcome = testResult.correctCount === testResult.totalQuestions ? 'PASSED'
                        : testResult.correctCount > 0 ? 'PARTIAL' : 'INCORRECT'
                    onOutcomeChange?.(taskId, outcome)
                }
                setSubmitStatus('saved')
            }
        } catch {
            if (!signal.aborted) setSubmitStatus('error')
        }
    }

    if (state.status === 'loading') {
        return <p role="status" className="text-gray-400">Загружаем вопросы…</p>
    }

    if (state.status === 'error') {
        return (
            <div className="space-y-3">
                <p role="status" className="text-red-400">Не удалось загрузить вопросы.</p>
                <Button variant="secondary" onClick={retryQuestions}>Повторить</Button>
            </div>
        )
    }

    if (state.status === 'enrollment') {
        return (
            <div className="space-y-3">
                <p className="text-gray-300">Для прохождения теста запишитесь на курс.</p>
                {state.error && (
                    <p role="status" className="text-red-400">{state.error}</p>
                )}
                <Button disabled={state.isEnrolling} onClick={enroll}>
                    {state.isEnrolling ? 'Записываем…' : 'Записаться на курс'}
                </Button>
            </div>
        )
    }

    if (result) {
        return (
            <div className="space-y-6">
                <p
                    ref={resultElement}
                    role="status"
                    tabIndex={-1}
                    className="rounded-lg bg-violet-500/15 px-4 py-3 text-violet-200"
                >
                    Верных ответов — {result.correctCount} из {result.totalQuestions}.
                </p>
                {result.questionResults.length > 0 && (
                    <ul aria-label="Результаты по вопросам" className="space-y-3">
                        {result.questionResults.map(question => (
                            <QuestionReview key={question.questionId} result={question} />
                        ))}
                    </ul>
                )}
                {state.questions.length > 0 && (
                    <Button variant="secondary" onClick={() => {
                        setResult(null)
                        setSubmitStatus('idle')
                    }}>
                        Пройти ещё раз
                    </Button>
                )}
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {state.resultUnavailable && (
                <p role="status" className="text-gray-400">
                    Не удалось загрузить предыдущий результат.
                </p>
            )}
            {state.questions.length === 0 ? (
                <p className="text-gray-400">В этом тесте пока нет вопросов.</p>
            ) : (
                <form onSubmit={submitAnswers} className="space-y-6">
                    {state.questions.map(question => (
                        <QuestionFields
                            key={question.id}
                            question={question}
                            disabled={submitStatus === 'sending'}
                        />
                    ))}
                    {submitStatus === 'error' && (
                        <p role="status" className="text-red-400">
                            Не удалось отправить ответы. Попробуйте ещё раз.
                        </p>
                    )}
                    <Button type="submit" disabled={submitStatus === 'sending'}>
                        {submitStatus === 'sending' ? 'Отправляем…' : 'Отправить ответы'}
                    </Button>
                </form>
            )}
        </div>
    )
}

export default StudentTest
