package com.loomis.lms.loomislmsbackend.services;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loomis.lms.loomislmsbackend.dto.CodingTestCase;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
public class EjudgeProvisioningService {
    private static final Logger log = LoggerFactory.getLogger(EjudgeProvisioningService.class);
    private final ObjectMapper mapper;
    private final Path root;
    private final int contestId;
    private final EjudgeClient ejudge;

    public EjudgeProvisioningService(ObjectMapper mapper, EjudgeClient ejudge,
            @Value("${app.ejudge.provisioning-dir:}") String directory,
            @Value("${app.ejudge.default-contest-id:1}") int contestId) {
        this.mapper = mapper;
        this.ejudge = ejudge;
        this.root = resolveRoot(directory);
        this.contestId = contestId;
        log.info("Ejudge provisioning directory: {} (contest {})", this.root, contestId);
    }

    private static Path resolveRoot(String configuredDirectory) {
        if (configuredDirectory != null && !configuredDirectory.isBlank()) {
            Path configured = Path.of(configuredDirectory);
            return (configured.isAbsolute() ? configured : Path.of(System.getProperty("user.dir")).resolve(configured))
                    .toAbsolutePath().normalize();
        }

        Path current = Path.of(System.getProperty("user.dir")).toAbsolutePath().normalize();
        for (Path candidate = current; candidate != null; candidate = candidate.getParent()) {
            if (Files.isRegularFile(candidate.resolve("infrastructure/ejudge/provisioner.sh"))) {
                return candidate.resolve("infrastructure/ejudge/provisioning").normalize();
            }
        }
        return current.resolve("infrastructure/ejudge/provisioning").normalize();
    }

    public void enqueue(LessonTask task) {
        try {
            String shortName = task.getEjudgeProblemName();
            UUID importId = UUID.randomUUID();
            String stem = importId.toString();
            Path inbox = root.resolve("inbox");
            Path status = root.resolve("status");
            Files.createDirectories(inbox);
            Files.createDirectories(status);
            byte[] archive = createArchive(task, shortName);
            Path zipTmp = inbox.resolve(stem + ".zip.tmp");
            Files.write(zipTmp, archive);
            Files.move(zipTmp, inbox.resolve(stem + ".zip"));
            String packet = "contest_id = " + contestId + "\narchive_file = \"/provisioning/inbox/" + stem + ".zip\"\n"
                    + "content_type = \"application/zip\"\nstatus_file = \"/provisioning/status/" + stem + ".status\"\n"
                    + "log_file = \"/provisioning/status/" + stem + ".log\"\n";
            Path cfgTmp = inbox.resolve(stem + ".cfg.tmp");
            Files.writeString(cfgTmp, packet, StandardCharsets.UTF_8);
            Files.move(cfgTmp, inbox.resolve(stem + ".cfg"));
            task.setEjudgeImportId(importId);
            log.info("Queued Ejudge problem {} as {}", shortName, importId);
        } catch (Exception ex) {
            throw new IllegalStateException("Не удалось поставить задачу в очередь Ejudge", ex);
        }
    }

    public int getContestId() { return contestId; }

    // The contest server caches serve.cfg. Reload only once for each completed revision.
    public synchronized void ensureReady(LessonTask task) {
        UUID id = task.getEjudgeImportId();
        if (id == null) return; // Previously imported tasks have no queue identifier.
        Path ready = root.resolve("status").resolve(id + ".ready");
        if (Files.exists(ready)) return;
        if (Files.exists(root.resolve("failed").resolve(id + ".cfg"))) {
            log.error("Ejudge import failed for {}. See {}", task.getEjudgeProblemName(),
                    root.resolve("status").resolve(id + ".log"));
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Не удалось загрузить задачу в Ejudge. Преподавателю нужно проверить настройки задачи и сохранить её заново.");
        }
        if (!Files.exists(root.resolve("processed").resolve(id + ".cfg"))) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Задача ещё загружается в Ejudge. Повторите запуск через несколько секунд.");
        }
        ejudge.reloadContest(task.getEjudgeContestId(), task.getEjudgeProblemName());
        try {
            Files.writeString(ready, task.getEjudgeProblemName());
        } catch (IOException ex) {
            log.warn("Cannot persist Ejudge reload marker {}", ready, ex);
        }
    }

    private byte[] createArchive(LessonTask task, String shortName) throws Exception {
        List<CodingTestCase> tests = mapper.readValue(task.getCodingTestsJson(), new TypeReference<>() {});
        if (tests.isEmpty()) throw new IllegalArgumentException("Для задачи нужен хотя бы один тест");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes, StandardCharsets.UTF_8)) {
            String base = "problems/" + shortName + "/";
            String checker = switch (task.getCheckerMode()) {
                case "WHITESPACE" -> "cmp_file_nospace";
                case "INTEGER" -> "cmp_int";
                case "CUSTOM" -> "";
                default -> "cmp_file";
            };
            String cfg = "[problem]\nshort_name = \"" + shortName + "\"\nlong_name = \""
                    + safe(task.getTitle() == null ? "Coding task" : task.getTitle()) + "\"\n"
                    + "use_stdin = 1\nuse_stdout = 1\nuse_corr = 1\n"
                    + "enable_user_input = 1\nenable_text_form = 1\n"
                    + "corr_dir = \"%Ps/tests\"\ntest_dir = \"%Ps/tests\"\ntest_pat = \"%03d.dat\"\n"
                    + "corr_pat = \"%03d.ans\"\ntime_limit_millis = " + task.getTimeLimitMs() + "\n"
                    + "real_time_limit = " + Math.max(1, task.getTimeLimitMs() / 1000 + 2) + "\n"
                    + "max_vm_size = " + (long) task.getMemoryLimitMb() * 1024 * 1024 + "\nfull_score = " + task.getPoints() + "\n"
                    + ("CUSTOM".equals(task.getCheckerMode()) ? "check_cmd = \"check\"\n" : "standard_checker = " + checker + "\n")
                    + (task.getCustomValidatorSource() == null || task.getCustomValidatorSource().isBlank()
                            ? "" : "test_checker_cmd = \"validator\"\n");
            put(zip, base + "problem.cfg", cfg);
            for (int i = 0; i < tests.size(); i++) {
                CodingTestCase test = tests.get(i);
                if (test.input() == null || test.output() == null) throw new IllegalArgumentException("Укажите вход и ответ для каждого теста");
                String n = String.format("%03d", i + 1);
                put(zip, base + "tests/" + n + ".dat", test.input());
                put(zip, base + "tests/" + n + ".ans", test.output());
            }
            if ("CUSTOM".equals(task.getCheckerMode())) {
                if (task.getCustomCheckerSource() == null || task.getCustomCheckerSource().isBlank())
                    throw new IllegalArgumentException("Добавьте исходный код пользовательского чекера");
                put(zip, base + "check.c", task.getCustomCheckerSource());
            }
            if (task.getCustomValidatorSource() != null && !task.getCustomValidatorSource().isBlank())
                put(zip, base + "validator.c", task.getCustomValidatorSource());
        }
        return bytes.toByteArray();
    }

    private static String safe(String text) { return text.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " "); }
    private static void put(ZipOutputStream zip, String name, String value) throws Exception {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(value.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }
}
