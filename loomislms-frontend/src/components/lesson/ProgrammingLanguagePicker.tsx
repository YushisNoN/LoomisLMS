import Button from '../ui/Button'
import type { ProgrammingLanguage } from './lessonTasks'

interface Props {
    languages: ProgrammingLanguage[]
    selected: string[]
    onChange: (selected: string[]) => void
    disabled?: boolean
}

function ProgrammingLanguagePicker({ languages, selected, onChange, disabled }: Props) {
    const allSelected = languages.every(language => selected.includes(language.id))

    return (
        <fieldset disabled={disabled} className="space-y-2 rounded-xl border border-white/10 px-3 py-2">
            <legend className="px-1 text-sm font-medium">Разрешённые языки</legend>
            <Button
                size="sm"
                variant="ghost"
                onClick={() => onChange(allSelected ? [] : languages.map(language => language.id))}
            >
                {allSelected ? 'Снять выбор' : 'Выбрать все'}
            </Button>
            <div className="grid gap-2 sm:grid-cols-3">
                {languages.map(language => (
                    <label key={language.id} className="flex items-center gap-2 text-sm text-gray-300">
                        <input
                            type="checkbox"
                            value={language.id}
                            checked={selected.includes(language.id)}
                            onChange={event => onChange(event.target.checked
                                ? [...selected, language.id]
                                : selected.filter(id => id !== language.id)
                            )}
                            className="accent-violet-500"
                        />
                        {language.label}
                    </label>
                ))}
            </div>
        </fieldset>
    )
}

export default ProgrammingLanguagePicker
