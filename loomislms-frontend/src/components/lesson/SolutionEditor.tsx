import { Play } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import Button from '../ui/Button'
import type { ProgrammingLanguage } from './lessonTasks'

const indent = '    '

function SolutionEditor({ languages }: { languages: ProgrammingLanguage[] }) {
    const [code, setCode] = useState('')
    const gutter = useRef<HTMLPreElement>(null)

    function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return

        event.preventDefault()
        const editor = event.currentTarget
        const { selectionStart, selectionEnd, selectionDirection, value } = editor

        if (selectionStart === selectionEnd) {
            editor.setRangeText(indent, selectionStart, selectionEnd, 'end')
        } else {
            const start = value.slice(0, selectionStart).lastIndexOf('\n') + 1
            const nextBreak = value.indexOf('\n', Math.max(selectionStart, selectionEnd - 1))
            const end = nextBreak === -1 ? value.length : nextBreak
            const original = value.slice(start, end)
            const replacement = original.split('\n').map(line => indent + line).join('\n')
            editor.setRangeText(replacement, start, end)
            editor.setSelectionRange(
                selectionStart + indent.length,
                selectionEnd + replacement.length - original.length,
                selectionDirection
            )
        }

        setCode(editor.value)
    }

    return (
        <>
            <div className="flex items-center justify-between gap-2 px-3 py-2">
                <label className="flex min-w-0 items-center gap-2 text-sm text-gray-300">
                    Язык
                    <select
                        name="language"
                        defaultValue={languages[0]?.id ?? ''}
                        disabled={!languages.length}
                        className="min-w-0 rounded-lg border border-white/10 bg-[#12121d]
                            px-2 py-1 text-sm text-white focus-visible:outline-violet-500"
                    >
                        {!languages.length && <option value="">Нет доступных языков</option>}
                        {languages.map(language => (
                            <option key={language.id} value={language.id}>{language.label}</option>
                        ))}
                    </select>
                </label>
                <Button
                    variant="secondary"
                    size="sm"
                    className="size-9 shrink-0 p-0!"
                    aria-label="Запустить код"
                    title="Запустить код"
                    disabled={!languages.length}
                >
                    <Play aria-hidden="true" className="size-4 fill-current" />
                </Button>
            </div>
            <div className="flex">
                <div aria-hidden="true" className="relative w-11 shrink-0 border-r border-white/10">
                    <pre ref={gutter} className="absolute inset-0 select-none overflow-hidden
                        py-3 pr-2 text-right font-mono text-sm leading-6 text-gray-500 tabular-nums">
                        {code.split('\n').map((_, index) => index + 1).join('\n')}
                    </pre>
                </div>
                <textarea
                    name="code"
                    aria-label="Исходный код"
                    rows={10}
                    wrap="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    value={code}
                    onChange={event => setCode(event.target.value)}
                    onKeyDown={handleKeyDown}
                    onScroll={event => {
                        if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop
                    }}
                    className="block min-w-0 flex-1 resize-y bg-transparent px-3 py-3
                        font-mono text-sm leading-6 outline-none [tab-size:4]"
                />
            </div>
        </>
    )
}

export default SolutionEditor
