package com.loomis.lms.loomislmsbackend.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Component
public class EjudgeClient {
    private final String apiUrl;
    private final String token;
    private final ObjectMapper objectMapper;
    private final Map<String, String> languageNames = new HashMap<>();
    private final RestClient client;

    public EjudgeClient(ObjectMapper objectMapper,
                        @Value("${app.ejudge.api-url:}") String apiUrl,
                        @Value("${app.ejudge.api-token:}") String token,
                        @Value("${app.ejudge.language-map:}") String languageMap) {
        this.objectMapper = objectMapper;
        this.apiUrl = apiUrl;
        this.token = token;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.client = RestClient.builder().requestFactory(factory).build();
        for (String entry : languageMap.split(",")) {
            String[] pair = entry.strip().split(":", 2);
            if (pair.length == 2 && !pair[0].isBlank() && !pair[1].isBlank()) languageNames.put(pair[0], pair[1]);
        }
    }

    public void reloadContest(int contestId, String problemName) {
        requireConfigured();
        URI reload = action("reload-server", contestId).build().toUri();
        try {
            // The master CGI returns HTTP 200 with an empty body on success.
            String body = client.post().uri(reload).header("Authorization", "Bearer AQAA" + token)
                    .retrieve().body(String.class);
            if (body != null && !body.isBlank()) {
                JsonNode reply = objectMapper.readTree(body);
                if (!reply.path("ok").asBoolean()) throw apiError(reply);
            }
        } catch (RestClientException | IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Ejudge не смог обновить конфигурацию турнира", ex);
        }
        JsonNode response = get(action("get-problem-json", contestId).queryParam("short_name", problemName));
        if (response.path("problem").path("id").asInt() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Ejudge ещё не загрузил задачу. Повторите запуск.");
        }
    }

    private UriComponentsBuilder action(String name, int contestId) {
        return UriComponentsBuilder.fromUriString(apiUrl).queryParam("json", 1)
                .queryParam("action", name).queryParam("contest_id", contestId);
    }

    private JsonNode get(UriComponentsBuilder request) {
        requireConfigured();
        try {
            byte[] body = client.get().uri(request.build().encode().toUri())
                    .header("Authorization", "Bearer AQAA" + token).retrieve().body(byte[].class);
            JsonNode response = body == null ? null : objectMapper.readTree(body);
            if (response == null || !response.path("ok").asBoolean()) throw apiError(response);
            return response;
        } catch (RestClientException | IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Не удалось получить данные от Ejudge", ex);
        }
    }

    public int submit(int contestId, String problemName, String language, String source, String externalUser) {
        requireConfigured();
        Map<String, String> form = new LinkedHashMap<>();
        form.put("json", "1"); form.put("action", "submit-run");
        form.put("contest_id", String.valueOf(contestId)); form.put("problem_name", problemName);
        form.put("language_name", languageNames.getOrDefault(language, language)); form.put("text_form", source);
        // Ejudge expects a mixed-ID kind name ("uuid"), not the enum's numeric value.
        form.put("ext_user_kind", "uuid"); form.put("ext_user", externalUser);
        JsonNode result = postMultipart(form);
        if (result == null || !result.path("ok").asBoolean()) throw apiError(result);
        int runId = result.path("result").path("run_id").asInt(-1);
        if (runId < 0) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Ejudge не вернул номер посылки");
        return runId;
    }

    public EjudgeStatus status(int contestId, int runId) {
        JsonNode result = get(action("run-status-json", contestId).queryParam("run_id", runId)).path("result");
        JsonNode run = result.has("run") ? result.path("run") : result;
        String status = run.path("status_str").asText("PENDING");
        String details = run.path("status_desc").asText("");
        if (run.has("raw_test") && java.util.Set.of("WA", "PE", "RT", "TL", "WT", "ML").contains(status)) {
            int failedTest = run.path("raw_test").asInt() + (run.path("passed_mode").asInt() == 1 ? 1 : 0);
            if (failedTest > 0) details = "Ошибка на тесте № " + failedTest;
        }
        String compiler = result.path("compiler_output").asText("");
        if (!compiler.isBlank()) details = details.isBlank() ? compiler : details + "\n" + compiler;
        return new EjudgeStatus(status, details);
    }

