import { useId } from 'react'
import Button from '../ui/Button'
import type { Lesson, Module } from './courseTypes'
import { learningStatusLabels, type Progress } from './CourseProgress'

interface Props {
    modules: Module[]
    lessons: Record<string, Lesson[]>
    expandedModule: string | null
    loadingModules: Record<string, boolean>
    moduleErrors: Record<string, string>
    selectedLessonId: string | null
    progress?: Progress | null
    onToggleModule: (moduleId: string) => void
    onRetryModule: (moduleId: string) => void
    onOpenLesson: (moduleId: string, lesson: Lesson) => void
    onClose?: () => void
}

interface ModuleLessonListProps {
    moduleNumber: number
    lessons: Lesson[] | undefined
    isLoading: boolean
    error: string
    selectedLessonId: string | null
    progress?: Progress | null
    onRetry: () => void
    onOpenLesson: (lesson: Lesson) => void
}

function ModuleLessonList({
    moduleNumber,
    lessons,
    isLoading,
    error,
    selectedLessonId,
    progress,
    onRetry,
    onOpenLesson
}: ModuleLessonListProps) {
    if (isLoading) {
        return (
            <p role="status" className="px-2 text-sm text-gray-400">
                Загружаем уроки...
            </p>
        )
    }

    if (error) {
        return (
            <div className="space-y-2 px-2">
                <p role="status" className="text-sm text-red-400">{error}</p>
                <Button variant="secondary" size="sm" onClick={onRetry}>
                    Повторить
                </Button>
            </div>
        )
    }

    if (!lessons?.length) {
        return <p className="px-2 text-sm text-gray-400">В этом модуле пока нет уроков.</p>
    }

    return (
        <ul className="space-y-1">
            {lessons.map((lesson, lessonIndex) => {
                const state = progress?.lessons.find(item => item.lessonId === lesson.id)
                return (
                <li key={lesson.id}>
                    <button
                        type="button"
                        aria-current={lesson.id === selectedLessonId}
                        onClick={() => onOpenLesson(lesson)}
                        className="flex w-full items-start gap-2 rounded-lg px-2 py-2
                            text-left text-sm text-gray-300
                            hover:bg-white/[0.06] aria-current:bg-violet-500/15
                            aria-current:text-violet-200"
                    >
                        <span className="shrink-0 tabular-nums">
                            {moduleNumber}.{lessonIndex + 1}
                        </span>
                        <span className="min-w-0 wrap-break-word">
                            {lesson.title}
                            {state && <span className={`block text-xs ${state.status === 'COMPLETED' ? 'text-emerald-300' : 'text-gray-400'}`}>
                                {learningStatusLabels[state.status]}
                            </span>}
                        </span>
                    </button>
                </li>
                )
            })}
        </ul>
    )
}

function CourseSidebar({
    modules,
    lessons,
    expandedModule,
    loadingModules,
    moduleErrors,
    selectedLessonId,
    progress,
    onToggleModule,
    onRetryModule,
    onOpenLesson,
    onClose
}: Props) {
    const headingId = useId()

    return (
        <nav aria-labelledby={headingId} className="p-4">
            <div className={`mb-4 flex items-center justify-between gap-2 px-2
                ${onClose ? 'sticky top-0 z-10 bg-[#12121d]' : ''}`}>
                <h3 id={headingId} className="text-sm font-semibold">
                    Программа курса
                </h3>
                {onClose && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-11 min-w-11"
                        aria-label="Закрыть программу курса"
                        onClick={onClose}
                    >
                        <span aria-hidden="true" className="text-2xl leading-none">×</span>
                    </Button>
                )}
            </div>

            {modules.length === 0 && (
                <p className="px-2 text-sm text-gray-400">В этом курсе пока нет модулей.</p>
            )}

            <ul className="space-y-2">
                {modules.map((module, moduleIndex) => {
                    const expanded = expandedModule === module.id
                    const moduleNumber = moduleIndex + 1
                    const state = progress?.modules.find(item => item.moduleId === module.id)

                    return (
                        <li key={module.id}>
                            <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => onToggleModule(module.id)}
                                className="flex w-full items-start justify-between gap-3 rounded-lg
                                    bg-white/[0.03] px-3 py-2 text-left text-sm
                                    hover:bg-white/[0.06]"
                            >
                                <span className="flex min-w-0 gap-2 font-medium">
                                    <span className="shrink-0 tabular-nums">{moduleNumber}.</span>
                                    <span className="min-w-0 wrap-break-word">{module.title}
                                        {state && <span className="block text-xs text-gray-400">
                                            {state.completedLessons} из {state.totalLessons} · {learningStatusLabels[state.status]}
                                        </span>}
                                    </span>
                                </span>
                                <span aria-hidden="true" className="text-violet-300">
                                    {expanded ? '−' : '+'}
                                </span>
                            </button>

                            {expanded && (
                                <div className="mt-2 space-y-2 pl-3">
                                    {module.description && (
                                        <p className="px-2 text-xs text-gray-400 wrap-break-word">
                                            {module.description}
                                        </p>
                                    )}

                                    <ModuleLessonList
                                        moduleNumber={moduleNumber}
                                        lessons={lessons[module.id]}
                                        isLoading={loadingModules[module.id] === true}
                                        error={moduleErrors[module.id] ?? ''}
                                        selectedLessonId={selectedLessonId}
                                        progress={progress}
                                        onRetry={() => onRetryModule(module.id)}
                                        onOpenLesson={lesson => onOpenLesson(module.id, lesson)}
                                    />
                                </div>
                            )}
                        </li>
                    )
                })}
            </ul>
        </nav>
    )
}

export default CourseSidebar
