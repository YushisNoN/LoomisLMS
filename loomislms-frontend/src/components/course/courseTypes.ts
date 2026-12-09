export interface Module {
    id: string
    title: string
    description: string | null
    position: number
}

export interface Lesson {
    id: string
    title: string
    theoryTitle: string | null
    content: string | null
    type: 'LECTURE' | 'TEXT'
    position: number
}