    public int preview(int contestId, String problemName, String language, String source, String input) {
        requireConfigured();
        Map<String, String> form = new LinkedHashMap<>();
        form.put("json", "1"); form.put("action", "submit-run-input");
        form.put("contest_id", String.valueOf(contestId)); form.put("prob_id", problemName);
        form.put("lang_id", languageNames.getOrDefault(language, language));
        form.put("text_form", source);
        // submit-run-input rejects a zero-length input part.
        form.put("text_form_input", input.isEmpty() ? "\n" : input);
        JsonNode result = postMultipart(form);
        if (result == null || !result.path("ok").asBoolean()) throw apiError(result);
        int submitId = result.path("result").path("submit_id").asInt(-1);
        if (submitId < 0) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Ejudge не вернул номер запуска");
        return submitId;
    }

    public PreviewStatus previewStatus(int contestId, int submitId) {
        JsonNode result = get(action("get-submit", contestId).queryParam("submit_id", submitId)).path("result");
        String status = result.path("status_str").asText("PENDING");
        String output = result.path("output").asText("");
        String error = result.path("error").asText("");
        String details = result.path("compiler_output").asText("");
        boolean done = !java.util.Set.of("PENDING", "COMPILING", "RUNNING", "PD", "CG", "CD", "RU", "AV").contains(status.toUpperCase());
        return new PreviewStatus(submitId, status, output, error, details, done);
    }

    public record PreviewStatus(int submitId, String status, String output, String error, String details, boolean completed) {}

    private void requireConfigured() {
        if (apiUrl.isBlank() || token.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Ejudge не настроен: задайте app.ejudge.api-url и app.ejudge.api-token");
        }
    }

    private ResponseStatusException apiError(JsonNode response) {
        String message = response == null ? "Нет ответа от Ejudge" : response.path("error").path("message").asText("Ошибка API Ejudge");
        if ("Invalid problem".equalsIgnoreCase(message)) {
            message = "Ejudge не нашёл задачу или для неё отключён запуск. Попросите преподавателя заново сохранить настройки проверки.";
        }
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, message);
    }

    private JsonNode postMultipart(Map<String, String> fields) {
        String boundary = "----LoomisLms" + UUID.randomUUID().toString().replace("-", "");
        byte[] body = encodeMultipart(fields, boundary);
        String contentType = "multipart/form-data; boundary=" + boundary;
        HttpResponse response;
        try {
            response = client.post().uri(apiUrl)
                    .header("Content-Type", contentType)
                    .header("Authorization", "Bearer AQAA" + token)
                    .body(body)
                    .exchange((request, result) -> new HttpResponse(result.getStatusCode().value(),
                            new String(result.getBody().readAllBytes(), StandardCharsets.UTF_8)));
        } catch (ResourceAccessException error) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Ejudge закрыл соединение при обработке запроса. Проверьте формат API-запроса и журнал Apache внутри контейнера.", error);
        }

        JsonNode json;
        try {
            json = objectMapper.readTree(response.body());
        } catch (Exception error) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Ejudge вернул HTTP " + response.status() + " не в JSON. Проверьте адрес API и права ключа.");
        }
        if (response.status() < 200 || response.status() >= 300) {
            String message = json.path("error").path("message").asText("Ejudge вернул HTTP " + response.status());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, message);
        }
        return json;
    }

    private static byte[] encodeMultipart(Map<String, String> fields, String boundary) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        try {
            for (Map.Entry<String, String> field : fields.entrySet()) {
                write(body, "--" + boundary + "\r\n");
                write(body, "Content-Disposition: form-data; name=\"" + field.getKey() + "\"\r\n\r\n");
                write(body, field.getValue() == null ? "" : field.getValue());
                write(body, "\r\n");
            }
            write(body, "--" + boundary + "--\r\n");
            return body.toByteArray();
        } catch (IOException impossible) {
            throw new IllegalStateException("Не удалось сформировать запрос к Ejudge", impossible);
        }
    }

    private static void write(ByteArrayOutputStream target, String value) throws IOException {
        target.write(value.getBytes(StandardCharsets.UTF_8));
    }

    private record HttpResponse(int status, String body) {}

    public record EjudgeStatus(String status, String details) {}
}
