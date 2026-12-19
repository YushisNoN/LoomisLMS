# LoomisLMS
Coursework for the subject "Information Systems"

## Демонстрация на ноутбуке

Запустите Docker Desktop в режиме Linux-контейнеров и выполните из корня проекта:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-demo.ps1
```

После запуска откройте [http://localhost:8088](http://localhost:8088). Скрипт создаёт локальные секреты, собирает фронтенд и backend и запускает PostgreSQL, Redis, SeaweedFS, MariaDB, Ejudge и обработчик импорта задач. На хосте открыт только порт сайта. Первый запуск требует интернета для сборки и скачивания образов, в том числе большого образа Ejudge для `linux/amd64`.

Для входа используйте `teacher@loomis.test` или `student@loomis.test`. Их пароли сохранены в `.env.demo` как `LOOMIS_DEMO_TEACHER_PASSWORD` и `LOOMIS_DEMO_STUDENT_PASSWORD`.

Если порт 8088 занят, добавьте `-Port 8090`. Данные этого стенда лежат в отдельных томах Docker Compose. Курсы и аккаунты из запуска через IDEA в этих томах не появляются. Для остановки стенда с сохранением данных выполните `docker compose --env-file .env.demo down`.

После первого успешного запуска тот же скрипт с параметром `-Offline` поднимет ранее собранные образы без доступа к реестрам. Файл `.env.demo` содержит ключи стенда и исключён из Git.

## S3 для учебных файлов

Backend хранит метаданные в PostgreSQL, а содержимое учебных файлов в приватном S3-бакете при включённом `LOOMIS_S3_ENABLED`. Все экземпляры backend используют одну базу и один бакет. Студенты и преподаватели открывают файлы по прежним адресам `/api/files/{id}` с обычной проверкой доступа.

### Локальный запуск

Создайте `LoomisLMS-Backend/.env.s3` со следующими настройками. Подставьте собственные случайные значения для локального ключа и секрета. Файл исключён из Git и подхватывается backend при запуске из корня проекта или из `LoomisLMS-Backend`.

```dotenv
LOOMIS_S3_ENABLED=true
LOOMIS_S3_ENDPOINT=http://127.0.0.1:8333
LOOMIS_S3_PATH_STYLE=true
LOOMIS_S3_BUCKET=loomis-lesson-files
LOOMIS_S3_ACCESS_KEY_ID=<локальный ключ>
LOOMIS_S3_SECRET_ACCESS_KEY=<локальный секрет>
```

Из `LoomisLMS-Backend` выполните `docker compose --env-file .env.s3 --profile s3 up -d s3`. SeaweedFS создаст бакет и сохранит его в томе `s3_data`. Затем запустите backend через IDEA или Maven. [Документация SeaweedFS](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini)

Для AWS S3 заранее создайте приватный бакет, укажите регион через `LOOMIS_S3_REGION` и имя через `LOOMIS_S3_BUCKET`. AWS SDK использует стандартную цепочку учётных данных, если локальные ключ и секрет не заданы. Для стороннего S3-совместимого хранилища укажите `LOOMIS_S3_ENDPOINT` и настройку адресации `LOOMIS_S3_PATH_STYLE`.

### Перенос файлов и запуск реплик

1. Запустите backend с включённым S3 и импортом, который работает по умолчанию. Он копирует зарегистрированные файлы из PostgreSQL или `LOOMIS_LEGACY_UPLOAD_DIRS` и фиксирует ключи S3. Контрольный запрос после импорта выглядит так: `SELECT count(*) FROM lesson_files WHERE s3_object_key IS NULL;`. Если счётчик больше нуля, проверьте журнал `Uploads import`. Исходные файлы и старые копии в PostgreSQL сохраняются.
2. Укажите на каждой реплике одну базу (`SPRING_DATASOURCE_URL`), настройки общего S3-бакета, общий Redis и одинаковый `JWT_SECRET`. После переноса можно отключить импорт на репликах через `LOOMIS_IMPORT_LEGACY_UPLOADS=false` и задать пустой `LOOMIS_LEGACY_UPLOAD_DIRS`.
3. Включайте в резервное копирование PostgreSQL и S3. Новые файлы при включённом S3 хранятся в бакете, поэтому резервная копия одной базы не содержит их содержимого.
