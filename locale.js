(function (root) {
  const phrases = {
    Озвучка: ['Voice-over', 'Озвучення'],
    'Этот голос нужно один раз скачать, 63 МБ. Потом он работает без интернета.': [
      'Download this voice once, 63 MB. Then it works offline.',
      'Цей голос потрібно один раз завантажити, 63 МБ. Потім він працює без інтернету.',
    ],
    'Скачать и послушать': ['Download and preview', 'Завантажити й послухати'],
    'Как добавить системные голоса': ['How to add system voices', 'Як додати системні голоси'],
    'Как добавить голоса macOS или Windows.': [
      'How to add macOS or Windows voices.',
      'Як додати голоси macOS або Windows.',
    ],
    'Скачиваем голос: {0}%': ['Downloading the voice: {0}%', 'Завантажуємо голос: {0}%'],
    'Загружаем голос…': ['Loading the voice…', 'Завантажуємо голос у пам’ять…'],
    'Не удалось скачать голос. Проверьте интернет и попробуйте ещё раз.': [
      'Could not download the voice. Check your connection and try again.',
      'Не вдалося завантажити голос. Перевірте інтернет і спробуйте ще раз.',
    ],
    'Файл голоса загрузился с ошибкой. Попробуйте ещё раз.': [
      'The voice file is damaged. Try downloading it again.',
      'Файл голосу завантажився з помилкою. Спробуйте ще раз.',
    ],
    'Не хватает места, чтобы сохранить голос.': [
      'There is not enough space to save the voice.',
      'Не вистачає місця, щоб зберегти голос.',
    ],
    'Голос ещё не скачан.': ['The voice is not downloaded yet.', 'Голос ще не завантажено.'],
    'Следующие фразы готовятся заранее, поэтому голос читает подряд.': [
      'The next phrases are prepared in advance, so the voice reads without gaps.',
      'Наступні фрази готуються заздалегідь, тому голос читає поспіль.',
    ],
    'Чтобы голос читал подряд, откройте описание видео и нажмите «Показать текст видео».': [
      'For voice-over without gaps, open the video description and click Show transcript.',
      'Щоб голос читав поспіль, відкрийте опис відео й натисніть «Показати текст відео».',
    ],
    'Mac: «Системные настройки» → «Универсальный доступ» → «Устный контент» → «Системный голос» → «Управлять голосами». Скачайте русский или украинский голос.':
      [
        'Mac: System Settings → Accessibility → Spoken Content (Read & Speak) → System voice → Manage Voices. Download a Russian or Ukrainian voice.',
        'Mac: «Системні параметри» → «Доступність» → «Озвучення вмісту» → «Системний голос» → «Керувати голосами». Завантажте російський або український голос.',
      ],
    'Windows: «Параметры» → «Время и язык» → «Речь» → «Добавить голоса». Выберите русский или украинский.': [
      'Windows: Settings → Time & language → Speech → Add voices. Choose Russian or Ukrainian.',
      'Windows: «Параметри» → «Час і мова» → «Мовлення» → «Додати голоси». Виберіть російську або українську.',
    ],
    'Затем нажмите «Обновить голоса». Если голос не появился, перезапустите Chrome.': [
      'Then click Refresh voices. If the voice does not appear, restart Chrome.',
      'Потім натисніть «Оновити голоси». Якщо голос не з’явився, перезапустіть Chrome.',
    ],
    'Piper не смог создать аудио.': ['Piper could not create audio.', 'Piper не зміг створити аудіо.'],
    'Озвучка остановлена.': ['Voice-over stopped.', 'Озвучення зупинено.'],
    Денис: ['Denis', 'Денис'],
    Дмитрий: ['Dmitri', 'Дмитро'],
    Лада: ['Lada', 'Лада'],
    'Открыть на YouTube': ['Open on YouTube', 'Відкрити на YouTube'],
    'Здесь вставлен ролик YouTube. Откройте его на YouTube, включите английские CC и нажмите значок DubDojo.':
      [
        'This page embeds a YouTube video. Open it on YouTube, turn on English CC and click the DubDojo icon.',
        'Тут вставлено відео YouTube. Відкрийте його на YouTube, увімкніть англійські CC й натисніть значок DubDojo.',
      ],
    'Полной дорожки пока нет. Переводите текущие субтитры или импортируйте SRT/VTT.': [
      'No complete caption track yet. Translate live captions or import an SRT or VTT file.',
      'Повної доріжки поки немає. Перекладайте поточні субтитри або імпортуйте SRT чи VTT.',
    ],
    'Плеер изменился. Запустите перевод ещё раз.': [
      'The player changed. Start translation again.',
      'Плеєр змінився. Запустіть переклад ще раз.',
    ],
    'HTML5-видео пока не найдено. Если плеер встроен, попробуйте открыть его отдельной вкладкой.': [
      'No HTML5 video found yet. If the player is embedded, try opening it in a separate tab.',
      'HTML5-відео ще не знайдено. Якщо плеєр вбудований, спробуйте відкрити його в окремій вкладці.',
    ],
    'Выберите видео на странице': ['Choose a video on this page', 'Виберіть відео на сторінці'],
    'Видео {0}': ['Video {0}', 'Відео {0}'],
    'Включите английские CC в плеере или импортируйте SRT/VTT.': [
      'Turn on English CC in the player or import an SRT or VTT file.',
      'Увімкніть англійські CC у плеєрі або імпортуйте SRT чи VTT.',
    ],
    'На других сайтах попробуйте видео с английскими CC. Если они не читаются, загрузите свой файл SRT или VTT в настройках.':
      [
        'On other sites, try a video with English CC. If they cannot be read, load your own SRT or VTT file in Settings.',
        'На інших сайтах спробуйте відео з англійськими CC. Якщо вони не читаються, завантажте свій файл SRT або VTT у налаштуваннях.',
      ],
    'Откройте видео YouTube или урок Udemy и нажмите значок DubDojo в этой вкладке.': [
      'Open a YouTube video or a Udemy lesson and click the DubDojo icon in that tab.',
      'Відкрийте відео YouTube або урок Udemy й натисніть значок DubDojo в цій вкладці.',
    ],
    'Откройте видео YouTube или урок Udemy, включите английские субтитры CC и нажмите значок DubDojo.': [
      'Open a YouTube video or a Udemy lesson, turn on English CC and click the DubDojo icon.',
      'Відкрийте відео YouTube або урок Udemy, увімкніть англійські субтитри CC й натисніть значок DubDojo.',
    ],
    'Для подготовленных субтитров откройте расшифровку. На YouTube она находится в описании видео, на Udemy — рядом с плеером.':
      [
        'For prepared subtitles, open the transcript. On YouTube it is in the video description, on Udemy it is next to the player.',
        'Для підготовлених субтитрів відкрийте розшифровку. На YouTube вона в описі відео, на Udemy — поруч із плеєром.',
      ],
    'Включите английские CC и откройте расшифровку рядом с видео.': [
      'Turn on English CC and open the transcript next to the video.',
      'Увімкніть англійські CC й відкрийте розшифровку поруч із відео.',
    ],
    'Читаем таймкоды субтитров Udemy…': [
      'Reading Udemy caption timestamps…',
      'Зчитуємо часові позначки субтитрів Udemy…',
    ],
    'Получены из расшифровки': ['Transcript received', 'Розшифровку отримано'],
    'Субтитры на другом языке. Выберите английские CC в меню плеера и запустите перевод ещё раз.': [
      'The captions are in another language. Choose English CC in the player menu and start again.',
      'Субтитри іншою мовою. Виберіть англійські CC у меню плеєра й запустіть переклад ще раз.',
    ],
    'Переведено {0} из {1} фрагментов · {2}%': [
      'Translated {0} of {1} segments · {2}%',
      'Перекладено {0} з {1} фрагментів · {2}%',
    ],
    'Введите короткую фразу на английском.': [
      'Enter a short English phrase.',
      'Введіть коротку фразу англійською.',
    ],
    'Ждём расшифровку': ['Waiting for the transcript', 'Чекаємо на текст відео'],
    'Идёт реклама': ['Ad playing', 'Триває реклама'],
    'Идёт реклама. Перевод продолжится после неё.': [
      'An ad is playing. Translation continues afterwards.',
      'Триває реклама. Переклад продовжиться після неї.',
    ],
    'Откройте описание видео, нажмите «Показать текст видео» и выберите английский язык.': [
      'Open the video description, click “Show transcript” and choose English.',
      'Відкрийте опис відео, натисніть «Показати текст відео» й виберіть англійську.',
    ],
    'Включите английские CC и запустите видео.': [
      'Turn on English CC and play the video.',
      'Увімкніть англійські CC й запустіть відео.',
    ],
    'Включите английские CC в плеере.': [
      'Turn on English CC in the player.',
      'Увімкніть англійські CC у плеєрі.',
    ],
    'Открыто другое видео. Запустите перевод ещё раз.': [
      'A different video is open. Start translation again.',
      'Відкрито інше відео. Запустіть переклад ще раз.',
    ],
    'Переводчик вернул пустой ответ.': [
      'The translator returned an empty response.',
      'Перекладач повернув порожню відповідь.',
    ],
    'Выберите язык перевода и режим, затем нажмите «Начать перевод». При первом запуске Chrome скачает языковой пакет.':
      [
        'Choose a language and mode, then click Start translating. Chrome downloads a language pack the first time.',
        'Виберіть мову перекладу й режим, потім натисніть «Почати переклад». Під час першого запуску Chrome завантажить мовний пакет.',
      ],
    'Перевод работает на этом компьютере. Голос и вид субтитров можно выбрать в настройках.': [
      'Translation runs on this computer. Choose the voice and caption style in Settings.',
      'Переклад працює на цьому комп’ютері. Голос і вигляд субтитрів можна вибрати в налаштуваннях.',
    ],
    'Перевод с английского на': ['Translate English to', 'Переклад з англійської на'],
    'Перевод выполняет Chrome на этом компьютере. Текст субтитров никуда не отправляется.': [
      'Chrome translates on this computer. DubDojo does not send your captions anywhere.',
      'Переклад виконує Chrome на цьому комп’ютері. DubDojo нікуди не надсилає текст субтитрів.',
    ],
    Глоссарий: ['Glossary', 'Глосарій'],
    'Укажите по одному термину на строку. Например,': [
      'Add one term per line. For example,',
      'Додайте по одному терміну на рядок. Наприклад,',
    ],
    'Английская фраза для проверки': ['English phrase to test', 'Англійська фраза для перевірки'],
    'Выберите файл с таймкодами для открытого видео. Затем вернитесь на вкладку «Урок» и запустите перевод.':
      [
        'Choose a timed file for the open video. Then return to the Video tab and start translation.',
        'Виберіть файл із таймкодами для відкритого відео. Потім поверніться на вкладку «Урок» і запустіть переклад.',
      ],
    Подготовка: ['Preparation', 'Підготовка'],
    'Если у вас есть файл субтитров к открытому видео, используйте его вместо CC.': [
      'If you have a subtitle file for the open video, use it instead of CC.',
      'Якщо у вас є файл субтитрів до відкритого відео, використайте його замість CC.',
    ],
    'Импортировать SRT/VTT': ['Import SRT/VTT', 'Імпортувати SRT/VTT'],
    'Субтитры получены': ['Captions received', 'Субтитри отримано'],
    'Ждём следующую фразу': ['Waiting for the next line', 'Чекаємо на наступну фразу'],
    'Другой язык субтитров': ['Different caption language', 'Інша мова субтитрів'],
    'Короткая инструкция по запуску перевода и озвучки.': [
      'Quick guide to captions and voice-over.',
      'Коротка інструкція із запуску перекладу й озвучення.',
    ],
    'Как пользоваться': ['How to use DubDojo', 'Як користуватися DubDojo'],
    'S3 bucket = бакет S3': ['S3 bucket = bucket S3', 'S3 bucket = бакет S3'],
    'Разделы DubDojo': ['DubDojo sections', 'Розділи DubDojo'],
    Урок: ['Video', 'Відео'],
    Настройки: ['Settings', 'Налаштування'],
    'Язык интерфейса': ['Interface language', 'Мова інтерфейсу'],
    'Перевод урока': ['Translate video', 'Переклад відео'],
    Подсказка: ['Help', 'Підказка'],
    'Остановить урок и настроить голос': ['Stop lesson to change voice', 'Зупинити урок і налаштувати голос'],
    'Голос закреплён до остановки текущего урока.': [
      'The voice is locked until you stop the current lesson.',
      'Голос закріплено до зупинки поточного уроку.',
    ],
    'Дождитесь завершения проверки перевода.': [
      'Wait for the translation test to finish.',
      'Дочекайтеся завершення перевірки перекладу.',
    ],
    'Проба голоса доступна после восстановления связи с расширением.': [
      'Voice preview will be available once the extension reconnects.',
      'Проба голосу буде доступна після відновлення зв’язку з розширенням.',
    ],
    'Список голосов обновлён.': ['Voice list refreshed.', 'Список голосів оновлено.'],
    'Сравните исходные и переведённые фразы. Нажмите таймкод, чтобы перейти к нужному месту.': [
      'Compare original and translated lines. Select a timestamp to jump to that moment.',
      'Порівняйте оригінальні й перекладені фрази. Натисніть часову позначку, щоб перейти до потрібного місця.',
    ],
    'Проверьте, видит ли DubDojo видео и субтитры и доступны ли переводчик и голос.': [
      'Check whether DubDojo detects the video and captions and can access the translator and voice.',
      'Перевірте, чи бачить DubDojo відео й субтитри та чи доступні перекладач і голос.',
    ],
    'Подготовленные субтитры': ['Prepared subtitles', 'Підготовлені субтитри'],
    'Смотреть с субтитрами': ['Watch with subtitles', 'Дивитися із субтитрами'],
    'Субтитры готовы': ['Subtitles ready', 'Субтитри готові'],
    'Готовим субтитры': ['Preparing subtitles', 'Готуємо субтитри'],
    'Продолжить подготовку': ['Resume preparation', 'Продовжити підготовку'],
    'Настройки изменились. Подготовьте урок с новыми параметрами.': [
      'Settings changed. Prepare the video with the new settings.',
      'Налаштування змінилися. Підготуйте відео з новими параметрами.',
    ],
    'Сохранено фрагментов: {0}. Продолжите подготовку этого урока.': [
      'Saved segments: {0}. Resume preparation for this video.',
      'Збережено фрагментів: {0}. Продовжте підготовку цього відео.',
    ],
    'Связь с уроком прервалась. Запустите перевод ещё раз.': [
      'The video disconnected. Start translation again.',
      'Зв’язок із відео перервався. Запустіть переклад ще раз.',
    ],
    'Переводить текущие субтитры': ['Translate live captions', 'Перекладати поточні субтитри'],
    'Проверяем языковой пакет Chrome…': [
      'Checking the Chrome language pack…',
      'Перевіряємо мовний пакет Chrome…',
    ],
    'Ищем дорожку субтитров открытого видео…': [
      'Looking for a caption track for this video…',
      'Шукаємо доріжку субтитрів відкритого відео…',
    ],
    'Откройте видео и дождитесь загрузки плеера.': [
      'Open the video and wait for the player to load.',
      'Відкрийте відео й дочекайтеся завантаження плеєра.',
    ],
    'Дождитесь загрузки длительности видео.': [
      'Wait for the player to load the video duration.',
      'Дочекайтеся завантаження тривалості відео.',
    ],
    'К началу фразы': ['Jump to line start', 'До початку фрази'],
    'Импорт субтитров SRT и VTT': ['Import SRT or VTT subtitles', 'Імпорт субтитрів SRT і VTT'],
    'Работа с файлами': ['File tools', 'Робота з файлами'],
    'Файл субтитров': ['Subtitle file', 'Файл субтитрів'],
    'Убрать файл': ['Remove file', 'Прибрати файл'],
    'Оригинал и перевод по фразам': ['Compare original and translation', 'Порівняти оригінал і переклад'],
    Назад: ['Previous', 'Назад'],
    Далее: ['Next', 'Далі'],
    'Скачать перевод SRT': ['Download translated SRT', 'Завантажити переклад SRT'],
    'Страница {0} из {1}': ['Page {0} of {1}', 'Сторінка {0} з {1}'],
    'Громкость оригинала под озвучкой': [
      'Original audio under voice-over',
      'Гучність оригіналу під озвученням',
    ],
    'Загружено реплик: {0}': ['Loaded lines: {0}', 'Завантажено реплік: {0}'],
    'Файл субтитров должен быть не больше 2 МБ.': [
      'The subtitle file must be 2 MB or smaller.',
      'Файл субтитрів має бути не більшим за 2 МБ.',
    ],
    'Не удалось прочитать SRT или VTT с таймкодами.': [
      'Could not read timed captions from the SRT or VTT file.',
      'Не вдалося прочитати субтитри з часовими позначками з файлу SRT або VTT.',
    ],
    'Таймкоды файла не совпадают с видео.': [
      'The file timestamps do not match the video.',
      'Часові позначки файлу не відповідають відео.',
    ],
    'Видео изменилось. Запустите перевод ещё раз.': [
      'The video changed. Start translation again.',
      'Відео змінилося. Запустіть переклад ще раз.',
    ],
    'Не удалось выполнить действие.': ['Could not complete the action.', 'Не вдалося виконати дію.'],
    Режим: ['Mode', 'Режим'],
    Субтитры: ['Subtitles', 'Субтитри'],
    'Подготовка урока': ['Video preparation', 'Підготовка відео'],
    'Начать перевод': ['Start translating', 'Почати переклад'],
    Остановить: ['Stop', 'Зупинити'],
    'Текущая фраза': ['Current line', 'Поточна фраза'],
    'Повторить перевод': ['Repeat translation', 'Повторити переклад'],
    Переводчик: ['Translator', 'Перекладач'],
    Голос: ['Voice', 'Голос'],
    'Голос языка перевода': ['Voice for translated speech', 'Голос для перекладу'],
    'Проверяем голоса…': ['Checking voices…', 'Перевіряємо голоси…'],
    'Темп речи': ['Speech speed', 'Темп мовлення'],
    '0,75× · медленно': ['0.75× · slow', '0,75× · повільно'],
    '0,9× · спокойно': ['0.9× · relaxed', '0,9× · спокійно'],
    '1× · обычно': ['1× · normal', '1× · звичайно'],
    '1,1× · чуть быстрее': ['1.1× · a little faster', '1,1× · трохи швидше'],
    '1,25× · быстрее': ['1.25× · faster', '1,25× · швидше'],
    '1,5× · быстро': ['1.5× · fast', '1,5× · швидко'],
    'Послушать голос': ['Preview voice', 'Прослухати голос'],
    'Обновить голоса': ['Refresh voices', 'Оновити голоси'],
    'Субтитры на видео': ['On-video subtitles', 'Субтитри на відео'],
    'Размер текста': ['Text size', 'Розмір тексту'],
    Шрифт: ['Typeface', 'Шрифт'],
    Системный: ['System', 'Системний'],
    'С засечками': ['Serif', 'Із зарубками'],
    Моноширинный: ['Monospace', 'Моноширинний'],
    'Цвет текста': ['Text color', 'Колір тексту'],
    'Прозрачность фона': ['Background transparency', 'Прозорість фону'],
    Белый: ['White', 'Білий'],
    Жёлтый: ['Yellow', 'Жовтий'],
    Зелёный: ['Green', 'Зелений'],
    Голубой: ['Cyan', 'Блакитний'],
    Розовый: ['Pink', 'Рожевий'],
    Показывать: ['Show', 'Показувати'],
    'Оригинал и перевод': ['Original and translation', 'Оригінал і переклад'],
    'Только перевод': ['Translation only', 'Лише переклад'],
    Диагностика: ['Diagnostics', 'Діагностика'],
    'Проверяем…': ['Checking…', 'Перевіряємо…'],
    'Не подключено': ['Not connected', 'Не підключено'],
    'Не подключены': ['Not connected', 'Не підключено'],
    'Не найдено': ['Not found', 'Не знайдено'],
    Найдено: ['Found', 'Знайдено'],
    'Подготовка…': ['Preparing…', 'Підготовка…'],
    'Запускаем…': ['Starting…', 'Запускаємо…'],
    'Перевод включён': ['Translation on', 'Переклад увімкнено'],
    'Подготовить урок': ['Prepare video', 'Підготувати відео'],
    Отменить: ['Cancel', 'Скасувати'],
    'Остановить пробу': ['Stop preview', 'Зупинити зразок'],
    'Управляйте паузой и перемоткой в плеере.': [
      'Pause or seek in the video player.',
      'Керуйте паузою та перемотуванням у плеєрі.',
    ],
    'Локальный голос не найден': ['No local voice found', 'Локальний голос не знайдено'],
    Доступен: ['Available', 'Доступно'],
    'Не найден': ['Unavailable', 'Не знайдено'],
    'Послушайте пример на выбранной скорости.': [
      'Preview at the selected speed.',
      'Прослухайте зразок із вибраним темпом.',
    ],
    'Добавьте голос языка перевода в настройках системы.': [
      'Install a voice for the target language in system settings.',
      'Додайте голос мови перекладу в системних налаштуваннях.',
    ],
    'Ошибка проверки': ['Check failed', 'Помилка перевірки'],
    'Не удалось получить список голосов. Нажмите «Обновить голоса».': [
      'Could not get the voice list. Click Refresh voices.',
      'Не вдалося отримати список голосів. Натисніть «Оновити голоси».',
    ],
    'Перевод остановлен. Звук урока восстановлен.': [
      'Translation stopped. Original audio restored.',
      'Переклад зупинено. Оригінальний звук відновлено.',
    ],
    'Проба остановлена.': ['Preview stopped.', 'Зразок зупинено.'],
    'Воспроизводим пример…': ['Playing preview…', 'Відтворюємо зразок…'],
    'Пример завершён.': ['Preview finished.', 'Відтворення зразка завершено.'],
    'Запускаем видео.': ['Starting video.', 'Запускаємо відео.'],
    'Подключаем перевод': ['Connecting translator', 'Підключаємо перекладач'],
    'Chrome загружает языковую модель: {0}%': [
      'Chrome is downloading the language model: {0}%',
      'Chrome завантажує мовну модель: {0}%',
    ],
    Готов: ['Ready', 'Готово'],
    'Подключаем…': ['Connecting…', 'Підключаємо…'],
    'Ждём субтитры': ['Waiting for subtitles', 'Очікуємо на субтитри'],
    'Подключаем вкладку с видео…': ['Connecting video tab…', 'Підключаємо вкладку з відео…'],
    'Ошибка запуска': ['Could not start', 'Помилка запуску'],
    'Включите видео в плеере.': ['Start the video in the player.', 'Запустіть відео в плеєрі.'],
    'Запустите видео кнопкой выше или в плеере.': [
      'Start the video above or in the player.',
      'Запустіть відео кнопкою вище або в плеєрі.',
    ],
    'Нажмите Play в плеере.': ['Press Play in the video player.', 'Натисніть Play у плеєрі.'],
    'Переводим…': ['Translating…', 'Перекладаємо…'],
    'Получены с таймкодами': ['Timed captions received', 'Субтитри з таймкодами отримано'],
    'Ждём фразу · включите CC': ['Waiting for speech · enable CC', 'Очікуємо на фразу · увімкніть CC'],
    Недоступен: ['Unavailable', 'Недоступно'],
    'Нужна загрузка': ['Download required', 'Потрібне завантаження'],
    'Выбранная языковая пара недоступна на этом компьютере.': [
      'This language pair is unavailable on this computer.',
      'Ця мовна пара недоступна на цьому комп’ютері.',
    ],
    'При запуске Chrome скачает языковую модель.': [
      'Chrome will download the language model when you start.',
      'Chrome завантажить мовну модель під час запуску.',
    ],
    'Проверка при запуске': ['Checked at startup', 'Перевірка під час запуску'],
    'Переводчик не ответил за 30 секунд. Запустите перевод ещё раз.': [
      'The translator did not respond within 30 seconds. Start again.',
      'Перекладач не відповів за 30 секунд. Запустіть переклад ще раз.',
    ],
    'Переводчик вернул пустую реплику.': [
      'The translator returned an empty line.',
      'Перекладач повернув порожню репліку.',
    ],
    'Ошибка перевода: {0}': ['Translation error: {0}', 'Помилка перекладу: {0}'],
    'Не удалось подготовить урок. {0}': [
      'Could not prepare the video. {0}',
      'Не вдалося підготувати відео. {0}',
    ],
    'Встроенный Translator API недоступен. Нужен поддерживаемый настольный Google Chrome.': [
      'The built-in translator is unavailable. Use a supported desktop version of Google Chrome.',
      'Вбудований перекладач недоступний. Скористайтеся підтримуваною версією Google Chrome для комп’ютера.',
    ],
    Переподключиться: ['Reconnect', 'Перепід’єднатися'],
    'Перезагрузить панель': ['Reload panel', 'Перезавантажити панель'],
    'Восстанавливаем связь с расширением…': [
      'Reconnecting to the extension…',
      'Відновлюємо зв’язок із розширенням…',
    ],
    'Связь восстановлена. Можно снова запустить перевод.': [
      'Connection restored. You can start translation again.',
      'Зв’язок відновлено. Можна знову запустити переклад.',
    ],
    'Связь с расширением не восстановилась. Попробуйте переподключиться или перезагрузить панель.': [
      'Could not reconnect. Try reconnecting or reloading the panel.',
      'Не вдалося відновити зв’язок. Спробуйте перепід’єднатися або перезавантажити панель.',
    ],
    'Translator API недоступен в этом браузере.': [
      'The built-in translator is unavailable in this browser.',
      'Вбудований перекладач недоступний у цьому браузері.',
    ],
    Видео: ['Video', 'Відео'],
    'Некорректная дорожка субтитров. Проверьте текст и таймкоды.': [
      'Invalid caption track. Check the text and timestamps.',
      'Некоректна доріжка субтитрів. Перевірте текст і часові позначки.',
    ],
    'В дорожке больше 12 000 реплик. Подготовка этого урока недоступна.': [
      'This track exceeds the 12,000-subtitle preparation limit.',
      'У доріжці понад 12 000 субтитрів. Підготовка цього відео недоступна.',
    ],
    'Голос не завершил чтение. Попробуйте другой голос.': [
      'The voice did not finish speaking. Try another voice.',
      'Голос не завершив читання. Спробуйте інший голос.',
    ],
    'Не удалось озвучить фразу. Попробуйте другой голос.': [
      'Could not speak this line. Try another voice.',
      'Не вдалося озвучити фразу. Спробуйте інший голос.',
    ],
    'Выберите локальный голос языка перевода или режим субтитров.': [
      'Choose a local voice for the target language or use Subtitles mode.',
      'Виберіть локальний голос мови перекладу або режим субтитрів.',
    ],
    'Голос уже используется другой панелью DubDojo.': [
      'Another DubDojo panel is already using voice-over.',
      'Інша панель DubDojo вже використовує озвучення.',
    ],
    'Эта вкладка уже подключена к другой панели DubDojo.': [
      'This tab is already connected to another DubDojo panel.',
      'Ця вкладка вже підключена до іншої панелі DubDojo.',
    ],
    'Озвучка или вкладка уже используются другой панелью DubDojo.': [
      'Another DubDojo panel is already using voice-over or this tab.',
      'Інша панель DubDojo уже використовує озвучення або цю вкладку.',
    ],
    'Урок изменился. Подготовьте его заново.': [
      'The video changed. Prepare it again.',
      'Відео змінилося. Підготуйте його ще раз.',
    ],
    'Локальный голос больше недоступен. Выберите другой голос.': [
      'The local voice is unavailable. Choose another voice.',
      'Локальний голос недоступний. Виберіть інший голос.',
    ],
    'Вкладка с уроком закрыта.': ['The video tab was closed.', 'Вкладку з відео закрито.'],
    'По умолчанию': ['Default', 'За замовчуванням'],
    'Проверить перевод': ['Test translation', 'Перевірити переклад'],
    'Продолжить с субтитрами': ['Continue with subtitles', 'Продовжити із субтитрами'],
    'Для выбранного языка нет доступного голоса.': [
      'No voice is available for the selected language.',
      'Для вибраної мови немає доступного голосу.',
    ],
    'Показывать субтитры поверх видео': ['Show subtitles over the video', 'Показувати субтитри поверх відео'],
    'Перетащите субтитры за ручку. Положение сохранится автоматически.': [
      'Drag the subtitle handle. Its position is saved automatically.',
      'Перетягніть субтитри за ручку. Положення збережеться автоматично.',
    ],
    'Сбросить положение': ['Reset position', 'Скинути положення'],
    'Переместить субтитры': ['Move subtitles', 'Перемістити субтитри'],
    'Переместить субтитры мышью или стрелками': [
      'Move subtitles with the pointer or arrow keys',
      'Перемістити субтитри вказівником або клавішами зі стрілками',
    ],
    'Лицензии и исходный код': ['Licenses and source code', 'Ліцензії та вихідний код'],
  };
  const translate = (language, phrase, ...values) => {
    const index = language === 'en' ? 0 : language === 'uk' ? 1 : -1;
    return (phrases[phrase]?.[index] ?? phrase).replace(/\{(\d+)\}/g, (match, i) => values[i] ?? match);
  };
  root.DubDojoLocale = { translate };
})(globalThis);
