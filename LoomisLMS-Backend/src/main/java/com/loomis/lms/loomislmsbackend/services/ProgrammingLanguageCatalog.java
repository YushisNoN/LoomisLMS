package com.loomis.lms.loomislmsbackend.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class ProgrammingLanguageCatalog {

    private static final List<Language> LANGUAGES = List.of(
            new Language("python", "Python"),
            new Language("c", "C"),
            new Language("cpp", "C++"),
            new Language("csharp", "C#"),
            new Language("java", "Java"),
            new Language("kotlin", "Kotlin"),
            new Language("javascript", "JavaScript"),
            new Language("typescript", "TypeScript"),
            new Language("go", "Go"),
            new Language("rust", "Rust"),
            new Language("swift", "Swift"),
            new Language("php", "PHP"),
            new Language("ruby", "Ruby")
    );

    private final List<Language> available;
    private final Set<String> availableIds;

    public ProgrammingLanguageCatalog(@Value("${app.programming.languages}") String languageIds) {
        availableIds = Arrays.stream(languageIds.split(","))
                .map(String::strip)
                .filter(id -> !id.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
        available = LANGUAGES.stream().filter(language -> availableIds.contains(language.id())).toList();
        if (available.size() != availableIds.size()) {
            throw new IllegalArgumentException("Unknown language in app.programming.languages");
        }
    }

    public List<Language> available() {
        return available;
    }

    public List<Language> forTask(Set<String> selected) {
        if (selected.isEmpty()) return available;
        return available.stream().filter(language -> selected.contains(language.id())).toList();
    }

    public Set<String> validateSelection(List<String> selected) {
        if (selected.isEmpty() || selected.stream().anyMatch(id -> id == null || !availableIds.contains(id))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Выберите языки из доступного списка");
        }
        return Set.copyOf(selected);
    }

    public record Language(String id, String label) {}
}
