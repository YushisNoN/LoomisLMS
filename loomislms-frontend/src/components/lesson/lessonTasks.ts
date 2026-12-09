export interface ProgrammingLanguage {
    id: string
    label: string
}

export interface LessonTask {
    id: string
    title: string | null
    type: 'VIDEO' | 'TEST' | 'CODING_TASK'
    statement: string | null
    videoUrl: string | null
    languages: ProgrammingLanguage[]
}

export const lessonTaskLabels = {
    VIDEO: 'Видео',
    TEST: 'Тест',
    CODING_TASK: 'Задача на программирование',
}
