import { Light as SyntaxHighlighter } from 'react-syntax-highlighter'
import c from 'react-syntax-highlighter/dist/esm/languages/hljs/c'
import cpp from 'react-syntax-highlighter/dist/esm/languages/hljs/cpp'
import csharp from 'react-syntax-highlighter/dist/esm/languages/hljs/csharp'
import go from 'react-syntax-highlighter/dist/esm/languages/hljs/go'
import java from 'react-syntax-highlighter/dist/esm/languages/hljs/java'
import javascript from 'react-syntax-highlighter/dist/esm/languages/hljs/javascript'
import kotlin from 'react-syntax-highlighter/dist/esm/languages/hljs/kotlin'
import php from 'react-syntax-highlighter/dist/esm/languages/hljs/php'
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python'
import ruby from 'react-syntax-highlighter/dist/esm/languages/hljs/ruby'
import rust from 'react-syntax-highlighter/dist/esm/languages/hljs/rust'
import typescript from 'react-syntax-highlighter/dist/esm/languages/hljs/typescript'
import { atomOneDark } from 'react-syntax-highlighter/dist/esm/styles/hljs'
import { useRef, type KeyboardEvent } from 'react'
import Button from '../ui/Button'
import type { ProgrammingLanguage } from './lessonTasks'

const grammars = { c, cpp, csharp, go, java, javascript, kotlin, php, python, ruby, rust, typescript }
for (const [name, grammar] of Object.entries(grammars)) SyntaxHighlighter.registerLanguage(name, grammar)
const aliases: Record<string, string> = { csharp: 'csharp', python: 'python', javascript: 'javascript', typescript: 'typescript' }

interface Props {
    languages: ProgrammingLanguage[]
    code: string
    languageId: string
    onCodeChange: (code: string) => void
    onLanguageChange: (language: string) => void
    onRun: () => void
    disabled?: boolean
    running?: boolean
}

function SolutionEditor({ languages, code, languageId, onCodeChange, onLanguageChange, onRun, disabled, running }: Props) {
    const textarea = useRef<HTMLTextAreaElement>(null)
    const highlight = useRef<HTMLDivElement>(null)
    const gutter = useRef<HTMLPreElement>(null)
    const language = aliases[languageId] ?? languageId

    function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
        event.preventDefault()
        const editor = event.currentTarget
        const { selectionStart, selectionEnd } = editor
        const next = code.slice(0, selectionStart) + '    ' + code.slice(selectionEnd)
        onCodeChange(next)
        requestAnimationFrame(() => editor.setSelectionRange(selectionStart + 4, selectionStart + 4))
    }

    return <>
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-2">
            <label className="flex items-center gap-2 text-sm text-gray-300">Язык
                <select value={languageId} onChange={event => onLanguageChange(event.target.value)} disabled={disabled}
                    className="rounded-lg border border-white/10 bg-[#12121d] px-2 py-1 text-sm text-white">
                    {languages.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
            </label>
            <Button variant="secondary" size="sm" onClick={onRun} disabled={disabled || running || !code.trim()}>
                {running ? 'Проверяем…' : 'Проверить код'}
            </Button>
        </div>
        <div className="flex font-mono text-sm leading-6">
            <pre ref={gutter} aria-hidden="true" className="m-0 h-72 w-12 shrink-0 select-none overflow-hidden border-r border-white/10 bg-[#0b0b12] py-3 pr-3 text-right text-gray-600 tabular-nums">
                {code.split('\n').map((_, index) => index + 1).join('\n')}
            </pre>
            <div className="relative h-72 min-h-72 min-w-0 flex-1">
                <div ref={highlight} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden px-3 py-3">
                    <SyntaxHighlighter language={grammars[language as keyof typeof grammars] ? language : 'plaintext'}
                        style={atomOneDark} customStyle={{ margin: 0, padding: 0, background: 'transparent', fontSize: '14px', lineHeight: '24px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                        {code || ' '}
                    </SyntaxHighlighter>
                </div>
                <textarea ref={textarea} aria-label="Исходный код" value={code} onChange={event => onCodeChange(event.target.value)}
                    onKeyDown={handleKeyDown} onScroll={event => {
                        if (highlight.current) highlight.current.scrollTop = event.currentTarget.scrollTop
                        if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop
                    }}
                    rows={12} wrap="off" spellCheck={false} autoCapitalize="off" autoComplete="off" disabled={disabled}
                    className="absolute inset-0 h-full min-h-72 w-full resize-y overflow-auto bg-transparent px-3 py-3 font-mono text-sm leading-6 text-transparent caret-white outline-none selection:bg-violet-500/40 [tab-size:4]" />
            </div>
        </div>
    </>
}

export default SolutionEditor
