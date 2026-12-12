import { Paperclip, Upload, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import MarkdownPreview from '../editor/MarkdownPreview'
import Button from '../ui/Button'
import SolutionEditor from './SolutionEditor'
import type { ProgrammingLanguage } from './lessonTasks'

interface Props {
    statement: string | null
    languages: ProgrammingLanguage[]
    preview: boolean
}

function StudentCodingTask({ statement, languages, preview }: Props) {
    const [sourceFile, setSourceFile] = useState<File | null>(null)
    const [dragging, setDragging] = useState(false)
    const fileInput = useRef<HTMLInputElement>(null)
    const uploadDialog = useRef<HTMLDialogElement>(null)
    const dialogId = useId()

    function attachFile(file: File | undefined) {
        if (!file) return
        setSourceFile(file)
        if (fileInput.current) fileInput.current.value = ''
        uploadDialog.current?.close()
    }

    return (
        <div className="space-y-6">
            {statement && <MarkdownPreview content={statement} />}
            <form onSubmit={event => event.preventDefault()}>
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0b12]
                    focus-within:border-violet-500/60">
                    <SolutionEditor languages={languages} />
                    <div className="flex flex-wrap items-center justify-between gap-3
                        border-t border-white/10 px-3 py-3">
                        {sourceFile && (
                            <span className="inline-flex max-w-full items-center gap-2 rounded-lg
                                bg-white/5 pl-3 text-sm text-gray-200">
                                <Paperclip aria-hidden="true" className="size-4 shrink-0" />
                                <span className="wrap-anywhere py-1.5">{sourceFile.name}</span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="size-10 shrink-0"
                                    aria-label="Убрать прикреплённый файл"
                                    onClick={() => setSourceFile(null)}
                                >
                                    <X aria-hidden="true" className="size-4 shrink-0" />
                                </Button>
                            </span>
                        )}
                        <div className="ml-auto flex items-center gap-2">
                            <Button
                                variant="secondary"
                                size="sm"
                                className="size-9 shrink-0 p-0!"
                                aria-label="Прикрепить файл"
                                aria-haspopup="dialog"
                                aria-controls={dialogId}
                                title="Прикрепить файл"
                                onClick={() => uploadDialog.current?.showModal()}
                            >
                                <Paperclip aria-hidden="true" className="size-4" />
                            </Button>
                            <Button type="submit" size="sm" className="min-h-9" disabled={preview || !languages.length}>
                                {sourceFile ? 'Отправить файл на проверку' : 'Отправить на проверку'}
                            </Button>
                        </div>
                    </div>
                </div>
            </form>

            <section aria-label="Терминал" className="overflow-hidden rounded-xl border
                border-white/10 bg-[#0b0b12]">
                <h5 className="border-b border-white/10 px-4 py-2 text-sm font-medium">
                    Терминал
                </h5>
                <div role="log" aria-label="Вывод и ошибки" className="min-h-24 overflow-x-auto
                    px-4 py-3 font-mono text-sm text-gray-400">
                    Нет вывода
                </div>
            </section>

            <dialog
                ref={uploadDialog}
                id={dialogId}
                aria-label="Прикрепить файл"
                className="m-auto w-11/12 max-w-sm rounded-2xl border border-white/10
                    bg-[#12121d] p-0 text-white backdrop:bg-black/60"
                onClose={() => setDragging(false)}
                onClick={event => {
                    if (event.target === event.currentTarget) uploadDialog.current?.close()
                }}
            >
                <div className="p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <h5 className="font-semibold">Прикрепить файл</h5>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="size-9 shrink-0 p-0!"
                            aria-label="Закрыть окно"
                            onClick={() => uploadDialog.current?.close()}
                        >
                            <X aria-hidden="true" className="size-5" />
                        </Button>
                    </div>
                    <input
                        ref={fileInput}
                        type="file"
                        onChange={event => attachFile(event.target.files?.[0])}
                        hidden
                    />
                    <button
                        type="button"
                        className={`flex w-full flex-col items-center gap-2 rounded-xl border
                            border-dashed px-4 py-8 text-sm hover:border-violet-400
                            focus-visible:outline-violet-400
                            ${dragging ? 'border-violet-400 bg-violet-500/10' : 'border-white/20'}`}
                        onClick={() => fileInput.current?.click()}
                        onDragOver={event => {
                            if (!event.dataTransfer.types.includes('Files')) return
                            event.preventDefault()
                            event.dataTransfer.dropEffect = 'copy'
                            setDragging(true)
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={event => {
                            event.preventDefault()
                            setDragging(false)
                            attachFile(event.dataTransfer.files[0])
                        }}
                    >
                        <Upload aria-hidden="true" className="pointer-events-none size-5 text-violet-300" />
                        <span className="pointer-events-none font-medium">Выбрать файл</span>
                        <span className="pointer-events-none text-gray-400">или перетащить его сюда</span>
                    </button>
                </div>
            </dialog>
        </div>
    )
}

export default StudentCodingTask
