/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 */

export const BUNDLED_DEFAULT_CONFIG = {
  "schemaVersion": 2,
  "meta": {
    "name": "OrbTab",
    "description": "Стандартная конфигурация стартовой страницы"
  },
  "settings": {
    "theme": "obsidian-aurora",
    "themeMode": "system",
    "darkThemeId": "obsidian-aurora",
    "lightThemeId": "paper-light",
    "themeRoles": {
      "obsidian-aurora": "dark",
      "nordic-frost": "dark",
      "solarized-ember": "neutral",
      "paper-light": "light"
    },
    "rotationTrigger": "on-open",
    "rotationSource": "generate",
    "rotationIntervalSec": 60,
    "rotationList": [
      "obsidian-aurora",
      "solarized-ember",
      "paper-light"
    ],
    "rotationDarkList": [
      "obsidian-aurora",
      "nordic-frost",
      "solarized-ember"
    ],
    "rotationLightList": [
      "paper-light",
      "solarized-ember"
    ],
    "genTone": "dark",
    "locale": "ru",
    "openInNewTab": false,
    "showClock": true,
    "showSeconds": true,
    "showGreeting": true,
    "showSearch": true,
    "showScratchpad": true,
    "showCalculator": true,
    "workspaceLayout": "cols-3",
    "workspaceDockPosition": "right",
    "controlDockPosition": "right",
    "activeWorkspaceId": "ws-1",
    "searchEngine": "system",
    "customSearchUrl": "https://search.disroot.org/search?q={q}",
    "iconMode": "browser",
    "showIconBackdrop": true,
    "recolorFavicons": false,
    "animations": true,
    "cardTiltEnabled": true,
    "cardTiltStrength": 1.0,
    "cardDensity": "comfortable",
    "columns": "6",
    "glassOpacity": 0.46,
    "glassBlur": 12,
    "gridStyle": "dots",
    "cursorStyle": "orbital-atoms",
    "gridOpacity": 0.2,
    "clickShockMode": "elastic",
    "clickShockStrength": 0.5,
    "typeShockMode": "elastic",
    "typeShockStrength": 0.5,
    "bgImageSource": "none",
    "bgMediaType": "image",
    "bgImageUrl": "",
    "bgImageOpacity": 0.78,
    "bgImageDim": 0.36,
    "bgImageBlur": 0,
    "bgImageFit": "cover",
    "workspaceTitle": "OrbTab",
    "bootOptDeferCanvas": false,
    "bootOptLazyPanes": true,
    "bootOptLowDpr": false,
    "showNebulae": true,
    "showParticles": true,
    "bootOptWallpaperPoster": true
  },
  "customThemes": [],
  "workspaces": [
    {
      "id": "ws-1",
      "name": "Развлечения и быт",
      "showScratchpad": true,
      "showCalculator": true,
      "scratchpad": "",
      "scratchpadCols": 1,
      "scratchpadRows": 1,
      "scratchpadOrder": 998,
      "calcExpression": "",
      "calcAngleMode": "deg",
      "calcHistory": [],
      "calcCols": 1,
      "calcRows": 1,
      "calcOrder": 999,
      "groups": [
        {
          "id": "life-video",
          "title": "Видео и стримы",
          "icon": "play",
          "accent": "#ff4d6d",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "l-yt",
              "title": "YouTube",
              "url": "https://www.youtube.com",
              "subtitle": "Видео и каналы"
            },
            {
              "id": "l-tw",
              "title": "Twitch",
              "url": "https://www.twitch.tv",
              "subtitle": "Прямые эфиры"
            },
            {
              "id": "l-kp",
              "title": "Кинопоиск",
              "url": "https://www.kinopoisk.ru",
              "subtitle": "Фильмы и сериалы"
            },
            {
              "id": "l-rt",
              "title": "RuTube",
              "url": "https://rutube.ru",
              "subtitle": "Видеохостинг"
            }
          ]
        },
        {
          "id": "life-social",
          "title": "Общение и сети",
          "icon": "message",
          "accent": "#38bdf8",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "l-tg",
              "title": "Telegram Web",
              "url": "https://web.telegram.org",
              "subtitle": "Мессенджер"
            },
            {
              "id": "l-vk",
              "title": "ВКонтакте",
              "url": "https://vk.com",
              "subtitle": "Сообщества и сообщения"
            },
            {
              "id": "l-dc",
              "title": "Discord",
              "url": "https://discord.com/app",
              "subtitle": "Голосовые комнаты"
            },
            {
              "id": "l-rd",
              "title": "Reddit",
              "url": "https://www.reddit.com",
              "subtitle": "Обсуждения"
            }
          ]
        },
        {
          "id": "life-music",
          "title": "Музыка и книги",
          "icon": "music",
          "accent": "#34d399",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "l-ym",
              "title": "Яндекс Музыка",
              "url": "https://music.yandex.ru",
              "subtitle": "Плейлисты и подкасты"
            },
            {
              "id": "l-sp",
              "title": "Spotify",
              "url": "https://open.spotify.com",
              "subtitle": "Музыкальный сервис"
            },
            {
              "id": "l-sc",
              "title": "SoundCloud",
              "url": "https://soundcloud.com",
              "subtitle": "Инди и миксы"
            },
            {
              "id": "l-lt",
              "title": "ЛитРес",
              "url": "https://www.litres.ru",
              "subtitle": "Электронные книги"
            }
          ]
        },
        {
          "id": "life-shop",
          "title": "Покупки и быт",
          "icon": "shopping",
          "accent": "#f59e0b",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "l-oz",
              "title": "Ozon",
              "url": "https://www.ozon.ru",
              "subtitle": "Маркетплейс"
            },
            {
              "id": "l-wb",
              "title": "Wildberries",
              "url": "https://www.wildberries.ru",
              "subtitle": "Маркетплейс"
            },
            {
              "id": "l-ymk",
              "title": "Яндекс Маркет",
              "url": "https://market.yandex.ru",
              "subtitle": "Сравнение цен"
            },
            {
              "id": "l-av",
              "title": "Авито",
              "url": "https://www.avito.ru",
              "subtitle": "Объявления"
            }
          ]
        },
        {
          "id": "life-mail",
          "title": "Почта и облако",
          "icon": "mail",
          "accent": "#a78bfa",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "l-gm",
              "title": "Gmail",
              "url": "https://mail.google.com",
              "subtitle": "Почта Google"
            },
            {
              "id": "l-yp",
              "title": "Яндекс Почта",
              "url": "https://mail.yandex.ru",
              "subtitle": "Личная почта"
            },
            {
              "id": "l-pm",
              "title": "Proton Mail",
              "url": "https://mail.proton.me",
              "subtitle": "Приватная почта"
            },
            {
              "id": "l-yd",
              "title": "Яндекс Диск",
              "url": "https://disk.yandex.ru",
              "subtitle": "Файлы в облаке"
            }
          ]
        }
      ]
    },
    {
      "id": "ws-2",
      "name": "Работа и новости",
      "showScratchpad": true,
      "showCalculator": true,
      "scratchpad": "",
      "scratchpadCols": 1,
      "scratchpadRows": 1,
      "scratchpadOrder": 998,
      "calcExpression": "",
      "calcAngleMode": "deg",
      "calcHistory": [],
      "calcCols": 1,
      "calcRows": 1,
      "calcOrder": 999,
      "groups": [
        {
          "id": "work-news",
          "title": "Новости и знания",
          "icon": "globe",
          "accent": "#38bdf8",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "w-habr",
              "title": "Хабр",
              "url": "https://habr.com",
              "subtitle": "IT, технологии и статьи"
            },
            {
              "id": "w-rbc",
              "title": "РБК",
              "url": "https://www.rbc.ru",
              "subtitle": "Главные новости и экономика"
            },
            {
              "id": "w-lenta",
              "title": "Лента.ру",
              "url": "https://lenta.ru",
              "subtitle": "Лента событий"
            },
            {
              "id": "w-wiki",
              "title": "Википедия",
              "url": "https://ru.wikipedia.org",
              "subtitle": "Свободная энциклопедия"
            }
          ]
        },
        {
          "id": "work-ai",
          "title": "ИИ и переводчики",
          "icon": "sparkles",
          "accent": "#a78bfa",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "w-ds",
              "title": "DeepSeek",
              "url": "https://chat.deepseek.com",
              "subtitle": "Нейросеть и код"
            },
            {
              "id": "w-gpt",
              "title": "ChatGPT",
              "url": "https://chatgpt.com",
              "subtitle": "Ассистент OpenAI"
            },
            {
              "id": "w-dl",
              "title": "DeepL",
              "url": "https://www.deepl.com/translator",
              "subtitle": "Точный переводчик"
            },
            {
              "id": "w-gt",
              "title": "Google Переводчик",
              "url": "https://translate.google.com",
              "subtitle": "Быстрый перевод"
            }
          ]
        },
        {
          "id": "work-tools",
          "title": "Проекты и документы",
          "icon": "terminal",
          "accent": "#34d399",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "w-gh",
              "title": "GitHub",
              "url": "https://github.com",
              "subtitle": "Репозитории и код"
            },
            {
              "id": "w-docs",
              "title": "Google Документы",
              "url": "https://docs.google.com",
              "subtitle": "Тексты и таблицы"
            },
            {
              "id": "w-nt",
              "title": "Notion",
              "url": "https://www.notion.so",
              "subtitle": "База знаний и задачи"
            },
            {
              "id": "w-tr",
              "title": "Trello",
              "url": "https://trello.com",
              "subtitle": "Канбан-доски"
            }
          ]
        },
        {
          "id": "work-geo",
          "title": "Карты и поездки",
          "icon": "compass",
          "accent": "#f59e0b",
          "spanCols": 1,
          "spanRows": 1,
          "links": [
            {
              "id": "w-ymap",
              "title": "Яндекс Карты",
              "url": "https://yandex.ru/maps",
              "subtitle": "Маршруты и пробки"
            },
            {
              "id": "w-2gis",
              "title": "2ГИС",
              "url": "https://2gis.ru",
              "subtitle": "Справочник города"
            },
            {
              "id": "w-wth",
              "title": "Яндекс Погода",
              "url": "https://yandex.ru/pogoda",
              "subtitle": "Прогноз на неделю"
            },
            {
              "id": "w-avia",
              "title": "Aviasales",
              "url": "https://www.aviasales.ru",
              "subtitle": "Билеты и поездки"
            }
          ]
        }
      ]
    }
  ]
};
