import { Link } from 'react-router-dom'

const questions = [
    ['Как найти и открыть курс?', 'В каталоге можно искать по названию, автору и предмету. Клавиша / переводит курсор в поиск. Для записи на приватный курс нужен код преподавателя.'],
    ['Как перейти к следующему уроку?', 'Урок с заданиями завершится после выполнения заданий. В теоретическом уроке нажмите «Завершить урок». После этого откроется следующий урок.'],
    ['Как проверить программу?', 'Вставьте код или загрузите файл с исходником. «Проверить код» запускает его на ваших входных данных. «Отправить на проверку» сохраняет попытку и проверяет её на тестах задачи.'],
    ['Что означают цвета?', 'Зелёный означает успешный результат, жёлтый — частичный, красный — ошибку. Откройте попытку, чтобы увидеть подробности.'],
    ['Как ответить в обсуждении?', 'Нажмите «Ответить» под сообщением. Поддерживаются Markdown и до трёх фотографий. Для отправки можно использовать Ctrl + Enter или ⌘ + Enter.'],
]

export default function HelpPage() {
    return <main className="min-h-screen bg-[#0b0b12] p-5 text-white sm:p-8">
        <div className="mx-auto max-w-3xl space-y-4">
            <Link to="/courses" className="text-sm text-violet-300">← В каталог</Link>
            <h1 className="text-3xl font-bold">Помощь</h1>
            {questions.map(([question, answer]) => <details key={question} className="rounded-xl border border-white/10 bg-[#12121d] p-4">
                <summary className="cursor-pointer font-medium">{question}</summary>
                <p className="mt-3 text-sm leading-6 text-gray-300">{answer}</p>
            </details>)}
        </div>
    </main>
}
