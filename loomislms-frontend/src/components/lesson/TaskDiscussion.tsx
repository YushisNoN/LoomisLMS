import { useEffect, useId, useState } from 'react'
import type { FormEvent } from 'react'
import { ImagePlus, MessageCircle } from 'lucide-react'
import Button from '../ui/Button'
import MarkdownPreview from '../editor/MarkdownPreview'
import { useAuthenticatedFile } from '../../hooks/useAuthenticatedFile'

const api = 'http://localhost:8080'
const maxImages = 3
const maxImageBytes = 5 * 1024 * 1024
const maxReplyDepth = 8
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

interface Comment {
    id: string
    parentId: string | null
    author: string
    authorRole: string
    markdown: string
    createdAt: string
    depth: number
    imageIds: string[]
    teacherOnly: boolean
}

interface CommentBranch {
    comment: Comment
    replies: CommentBranch[]
}

function buildThreads(comments: Comment[]) {
    const nodes = new Map<string, CommentBranch>()
    const roots: CommentBranch[] = []
    for (const comment of comments) nodes.set(comment.id, { comment, replies: [] })
    for (const node of nodes.values()) {
        const parent = node.comment.parentId ? nodes.get(node.comment.parentId) : undefined
        if (parent) parent.replies.push(node)
        else roots.push(node)
    }
    return roots
}

async function responseError(response: Response, fallback: string) {
    const body = await response.json().catch(() => null)
    return new Error(body?.detail || fallback)
}

function CommentPhoto({ path, number }: { path: string; number: number }) {
    const { blobUrl, loading, error } = useAuthenticatedFile(path)
    if (loading) return <p className="text-xs text-gray-400">Загружаем фото…</p>
    if (error || !blobUrl) return <p className="text-xs text-gray-400">Фото недоступно</p>
    return <a href={blobUrl} target="_blank" rel="noopener noreferrer"
        aria-label={`Открыть фото ${number}`} className="block max-w-full rounded-lg focus-visible:outline-violet-400">
        <img src={blobUrl} alt={`Фото ${number} к комментарию`} loading="lazy"
            className="max-h-56 max-w-full rounded-lg border border-white/10 object-contain" />
    </a>
}

function CommentComposer({ parentId, privateThread = false, onPost, onCancel }: {
    parentId?: string
    privateThread?: boolean
    onPost: (body: FormData) => Promise<void>
    onCancel?: () => void
}) {
    const fieldId = useId()
    const [markdown, setMarkdown] = useState('')
    const [files, setFiles] = useState<File[]>([])
    const [preview, setPreview] = useState(false)
    const [sending, setSending] = useState(false)
    const [teacherOnly, setTeacherOnly] = useState(false)
    const [error, setError] = useState('')

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (sending || (!markdown.trim() && files.length === 0)) return
        const body = new FormData()
        body.set('markdown', markdown)
        body.set('teacherOnly', String(teacherOnly))
        if (parentId) body.set('parentId', parentId)
        files.forEach(file => body.append('images', file))
        setSending(true)
        setError('')
        try {
            await onPost(body)
            setMarkdown('')
            setFiles([])
            setPreview(false)
            setTeacherOnly(false)
            onCancel?.()
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Не удалось отправить комментарий')
        } finally {
            setSending(false)
        }
    }

    return <form onSubmit={submit} onKeyDown={event => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            event.currentTarget.requestSubmit()
        }
    }} className="space-y-3 rounded-xl border border-white/10 bg-[#0b0b12] p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={preview ? undefined : fieldId} className="text-sm font-medium">{parentId ? 'Ответ' : 'Комментарий'}</label>
            <button type="button" className="text-xs text-violet-300 hover:underline" disabled={!markdown.trim()}
                aria-pressed={preview} onClick={() => setPreview(value => !value)}>
                {preview ? 'Редактировать Markdown' : 'Предпросмотр Markdown'}
            </button>
        </div>
        {preview ? <div className="min-h-20 break-words rounded-lg bg-white/5 p-3">
            <MarkdownPreview content={markdown} allowImages={false} />
        </div> : <textarea id={fieldId} value={markdown} maxLength={10_000} rows={3} disabled={sending}
            onChange={event => setMarkdown(event.target.value)} placeholder="Напишите комментарий. Поддерживается Markdown."
            className="w-full resize-y rounded-lg border border-white/10 bg-[#15151e] px-3 py-2 text-sm focus:border-violet-400 focus:outline-none" />}
        {files.length > 0 && <ul className="flex flex-wrap gap-2">
            {files.map((file, index) => <li key={index}
                className="flex max-w-full items-center gap-2 rounded-lg bg-white/5 px-2 py-1 text-xs text-gray-300">
                <span className="truncate">{file.name}</span>
                <button type="button" className="text-gray-400 hover:text-white" disabled={sending}
                    aria-label={`Убрать ${file.name}`} onClick={() => setFiles(current => current.filter((_, i) => i !== index))}>×</button>
            </li>)}
        </ul>}
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
        {privateThread ? <p className="text-xs text-violet-300">Ответ видят участник ветки и преподаватель.</p> :
            <label className="flex w-fit items-center gap-2 text-xs text-gray-300">
                <input type="checkbox" checked={teacherOnly} disabled={sending}
                    onChange={event => setTeacherOnly(event.target.checked)} />
                Только для преподавателя
            </label>}
        <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-xs text-violet-300 hover:bg-white/5 focus-within:ring-2 focus-within:ring-violet-400">
                <ImagePlus aria-hidden="true" className="size-4" /> Фото ({files.length}/{maxImages})
                <input type="file" className="sr-only" multiple accept="image/jpeg,image/png,image/gif"
                    disabled={sending || files.length >= maxImages} onChange={event => {
                        const selected = Array.from(event.currentTarget.files ?? [])
                        event.currentTarget.value = ''
                        if (files.length + selected.length > maxImages) {
                            setError('Можно прикрепить до трёх фотографий')
                        } else if (selected.some(file => file.size === 0 || file.size > maxImageBytes)) {
                            setError('Каждое фото должно быть не больше 5 МБ')
                        } else {
                            setFiles(current => [...current, ...selected])
                            setError('')
                        }
                    }} />
            </label>
            <div className="ml-auto flex gap-2">
                {onCancel && <Button size="sm" variant="ghost" disabled={sending} onClick={onCancel}>Отмена</Button>}
                <Button size="sm" type="submit" disabled={sending || (!markdown.trim() && files.length === 0)}>
                    {sending ? 'Отправляем…' : parentId ? 'Ответить' : 'Отправить'}
                </Button>
            </div>
        </div>
    </form>
}

