(function (root) {
  const phrases = {
    'Этому голосу нужен быстрый компьютер. Если видео часто ждёт озвучку, выберите другой.': [
      'This voice needs a fast computer. If the video often waits for it, choose another one.',
      'Цьому голосу потрібен швидкий комп’ютер. Якщо відео часто чекає на озвучення, виберіть інший.',
    ],
    Наташа: ['Natasha', 'Наташа'],
    Татьяна: ['Tetiana', 'Тетяна'],
    Никита: ['Mykyta', 'Микита'],
    Алекса: ['Oleksa', 'Олекса'],
    Озвучка: ['Voice-over', 'Озвучення'],
    'Этот голос нужно один раз скачать, {0} МБ. Потом он работает без интернета.': [
      'Download this voice once, {0} MB. Then it works offline.',
      'Цей голос потрібно один раз завантажити, {0} МБ. Потім він працює без інтернету.',
    ],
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
    'Откройте видео YouTube или урок Udemy и нажмите значок DubDojo в этой вкладке.': [
      'Open a YouTube video or a Udemy lesson and click the DubDojo icon in that tab.',
      'Відкрийте відео YouTube або урок Udemy й натисніть значок DubDojo в цій вкладці.',
    ],
    'Читаем таймкоды субтитров Udemy…': [
      'Reading Udemy caption timestamps…',
      'Зчитуємо часові позначки субтитрів Udemy…',
    ],
    'Получены из расшифровки': ['Transcript received', 'Розшифровку отримано'],
    'Переведено {0} из {1} фрагментов · {2}%': [
      'Translated {0} of {1} segments · {2}%',
      'Перекладено {0} з {1} фрагментів · {2}%',
    ],
    'Ждём расшифровку': ['Waiting for the transcript', 'Чекаємо на текст відео'],
    'Идёт реклама': ['Ad playing', 'Триває реклама'],
    'Идёт реклама. Перевод продолжится после неё.': [
      'An ad is playing. Translation continues afterwards.',
      'Триває реклама. Переклад продовжиться після неї.',
    ],
    'Открыто другое видео. Запустите перевод ещё раз.': [
      'A different video is open. Start translation again.',
      'Відкрито інше відео. Запустіть переклад ще раз.',
    ],
    'Переводчик вернул пустой ответ.': [
      'The translator returned an empty response.',
      'Перекладач повернув порожню відповідь.',
    ],
    'Перевод выполняет Chrome на этом компьютере. Текст субтитров никуда не отправляется.': [
      'Chrome translates on this computer. DubDojo does not send your captions anywhere.',
      'Переклад виконує Chrome на цьому комп’ютері. DubDojo нікуди не надсилає текст субтитрів.',
    ],
    Глоссарий: ['Glossary', 'Глосарій'],
    'Укажите по одному термину на строку. Например,': [
      'Add one term per line. For example,',
      'Додайте по одному терміну на рядок. Наприклад,',
    ],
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
    'Сбросить положение': ['Reset position', 'Скинути положення'],
    'Переместить субтитры': ['Move subtitles', 'Перемістити субтитри'],
    'Переместить субтитры мышью или стрелками': [
      'Move subtitles with the pointer or arrow keys',
      'Перемістити субтитри вказівником або клавішами зі стрілками',
    ],
    'Нажмите «Начать перевод» и запустите видео.': [
      'Click Start translating and play the video.',
      'Натисніть «Почати переклад» і запустіть відео.',
    ],
    'Перевод появляется на видео по ходу просмотра.': [
      'The translation appears over the video as you watch.',
      'Переклад з’являється на відео під час перегляду.',
    ],
    'При первом запуске скачается голос, {0} МБ.': [
      'The voice is downloaded on first use, {0} MB.',
      'Під час першого запуску завантажиться голос, {0} МБ.',
    ],
    'Исходный код': ['Source code', 'Вихідний код'],
    'Сообщить о проблеме': ['Report a problem', 'Повідомити про проблему'],
    Лицензии: ['Licenses', 'Ліцензії'],
    'Здесь вставлен ролик YouTube. Откройте его на YouTube, включите CC и нажмите значок DubDojo.': [
      'This page embeds a YouTube video. Open it on YouTube, turn on CC and click the DubDojo icon.',
      'Тут вставлено відео YouTube. Відкрийте його на YouTube, увімкніть CC й натисніть значок DubDojo.',
    ],
    'Включите в плеере CC на языке видео ({lang}) или импортируйте SRT/VTT.': [
      'Turn on CC in the video language ({lang}) or import an SRT or VTT file.',
      'Увімкніть у плеєрі CC мовою відео ({lang}) або імпортуйте SRT чи VTT.',
    ],
    'Включите CC на языке видео ({lang}) и откройте расшифровку рядом с видео.': [
      'Turn on CC in the video language ({lang}) and open the transcript next to the video.',
      'Увімкніть CC мовою відео ({lang}) й відкрийте розшифровку поруч із відео.',
    ],
    'Субтитры на другом языке. Выберите CC на языке видео ({lang}) в меню плеера или измените «Язык видео».':
      [
        'The captions are in another language. Choose CC in the video language ({lang}) in the player menu or change Video language.',
        'Субтитри іншою мовою. Виберіть CC мовою відео ({lang}) у меню плеєра або змініть «Мову відео».',
      ],
    'Похоже, субтитры на другом языке: {0}. Выберите его в поле «Язык видео».': [
      'The captions seem to be in another language: {0}. Choose it in Video language.',
      'Схоже, субтитри іншою мовою: {0}. Виберіть її в полі «Мова відео».',
    ],
    'Введите короткую фразу на языке видео.': [
      'Enter a short phrase in the video language.',
      'Введіть коротку фразу мовою відео.',
    ],
    'Откройте описание видео, нажмите «Показать текст видео» и выберите язык видео ({lang}).': [
      'Open the video description, click Show transcript and choose the video language ({lang}).',
      'Відкрийте опис відео, натисніть «Показати текст відео» й виберіть мову відео ({lang}).',
    ],
    'Включите CC на языке видео ({lang}) и запустите видео.': [
      'Turn on CC in the video language ({lang}) and play the video.',
      'Увімкніть CC мовою відео ({lang}) й запустіть відео.',
    ],
    'Язык видео': ['Video language', 'Мова відео'],
    'Язык перевода': ['Translate to', 'Мова перекладу'],
    'Фраза на языке видео для проверки': [
      'Phrase to test, in the video language',
      'Фраза мовою відео для перевірки',
    ],
    'Выберите язык видео, язык перевода и режим.': [
      'Choose the video language, the translation language and a mode.',
      'Виберіть мову відео, мову перекладу й режим.',
    ],
    'Где работает': ['Where it works', 'Де працює'],
    'Проверенные сайты и условия для остальных.': [
      'Tested sites and what other sites need.',
      'Перевірені сайти й умови для інших.',
    ],
    'Проверено на YouTube, Udemy и Coursera.': [
      'Tested on YouTube, Udemy and Coursera.',
      'Перевірено на YouTube, Udemy та Coursera.',
    ],
    'Loom, Apple Developer и другие сайты должны работать, если:': [
      'Loom, Apple Developer and other sites should work if:',
      'Loom, Apple Developer та інші сайти мають працювати, якщо:',
    ],
    'видео находится на самой странице, а не во вставленном окне другого сайта;': [
      'the video is on the page itself, not in an embedded frame from another site;',
      'відео розміщене на самій сторінці, а не у вставленому вікні іншого сайту;',
    ],
    'у видео есть субтитры на выбранном языке или вы загрузили свой файл SRT или VTT;': [
      'the video has captions in the chosen language, or you load your own SRT or VTT file;',
      'відео має субтитри вибраною мовою або ви завантажили свій файл SRT чи VTT;',
    ],
    'адрес страницы начинается с https.': [
      'the page address starts with https.',
      'адреса сторінки починається з https.',
    ],
    'Не работает: YouTube Shorts и видео без субтитров, если нет своего файла.': [
      'Not supported: YouTube Shorts, and videos without captions unless you have your own file.',
      'Не працює: YouTube Shorts і відео без субтитрів, якщо немає власного файлу.',
    ],
    'Выбрать и послушать голос': ['Choose and preview a voice', 'Вибрати й послухати голос'],
    'Скачать голос': ['Download voice', 'Завантажити голос'],
    'Удалить голос с компьютера': ['Delete voice from this computer', 'Видалити голос із комп’ютера'],
    'Голос удалён с компьютера.': [
      'The voice was deleted from this computer.',
      'Голос видалено з комп’ютера.',
    ],
    'Не удалось удалить голос.': ['Could not delete the voice.', 'Не вдалося видалити голос.'],
    'Не удалось воспроизвести пример.': ['Could not play the sample.', 'Не вдалося відтворити приклад.'],
    'Mac: «Системные настройки» → «Универсальный доступ» → «Устный контент» → «Системный голос» → «Управлять голосами». Скачайте голос на языке перевода. Там же его можно послушать.':
      [
        'Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices. Download a voice in the translation language. You can also preview it there.',
        'Mac: «Системні параметри» → «Доступність» → «Озвучений вміст» → «Системний голос» → «Керувати голосами». Завантажте голос мовою перекладу. Там само його можна послухати.',
      ],
    'Windows: «Параметры» → «Время и язык» → «Речь» → «Добавить голоса». Выберите язык перевода.': [
      'Windows: Settings → Time & language → Speech → Add voices. Choose the translation language.',
      'Windows: «Параметри» → «Час і мова» → «Мовлення» → «Додати голоси». Виберіть мову перекладу.',
    ],
    'Как начать': ['How to start', 'Як почати'],
    'Чтобы слушать перевод': ['To listen to the translation', 'Щоб слухати переклад'],
    'Выберите режим «Озвучка». Голос можно послушать до скачивания в настройках.': [
      'Choose the Voice-over mode. You can preview a voice in Settings before downloading it.',
      'Виберіть режим «Озвучення». Голос можна послухати в налаштуваннях до завантаження.',
    ],
    'Разработано Agendojo': ['Made by Agendojo', 'Розроблено Agendojo'],
    'До скачивания звучит короткая запись на обычной скорости.': [
      'Before the download you hear a short recording at normal speed.',
      'До завантаження звучить короткий запис на звичайній швидкості.',
    ],
    'Откройте видео и нажмите значок DubDojo рядом с адресной строкой.': [
      'Open a video and click the DubDojo icon next to the address bar.',
      'Відкрийте відео й натисніть значок DubDojo поруч з адресним рядком.',
    ],
    'Закрепите значок: нажмите на пазл рядом с адресной строкой, затем на булавку рядом с DubDojo.': [
      'Pin the icon: click the puzzle piece next to the address bar, then the pin next to DubDojo.',
      'Закріпіть значок: натисніть на пазл поруч з адресним рядком, потім на шпильку поруч із DubDojo.',
    ],
    Инструкция: ['Guide', 'Інструкція'],
    'Как запустить перевод и слушать его без пауз.': [
      'How to start and how to listen without pauses.',
      'Як запустити переклад і слухати його без пауз.',
    ],
    'Смотрите видео на своём языке': ['Watch videos in your language', 'Дивіться відео своєю мовою'],
    'DubDojo переведёт субтитры и прочитает перевод вслух. Бесплатно и без регистрации.': [
      'DubDojo translates the captions and reads them aloud. Free, no account needed.',
      'DubDojo перекладе субтитри й прочитає переклад уголос. Безкоштовно й без реєстрації.',
    ],
    'Открыть DubDojo': ['Open DubDojo', 'Відкрити DubDojo'],
    'Работает на YouTube, Udemy и Coursera.': [
      'Works on YouTube, Udemy and Coursera.',
      'Працює на YouTube, Udemy та Coursera.',
    ],
    'Панель открыта. Теперь откройте видео и нажмите значок DubDojo рядом с адресной строкой.': [
      'The panel is open. Now open a video and click the DubDojo icon next to the address bar.',
      'Панель відкрито. Тепер відкрийте відео й натисніть значок DubDojo поруч з адресним рядком.',
    ],
    'Перейти на YouTube': ['Go to YouTube', 'Перейти на YouTube'],
    'Не видите значок? Нажмите на пазл рядом с адресной строкой и закрепите DubDojo.': [
      'Can’t see the icon? Click the puzzle piece next to the address bar and pin DubDojo.',
      'Не бачите значка? Натисніть на пазл поруч з адресним рядком і закріпіть DubDojo.',
    ],
    'Урок с переведёнными субтитрами, рядом панель DubDojo.': [
      'A lesson with translated captions and the DubDojo panel beside it.',
      'Урок із перекладеними субтитрами, поруч панель DubDojo.',
    ],
    'Нажмите значок DubDojo вверху': ['Click the DubDojo icon at the top', 'Натисніть значок DubDojo вгорі'],
    'Он рядом с адресной строкой. Так Chrome разрешит доступ к этому видео, и перевод начнётся сам.': [
      'It is next to the address bar. This lets Chrome give access to this video, and the translation starts by itself.',
      'Він поруч з адресним рядком. Так Chrome дозволить доступ до цього відео, і переклад почнеться сам.',
    ],
    'Ждём нажатия на значок': ['Waiting for the icon', 'Чекаємо на значок'],
    'Перетащите субтитры за ручку справа. Положение сохранится автоматически.': [
      'Drag the subtitles by the handle on the right. The position is saved automatically.',
      'Перетягніть субтитри за ручку праворуч. Положення збережеться автоматично.',
    ],
    'Кнопка слева на субтитрах открывает их в отдельном окне. Оно остаётся поверх других вкладок и программ.':
      [
        'The button on the left of the subtitles opens them in a separate window. It stays above other tabs and programs.',
        'Кнопка ліворуч на субтитрах відкриває їх в окремому вікні. Воно лишається поверх інших вкладок і програм.',
      ],
    'Открыть субтитры в отдельном окне поверх всех вкладок': [
      'Open the subtitles in a separate window above all tabs',
      'Відкрити субтитри в окремому вікні поверх усіх вкладок',
    ],
    'На YouTube DubDojo сам прочитает расшифровку видео, и голос будет говорить без остановок. Если её нет, видео иногда замедляется или ждёт голос.':
      [
        'On YouTube, DubDojo reads the video transcript by itself, so the voice speaks without pauses. If there is no transcript, the video may slow down or wait for the voice.',
        'На YouTube DubDojo сам прочитає розшифровку відео, і голос говоритиме без зупинок. Якщо її немає, відео іноді сповільнюється або чекає на голос.',
      ],
    'Расшифровка этого видео не найдена, поэтому оно может замедляться и ждать голос.': [
      'No transcript was found for this video, so it may slow down and wait for the voice.',
      'Розшифровку цього відео не знайдено, тому воно може сповільнюватися й чекати на голос.',
    ],
    'Голос читает перевод. Если голос не успевает, видео немного замедляется.': [
      'A voice reads the translation. If the voice falls behind, the video slows down a little.',
      'Голос читає переклад. Якщо голос не встигає, відео трохи сповільнюється.',
    ],
    'Сначала переводится весь текст видео, потом вы смотрите без задержек. Фразы можно сравнить и скачать в SRT.':
      [
        'The whole text of the video is translated first, then you watch without delays. You can compare phrases and download them as SRT.',
        'Спочатку перекладається весь текст відео, потім ви дивитеся без затримок. Фрази можна порівняти й завантажити в SRT.',
      ],
    'Читаем расшифровку видео…': ['Reading the video transcript…', 'Читаємо розшифровку відео…'],
    'Открыто другое видео. Перевод продолжится сам.': [
      'Another video is open. The translation continues by itself.',
      'Відкрито інше відео. Переклад продовжиться сам.',
    ],
    'На YouTube, Udemy и Coursera субтитры включатся сами. На других сайтах включите CC в плеере.': [
      'On YouTube, Udemy and Coursera, captions turn on by themselves. On other sites, turn on CC in the player.',
      'На YouTube, Udemy і Coursera субтитри ввімкнуться самі. На інших сайтах увімкніть CC у плеєрі.',
    ],
    'Откройте видео и нажмите «Начать перевод».': [
      'Open a video and click Start translating.',
      'Відкрийте відео й натисніть «Почати переклад».',
    ],
    'Готовим перевод… {0}%': ['Preparing the translation… {0}%', 'Готуємо переклад… {0}%'],
    'Готовим перевод этого места…': [
      'Preparing the translation for this part…',
      'Готуємо переклад цього місця…',
    ],
    'Голос догоняет видео…': ['The voice is catching up…', 'Голос наздоганяє відео…'],
  };
  const translate = (language, phrase, ...values) => {
    const index = language === 'en' ? 0 : language === 'uk' ? 1 : -1;
    return (phrases[phrase]?.[index] ?? phrase).replace(/\{(\d+)\}/g, (match, i) => values[i] ?? match);
  };
  root.DubDojoLocale = { translate };
})(globalThis);
