import { BookOpen, Code2, ListChecks, Presentation, Video } from 'lucide-react'

export interface ProgrammingLanguage {
    id: string
    label: string
}

export interface LessonTask {
    id: string
    title: string | null
    type: 'THEORY' | 'VIDEO' | 'PRESENTATION' | 'TEST' | 'CODING_TASK'
    statement: string | null
    mediaUrl: string | null
    mediaContentType: string | null
    languages: ProgrammingLanguage[]
}

export const lessonTaskLabels = {
    THEORY: 'Теория',
    VIDEO: 'Видео',
    PRESENTATION: 'Презентация',
    TEST: 'Тест',
    CODING_TASK: 'Задача с кодом',
}

export const lessonTaskIcons = {
    THEORY: BookOpen,
    VIDEO: Video,
    PRESENTATION: Presentation,
    TEST: ListChecks,
    CODING_TASK: Code2,
}