interface ThreadProps {
    path: string
    replyingTo: string | null
    onReply: (commentId: string | null) => void
    onPost: (body: FormData) => Promise<void>
}

function Thread({ branch, path, replyingTo, onReply, onPost }: ThreadProps & { branch: CommentBranch }) {
    const { comment, replies } = branch
    const isReplying = replyingTo === comment.id
    return <li className="min-w-0 space-y-3">
        <article className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
            <header className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-semibold text-gray-100">{comment.author}</span>
                {comment.authorRole === 'TEACHER' && <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs text-violet-200">Преподаватель</span>}
                {comment.teacherOnly && <span className="text-xs text-violet-300">Приватная ветка</span>}
                <time dateTime={comment.createdAt} className="text-xs text-gray-400">{new Date(comment.createdAt).toLocaleString('ru-RU')}</time>
            </header>
            {comment.markdown && <div className="break-words"><MarkdownPreview content={comment.markdown} allowImages={false} /></div>}
            {comment.imageIds.length > 0 && <div className="flex flex-wrap gap-2">
                {comment.imageIds.map((id, index) => <CommentPhoto key={id} path={`${path}/images/${id}`} number={index + 1} />)}
            </div>}
            {comment.depth < maxReplyDepth && <button type="button" aria-expanded={isReplying}
                className="text-xs font-medium text-violet-300 hover:underline"
                onClick={() => onReply(isReplying ? null : comment.id)}>Ответить</button>}
        </article>
        {isReplying && <CommentComposer parentId={comment.id} privateThread={comment.teacherOnly} onPost={onPost} onCancel={() => onReply(null)} />}
        {replies.length > 0 && <ol className={comment.depth < 4 ? 'space-y-3 border-l border-violet-400/25 pl-2 sm:pl-4' : 'space-y-3 border-l border-violet-400/25 pl-1'}>
            {replies.map(reply => <Thread key={reply.comment.id} branch={reply}
                path={path} replyingTo={replyingTo} onReply={onReply} onPost={onPost} />)}
        </ol>}
    </li>
}

export default function TaskDiscussion({ path, title = 'Комментарии к заданию' }: { path: string; title?: string }) {
    const [comments, setComments] = useState<Comment[] | null>(null)
    const [replyingTo, setReplyingTo] = useState<string | null>(null)
    const [error, setError] = useState('')
    const [revision, setRevision] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            try {
                const response = await fetch(`${api}${path}`, { headers: headers(), signal: controller.signal })
                if (!response.ok) throw await responseError(response, 'Не удалось загрузить комментарии')
                const data: Comment[] = await response.json()
                if (!controller.signal.aborted) {
                    setComments(current => {
                        const byId = new Map(data.map(comment => [comment.id, comment]))
                        for (const comment of current ?? []) {
                            if (!byId.has(comment.id)) byId.set(comment.id, comment)
                        }
                        return [...byId.values()]
                    })
                    setError('')
                }
            } catch (reason) {
                if (!controller.signal.aborted) {
                    setError(reason instanceof Error ? reason.message : 'Не удалось загрузить комментарии')
                }
            }
        }
        void load()
        return () => controller.abort()
    }, [path, revision])

    async function post(body: FormData) {
        const response = await fetch(`${api}${path}`, { method: 'POST', headers: headers(), body })
        if (!response.ok) throw await responseError(response, 'Не удалось отправить комментарий')
        const created: Comment = await response.json()
        setComments(current => (current ?? []).some(comment => comment.id === created.id)
            ? current : [...(current ?? []), created])
    }

    return <section className="mt-6 space-y-4 border-t border-white/10 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 font-semibold">
                <MessageCircle aria-hidden="true" className="size-4 text-violet-300" />
                {title} {comments && <span className="text-xs text-gray-400">{comments.length}</span>}
            </h4>
            <button type="button" onClick={() => setRevision(value => value + 1)}
                className="text-xs text-violet-300 hover:underline">Обновить</button>
        </div>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {comments === null && !error && <p role="status" className="text-sm text-gray-400">Загружаем комментарии…</p>}
        {comments?.length === 0 && <p className="text-sm text-gray-400">Комментариев пока нет.</p>}
        {comments && <>
            <ol className="space-y-3">{buildThreads(comments).map(branch => <Thread key={branch.comment.id}
                branch={branch} path={path} replyingTo={replyingTo} onReply={setReplyingTo} onPost={post} />)}</ol>
            <CommentComposer onPost={post} />
        </>}
    </section>
}
