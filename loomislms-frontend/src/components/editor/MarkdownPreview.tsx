
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import MarkdownCodeBlock from './MarkdownCodeBlock'

interface MarkdownPreviewProps {
    content: string
}

function MarkdownPreview({ content }: MarkdownPreviewProps) {
    return (
        <div className="markdown-preview">
            <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={{ pre: MarkdownCodeBlock }}
            >
                {content}
            </ReactMarkdown>
        </div>
    )
}

export default MarkdownPreview
