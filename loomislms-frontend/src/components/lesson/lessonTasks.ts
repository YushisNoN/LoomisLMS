export interface LessonTask {
    id: string
    title: string | null
    type: 'VIDEO' | 'TEST' | 'CODING_TASK'
    statement: string | null
    videoUrl: string | null
}

export const lessonTaskLabels = {
    VIDEO: 'Видео',
    TEST: 'Тест',
    CODING_TASK: 'Задача на программирование',
}
