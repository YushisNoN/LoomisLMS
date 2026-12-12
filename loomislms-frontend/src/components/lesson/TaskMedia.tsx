import { useAuthenticatedFile } from '../../hooks/useAuthenticatedFile'
import type { LessonTask } from './lessonTasks'
import VideoPlayer from './VideoPlayer'

function PresentationFile({ src, pdf }: { src: string, pdf: boolean }) {
    const { blobUrl, loading, error } = useAuthenticatedFile(src)

    if (loading) return <p role="status">Загружаем презентацию…</p>
    if (error || !blobUrl) return <p role="status">Не удалось открыть презентацию.</p>

    return pdf ? (
        <iframe src={blobUrl} title="Презентация к уроку" className="h-[650px] w-full rounded-xl bg-white" />
    ) : (
        <a href={blobUrl} download="Презентация.pptx" className="text-violet-300 underline">
            Скачать презентацию PPTX
        </a>
    )
}

function youtubeEmbed(value: string) {
    try {
        const url = new URL(value)
        const id = url.hostname === 'youtu.be'
            ? url.pathname.slice(1)
            : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
                ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1]
                : null
        return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null
    } catch {
        return null
    }
}

export default function TaskMedia({ task }: { task: LessonTask }) {
    if (task.mediaUrl) {
        return task.type === 'VIDEO'
            ? <VideoPlayer src={task.mediaUrl} />
            : <PresentationFile src={task.mediaUrl} pdf={task.mediaContentType === 'application/pdf'} />
    }

    const link = task.statement
    const embed = task.type === 'VIDEO' && link ? youtubeEmbed(link) : null
    if (embed) {
        return <iframe src={embed} title="Видео к уроку" allowFullScreen className="aspect-video w-full rounded-xl" />
    }
    if (link && /^https?:\/\//i.test(link)) {
        return <a href={link} className="text-violet-300 underline">Открыть файл</a>
    }
    return <p className="text-gray-400">Файл недоступен.</p>
}
