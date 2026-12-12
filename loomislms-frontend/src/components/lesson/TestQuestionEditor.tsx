import { useEffect, useRef, useState } from 'react'
import MarkdownPreview from '../editor/MarkdownPreview'

type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TEXT'

interface AnswerOption {
    id?: string
    text: string
    correct: boolean
}

interface TestQuestion {
    id: string
    question: string
    type: QuestionType
    explanation: string | null
    position: number
    options: AnswerOption[]
    acceptedTextAnswers: string[]
}

interface FormulaFieldProps {
    value: string
    onChange: (value: string) => void
    placeholder: string
    multiline?: boolean
    rows?: number
}

function FormulaField({
                          value,
                          onChange,
                          placeholder,
                          multiline = false,
                          rows = 3,
                      }: FormulaFieldProps) {
    const fieldRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null)

    const [formulaOpen, setFormulaOpen] = useState(false)
    const [formula, setFormula] = useState('')

    function insertFormula() {
        const latex = formula.trim()

        if (!latex) return

        const field = fieldRef.current
        const start = field?.selectionStart ?? value.length
        const end = field?.selectionEnd ?? value.length

        const formattedFormula = `$${latex}$`
        const newValue =
            value.slice(0, start) +
            formattedFormula +
            value.slice(end)

        onChange(newValue)
        setFormula('')
        setFormulaOpen(false)

        requestAnimationFrame(() => {
            const updatedField = fieldRef.current

            if (updatedField) {
                updatedField.focus()

                const cursor = start + formattedFormula.length
                updatedField.setSelectionRange(cursor, cursor)
            }
        })
    }

    return (
        <div className="space-y-2">
            {multiline ? (
                <textarea
                    ref={fieldRef as React.RefObject<HTMLTextAreaElement>}
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    rows={rows}
                    placeholder={placeholder}
                    className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-white outline-none focus:border-violet-500"
                />
            ) : (
                <input
                    ref={fieldRef as React.RefObject<HTMLInputElement>}
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    placeholder={placeholder}
                    className="min-w-0 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-white outline-none focus:border-violet-500"
                />
            )}

            <button
                type="button"
                onClick={() => setFormulaOpen(!formulaOpen)}
                className={`text-xs font-medium transition ${
                    formulaOpen
                        ? 'text-violet-300'
                        : 'text-gray-500 hover:text-violet-400'
                }`}
            >
                ƒx {formulaOpen ? 'Закрыть формулу' : 'Вставить формулу'}
            </button>

            {formulaOpen && (
                <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.04] p-3">
                    <p className="mb-2 text-xs text-gray-400">
                        Введи формулу в формате LaTeX
                    </p>

                    <input
                        value={formula}
                        onChange={e => setFormula(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter') {
                                e.preventDefault()
                                insertFormula()
                            }
                        }}
                        placeholder="Например: \frac{a}{b}"
                        className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                    />

                    {formula.trim() && (
                        <div className="mt-3 rounded-lg bg-[#0b0b12] p-3">
                            <p className="mb-2 text-xs text-gray-500">
                                Предпросмотр
                            </p>

                            <MarkdownPreview content={`$${formula}$`} />
                        </div>
                    )}

                    <div className="mt-3 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setFormula('')
                                setFormulaOpen(false)
                            }}
                            className="rounded-lg px-3 py-2 text-xs text-gray-400 hover:text-white"
                        >
                            Отмена
                        </button>

                        <button
                            type="button"
                            onClick={insertFormula}
                            disabled={!formula.trim()}
                            className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-40"
                        >
                            Вставить
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}

interface TestQuestionEditorProps {
    taskUrl: string
}

