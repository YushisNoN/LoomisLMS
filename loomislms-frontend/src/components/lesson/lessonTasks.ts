import { BookOpen, Code2, FileText, ListChecks, Presentation, Video } from 'lucide-react'

export interface ProgrammingLanguage {
    id: string
    label: string
}

export type TaskOutcome = 'INCORRECT' | 'PARTIAL' | 'PASSED'
export const taskOutcomeRank: Record<TaskOutcome, number> = { INCORRECT: 1, PARTIAL: 2, PASSED: 3 }

export interface LessonTask {
    id: string
    title: string | null
    type: 'THEORY' | 'VIDEO' | 'PRESENTATION' | 'TEST' | 'CODING_TASK' | 'WRITTEN'
    statement: string | null
    mediaUrl: string | null
    mediaContentType: string | null
    languages: ProgrammingLanguage[]
    points?: number
    timeLimitMs?: number
    memoryLimitMb?: number
    maxAttempts?: number
    ejudgeContestId?: number | null
    ejudgeProblemName?: string | null
    outcome?: TaskOutcome | null
}

export const lessonTaskLabels = {
    THEORY: 'Теория',
    VIDEO: 'Видео',
    PRESENTATION: 'Презентация',
    TEST: 'Тест',
    CODING_TASK: 'Задача с кодом',
    WRITTEN: 'Развёрнутый ответ',
}

export const lessonTaskIcons = {
    THEORY: BookOpen,
    VIDEO: Video,
    PRESENTATION: Presentation,
    TEST: ListChecks,
    CODING_TASK: Code2,
    WRITTEN: FileText,
}
