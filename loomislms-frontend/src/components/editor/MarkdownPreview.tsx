
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { useAuthenticatedFile } from '../../hooks/useAuthenticatedFile'
import MarkdownCodeBlock from './MarkdownCodeBlock'

interface MarkdownPreviewProps {
    content: string
    allowImages?: boolean
}

function LessonImage({ src, alt }: { src: string, alt: string }) {
    const { blobUrl, loading } = useAuthenticatedFile(src)
    if (loading) return null
    return blobUrl ? <img src={blobUrl} alt={alt} loading="lazy" /> : <span>{alt}</span>
}

function MarkdownPreview({ content, allowImages = true }: MarkdownPreviewProps) {
    return (
        <div className="markdown-preview">
            <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={{
                    pre: MarkdownCodeBlock,
                    img: ({ src, alt }) => !allowImages ? <span>{alt}</span> : typeof src === 'string' && src.startsWith('/api/files/')
                        ? <LessonImage src={src} alt={alt ?? ''} />
                        : <img src={src} alt={alt ?? ''} loading="lazy" />,
                }}
            >
                {content}
            </ReactMarkdown>
        </div>
    )
}

export default MarkdownPreview