export default function TestQuestionEditor({ taskUrl }: TestQuestionEditorProps) {
    const [questions, setQuestions] = useState<TestQuestion[]>([])

    const [question, setQuestion] = useState('')
    const [type, setType] = useState<QuestionType>('SINGLE_CHOICE')
    const [explanation, setExplanation] = useState('')

    const [options, setOptions] = useState<AnswerOption[]>([
        { text: '', correct: true },
        { text: '', correct: false },
    ])

    const [acceptedAnswers, setAcceptedAnswers] = useState<string[]>([''])

    const [editingId, setEditingId] = useState<string | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)

    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const questionsUrl = `${taskUrl}/questions`

    useEffect(() => {
        const controller = new AbortController()

        async function loadData() {
            try {
                const token = localStorage.getItem('token')
                if (!token) throw new Error('Необходимо авторизоваться')

                const response = await fetch(questionsUrl, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить тест')

                const loadedQuestions: TestQuestion[] = await response.json()
                if (controller.signal.aborted) return
                setQuestions(loadedQuestions)
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err instanceof Error ? err.message : 'Ошибка загрузки теста')
                }
            } finally {
                if (!controller.signal.aborted) setIsLoading(false)
            }
        }

        void loadData()
        return () => controller.abort()
    }, [questionsUrl])

    function resetForm() {
        setQuestion('')
        setType('SINGLE_CHOICE')
        setExplanation('')
        setOptions([
            { text: '', correct: true },
            { text: '', correct: false },
        ])
        setAcceptedAnswers([''])
        setEditingId(null)
    }

    function addOption() {
        setOptions([
            ...options,
            { text: '', correct: false },
        ])
    }

    function updateOption(index: number, field: keyof AnswerOption, value: string | boolean) {
        const updated = [...options]

        if (field === 'correct' && type === 'SINGLE_CHOICE' && value === true) {
            updated.forEach(option => {
                option.correct = false
            })
        }

        updated[index] = {
            ...updated[index],
            [field]: value,
        }

        setOptions(updated)
    }

    function removeOption(index: number) {
        if (options.length <= 2) return

        setOptions(options.filter((_, i) => i !== index))
    }

    function addAcceptedAnswer() {
        setAcceptedAnswers([...acceptedAnswers, ''])
    }

    function updateAcceptedAnswer(index: number, value: string) {
        const updated = [...acceptedAnswers]
        updated[index] = value
        setAcceptedAnswers(updated)
    }

    function removeAcceptedAnswer(index: number) {
        if (acceptedAnswers.length <= 1) return

        setAcceptedAnswers(acceptedAnswers.filter((_, i) => i !== index))
    }

    function editQuestion(item: TestQuestion) {
        setEditingId(item.id)
        setQuestion(item.question)
        setType(item.type)
        setExplanation(item.explanation || '')

        setOptions(
            item.options.map(option => ({
                id: option.id,
                text: option.text,
                correct: option.correct,
            }))
        )

        setAcceptedAnswers(
            item.acceptedTextAnswers.length > 0
                ? [...item.acceptedTextAnswers]
                : ['']
        )

    }

    async function handleSave(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault()

        setError('')
        setSuccess('')

        if (!question.trim()) {
            setError('Введите текст вопроса')
            return
        }

        if (type !== 'TEXT') {
            if (options.some(option => !option.text.trim())) {
                setError('Заполните все варианты ответа')
                return
            }

            if (!options.some(option => option.correct)) {
                setError('Отметьте правильный ответ')
                return
            }

            if (
                type === 'SINGLE_CHOICE' &&
                options.filter(option => option.correct).length !== 1
            ) {
                setError('Выберите только один правильный ответ')
                return
            }
        }

        if (type === 'TEXT' && !acceptedAnswers.some(answer => answer.trim())) {
            setError('Добавьте хотя бы один правильный ответ')
            return
        }

        setIsSaving(true)

        try {
            const token = localStorage.getItem('token')

            if (!token) {
                throw new Error('Необходимо авторизоваться')
            }

            const body = {
                question: question.trim(),
                type,
                explanation: explanation.trim() || null,
                options: type === 'TEXT' ? [] : options,
                acceptedTextAnswers: type === 'TEXT'
                    ? acceptedAnswers.filter(answer => answer.trim())
                    : [],
            }

            const response = await fetch(
                editingId
                    ? `${questionsUrl}/${editingId}`
                    : questionsUrl,
                {
                    method: editingId ? 'PUT' : 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify(body),
                }
            )

            if (!response.ok) {
                const message = await response.text()
                throw new Error(message || `Ошибка сохранения: ${response.status}`)
            }

            const savedQuestion: TestQuestion = await response.json()

            if (editingId) {
                setQuestions(previous =>
                    previous.map(item =>
                        item.id === savedQuestion.id ? savedQuestion : item
                    )
                )
            } else {
                setQuestions(previous => [...previous, savedQuestion])
            }

            resetForm()
            setSuccess('Вопрос сохранён')
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Не удалось сохранить вопрос'
            )
        } finally {
            setIsSaving(false)
        }
    }

    async function deleteQuestion(questionId: string) {
        if (!window.confirm('Удалить этот вопрос?')) return

        try {
            const token = localStorage.getItem('token')

            const response = await fetch(
                `${questionsUrl}/${questionId}`,
                {
                    method: 'DELETE',
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            )

            if (!response.ok) {
                throw new Error('Не удалось удалить вопрос')
            }

            setQuestions(previous =>
                previous.filter(item => item.id !== questionId)
            )

            if (editingId === questionId) {
                resetForm()
            }

            setSuccess('Вопрос удалён')
            setError('')
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Ошибка удаления'
            )
        }
    }

    function changeType(newType: QuestionType) {
        setType(newType)

        if (newType === 'TEXT') {
            setAcceptedAnswers([''])
        } else {
            setOptions([
                { text: '', correct: true },
                { text: '', correct: false },
            ])
        }
    }

    const questionForm = (
        <form onSubmit={handleSave} className="mt-4 space-y-5">
            <h4 className="text-lg font-semibold">{editingId ? 'Редактирование вопроса' : 'Новый вопрос'}</h4>
            {editingId && error && (
                <p role="alert" className="text-sm text-red-400">{error}</p>
            )}

            <div>
                <label className="mb-2 block text-sm text-gray-400">
                    Тип вопроса
                </label>

                <select
                    value={type}
                    onChange={e => changeType(e.target.value as QuestionType)}
                    className="w-full rounded-xl border border-white/10 bg-[#1a1a28] px-4 py-3 text-white outline-none focus:border-violet-500"
                >
                    <option value="SINGLE_CHOICE">
                        Один правильный ответ
                    </option>
                    <option value="MULTIPLE_CHOICE">
                        Несколько правильных ответов
                    </option>
                    <option value="TEXT">
                        Текстовый ответ
                    </option>
                </select>
            </div>

            <div>
                <label className="mb-2 block text-sm text-gray-400">
                    Текст вопроса
                </label>

                <FormulaField
                    value={question}
                    onChange={setQuestion}
                    multiline
                    rows={4}
                    placeholder="Введите текст вопроса..."
                />
            </div>

            {type !== 'TEXT' ? (
                <div>
                    <div className="mb-3 flex items-center justify-between">
                        <label className="text-sm text-gray-400">
                            Варианты ответа
                        </label>

                        <button
                            type="button"
                            onClick={addOption}
                            className="text-sm text-violet-400 hover:text-violet-300"
                        >
                            + Добавить вариант
                        </button>
                    </div>

                    <div className="space-y-4">
                        {options.map((option, index) => (
                            <div
                                key={index}
                                className="flex items-start gap-3"
                            >
                                <input
                                    type={type === 'SINGLE_CHOICE' ? 'radio' : 'checkbox'}
                                    checked={option.correct}
                                    onChange={e =>
                                        updateOption(index, 'correct', e.target.checked)
                                    }
                                    className="mt-4 h-4 w-4 shrink-0 accent-violet-500"
                                />

                                <div className="min-w-0 flex-1">
                                    <FormulaField
                                        value={option.text}
                                        onChange={value =>
                                            updateOption(index, 'text', value)
                                        }
                                        placeholder={`Вариант ${index + 1}`}
                                    />
                                </div>

                                <button
                                    type="button"
                                    onClick={() => removeOption(index)}
                                    disabled={options.length <= 2}
                                    className="mt-3 px-2 text-gray-500 transition hover:text-red-400 disabled:opacity-30"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                    </div>

                    <p className="mt-3 text-xs text-gray-500">
                        Отметь правильные варианты ответа.
                    </p>
                </div>
            ) : (
                <div>
                    <div className="mb-3 flex items-center justify-between">
                        <label className="text-sm text-gray-400">
                            Допустимые ответы
                        </label>

                        <button
                            type="button"
                            onClick={addAcceptedAnswer}
                            className="text-sm text-violet-400 hover:text-violet-300"
                        >
                            + Добавить ответ
                        </button>
                    </div>

                    <div className="space-y-3">
                        {acceptedAnswers.map((answer, index) => (
                            <div key={index} className="flex gap-3">
                                <input
                                    value={answer}
                                    onChange={e =>
                                        updateAcceptedAnswer(index, e.target.value)
                                    }
                                    placeholder={`Правильный ответ ${index + 1}`}
                                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-white outline-none focus:border-violet-500"
                                />

                                <button
                                    type="button"
                                    onClick={() => removeAcceptedAnswer(index)}
                                    disabled={acceptedAnswers.length <= 1}
                                    className="px-2 text-gray-500 hover:text-red-400 disabled:opacity-30"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                    </div>

                    <p className="mt-3 text-xs text-gray-500">
                        Ученик должен будет ввести один из этих ответов.
                    </p>
                </div>
            )}

            <div>
                <label className="mb-2 block text-sm text-gray-400">
                    Пояснение к ответу (необязательно)
                </label>

                <FormulaField
                    value={explanation}
                    onChange={setExplanation}
                    multiline
                    rows={3}
                    placeholder="Почему этот ответ правильный?"
                />
            </div>

            <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-violet-600 px-6 py-3 font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
                {isSaving
                    ? 'Сохранение...'
                    : editingId
                        ? 'Сохранить изменения'
                        : 'Добавить вопрос'}
            </button>
        </form>
    )

    return (
        <section aria-label="Редактор вопросов">
            <div className="mb-4">
                <h3 className="font-semibold">Вопросы теста</h3>
                <p className="mt-1 text-sm text-gray-400">Вопросов: {questions.length}</p>
            </div>

            {error && !editingId && (
                <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
                    {error}
                </div>
            )}

            {success && (
                <div className="mb-6 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-400">
                    {success}
                </div>
            )}

            {isLoading ? (
                <p className="text-gray-400">Загрузка...</p>
            ) : (
                <div className="space-y-4">
                    <div>
                        {questions.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center">
                                <p className="text-gray-400">
                                    Пока нет вопросов
                                </p>

                            </div>
                        ) : (
                            <div className="space-y-3">
                                {questions.map((item, index) => (
                                    <div
                                        key={item.id}
                                        className="rounded-xl border border-white/10 bg-[#12121c] p-5"
                                    >
                                        <div className="mb-3 flex items-center justify-between">
                                            <span className="text-xs font-medium text-violet-400">
                                                Вопрос {index + 1}
                                            </span>

                                            <span className="text-xs text-gray-500">
                                                {item.type === 'SINGLE_CHOICE'
                                                    ? 'Один ответ'
                                                    : item.type === 'MULTIPLE_CHOICE'
                                                        ? 'Несколько ответов'
                                                        : 'Текст'}
                                            </span>
                                        </div>

                                        <MarkdownPreview content={item.question} />

                                        {item.options.length > 0 && (
                                            <div className="mt-3 space-y-2">
                                                {item.options.map((option, optionIndex) => (
                                                    <div
                                                        key={option.id || optionIndex}
                                                        className="flex gap-2 text-sm"
                                                    >
                                                        <span className={option.correct ? 'text-green-400' : 'text-gray-500'}>
                                                            {option.correct ? '✓' : '○'}
                                                        </span>

                                                        <div className="min-w-0 flex-1">
                                                            <MarkdownPreview content={option.text} />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {item.explanation && (
                                            <div className="mt-3 border-t border-white/10 pt-3">
                                                <p className="mb-1 text-xs text-gray-500">
                                                    Пояснение
                                                </p>

                                                <MarkdownPreview content={item.explanation} />
                                            </div>
                                        )}

                                        <div className="mt-4 flex gap-4">
                                            <button
                                                type="button"
                                                aria-expanded={editingId === item.id}
                                                disabled={isSaving}
                                                onClick={() => editingId === item.id ? resetForm() : editQuestion(item)}
                                                className="text-sm text-violet-400 hover:text-violet-300"
                                            >
                                                {editingId === item.id ? 'Свернуть' : 'Изменить'}
                                            </button>

                                            <button
                                                onClick={() => deleteQuestion(item.id)}
                                                className="text-sm text-red-400 hover:text-red-300"
                                            >
                                                Удалить
                                            </button>
                                        </div>
                                        {editingId === item.id && questionForm}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {!editingId && (
                        <div className="min-w-0 rounded-2xl border border-white/10 bg-[#12121c] p-4 sm:p-6">
                            {questionForm}
                        </div>
                    )}
                </div>
            )}
        </section>
    )
}
