import { useEffect, useState } from 'react'

export type LearningStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'
export const learningStatusLabels: Record<LearningStatus, string> = {
    NOT_STARTED: 'Не начато', IN_PROGRESS: 'В процессе', COMPLETED: 'Пройдено',
}

export interface Progress {
    completedLessons: number
    totalLessons: number
    percent: number
    status: LearningStatus
    modules: { moduleId: string; completedLessons: number; totalLessons: number; status: LearningStatus }[]
    lessons: { lessonId: string; moduleId: string; status: LearningStatus; available: boolean; canCompleteManually: boolean }[]
}

export default function CourseProgress({ courseId, revision = 0, initial = null, onLoad }: {
    courseId: string; revision?: number; initial?: Progress | null; onLoad?: (progress: Progress) => void
}) {
    const [progress, setProgress] = useState<Progress | null>(initial)
    const [failed, setFailed] = useState(false)
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        if (revision === 0 && retry === 0 && initial) return
        const controller = new AbortController()
        const { signal } = controller
        async function loadProgress() {
            try {
                const response = await fetch(`http://localhost:8080/api/courses/${courseId}/progress`, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                    signal,
                })
                if (!response.ok) throw new Error('Не удалось загрузить прогресс')
                const data: Progress = await response.json()
                if (!signal.aborted) {
                    setProgress(data)
                    onLoad?.(data)
                    setFailed(false)
                }
            } catch {
                if (!signal.aborted) setFailed(true)
            }
        }
        void loadProgress()
        return () => controller.abort()
    }, [courseId, initial, onLoad, revision, retry])

    return <div className="mt-4 space-y-2">
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-gray-400">
            <span>Прогресс курса{progress?.status && ` · ${learningStatusLabels[progress.status]}`}</span>
            {progress && <span className="tabular-nums">{progress.completedLessons} из {progress.totalLessons} уроков · {progress.percent}%</span>}
        </div>
        {progress && <div role="progressbar" aria-label="Прогресс курса"
            aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}
            aria-valuetext={`${progress.completedLessons} из ${progress.totalLessons} уроков`}
            className="h-2 overflow-hidden rounded-full bg-emerald-400/15">
            <div className="h-full rounded-full bg-linear-to-r from-emerald-500 to-green-300 motion-safe:transition-all motion-safe:duration-500"
                style={{ width: `${progress.percent}%` }} />
        </div>}
        {failed ? <p role="status" className="text-xs text-gray-400">
            Не удалось загрузить прогресс.{' '}
            <button type="button" onClick={() => { setFailed(false); setRetry(value => value + 1) }}
                className="text-violet-300 underline">Повторить</button>
        </p> : !progress && <p role="status" className="text-xs text-gray-500">Загружаем прогресс…</p>}
    </div>
}
