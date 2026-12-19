import type { Components } from 'react-markdown'
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter'
import bash from 'react-syntax-highlighter/dist/esm/languages/hljs/bash'
import c from 'react-syntax-highlighter/dist/esm/languages/hljs/c'
import cpp from 'react-syntax-highlighter/dist/esm/languages/hljs/cpp'
import java from 'react-syntax-highlighter/dist/esm/languages/hljs/java'
import javascript from 'react-syntax-highlighter/dist/esm/languages/hljs/javascript'
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python'
import sql from 'react-syntax-highlighter/dist/esm/languages/hljs/sql'
import typescript from 'react-syntax-highlighter/dist/esm/languages/hljs/typescript'
import { atomOneDark } from 'react-syntax-highlighter/dist/esm/styles/hljs'

const languages = { bash, c, cpp, java, javascript, python, sql, typescript }
for (const [name, grammar] of Object.entries(languages)) {
    SyntaxHighlighter.registerLanguage(name, grammar)
}

const aliases: Record<string, string> = {
    js: 'javascript',
    py: 'python',
    sh: 'bash',
    ts: 'typescript',
}

const MarkdownCodeBlock: NonNullable<Components['pre']> = ({ node, children }) => {
    const code = node?.children[0]
    const className = code?.type === 'element' ? code.properties.className : undefined
    const languageClass = Array.isArray(className)
        ? className.find(item => typeof item === 'string' && item.startsWith('language-'))
        : undefined
    const tag = typeof languageClass === 'string' ? languageClass.slice('language-'.length) : ''
    const language = aliases[tag] ?? tag
    const source = code?.type === 'element' ? code.children[0] : undefined
    const classNames = 'overflow-x-auto rounded-xl border border-white/10 bg-[#090910] p-5 text-sm leading-6'

    if (source?.type !== 'text' || !Object.hasOwn(languages, language)) {
        return (
            <pre className={classNames}>
                {source?.type === 'text' ? <code>{source.value}</code> : children}
            </pre>
        )
    }

    return (
        <SyntaxHighlighter
            language={language}
            style={atomOneDark}
            className={classNames}
            customStyle={{ background: '#090910', padding: '1.25rem' }}
        >
            {source.value.replace(/\n$/, '')}
        </SyntaxHighlighter>
    )
}

export default MarkdownCodeBlock
