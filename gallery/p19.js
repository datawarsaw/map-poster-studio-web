// SPDX-License-Identifier: MIT
// P19 Legendary Railways & Historical Networks: catalog of the 8 verified historical posters.
// Strictly separate from transit/ (automatic GTFS updates) and from P16/P18 presets. Pure module.

export const P19_COLLECTIONS = {
  legendary: 'Legendary Railways',
  'historical-network': 'Historical Networks',
};

export const P19_ERAS = {
  '1840-1899': '1840–1899',
  '1900-1919': '1900–1919',
  '1920-1945': '1920–1945',
  '1946-1979': '1946–1979',
};

export const P19_PRESETS = [
  {
    "id": "warsaw-vienna-1848",
    "collection": "legendary",
    "era": "1840-1899",
    "year": 1848,
    "country": "Poland",
    "mode": "rail",
    "title": "Warsaw–Vienna Railway",
    "subtitle": "Droga Żelazna Warszawsko-Wiedeńska, 1848",
    "file": "history/p19/legendary/warsaw-vienna-1848.json",
    "landscape": false,
    "theme": "atlas",
    "lettering": "didone",
    "verified": "2026-12-31",
    "note": "Full line completed 1 April 1848; Austrian border link opened Oct 1848.",
    "sources": [
      {
        "name": "Wikipedia (pl), Kolej Warszawsko-Wiedeńska",
        "url": "https://pl.wikipedia.org/wiki/Kolej_Warszawsko-Wiede%C5%84ska",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Muzeum Historii Polski (muzhp.pl), Droga Żelazna Warszawsko-Wiedeńska",
        "url": "https://muzhp.pl/",
        "licence": "editorial reference"
      },
      {
        "name": "Natural Earth 1:10m coastlines & borders",
        "url": "https://www.naturalearthdata.com/",
        "licence": "public domain"
      }
    ]
  },
  {
    "id": "riihimaki-petersburg-1870",
    "collection": "legendary",
    "era": "1840-1899",
    "year": 1870,
    "country": "Finland",
    "mode": "rail",
    "title": "Riihimäki–St. Petersburg",
    "subtitle": "Riihimäki–Pietari-rata, 1870",
    "file": "history/p19/legendary/riihimaki-petersburg-1870.json",
    "landscape": true,
    "theme": "atlas",
    "lettering": "didone",
    "verified": "2026-12-31",
    "note": "Official opening 11 September 1870 (broad gauge 1524 mm).",
    "sources": [
      {
        "name": "Wikipedia (en), Riihimäki–Saint Petersburg railway",
        "url": "https://en.wikipedia.org/wiki/Riihim%C3%A4ki%E2%80%93Saint_Petersburg_railway",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (fi), Riihimäki–Pietari-rata (opened 11 September 1870)",
        "url": "https://fi.wikipedia.org/wiki/Riihim%C3%A4ki%E2%80%93Pietari-rata",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), List of Finnish locomotives (VR class A3, Dübs, 1869)",
        "url": "https://en.wikipedia.org/wiki/List_of_Finnish_locomotives",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Natural Earth 1:10m coastlines & borders",
        "url": "https://www.naturalearthdata.com/",
        "licence": "public domain"
      }
    ]
  },
  {
    "id": "train-bleu-1929",
    "collection": "legendary",
    "era": "1920-1945",
    "year": 1929,
    "country": "France",
    "mode": "rail",
    "title": "Le Train Bleu",
    "subtitle": "Calais–Méditerranée Express, 1929",
    "file": "history/p19/legendary/train-bleu-1929.json",
    "landscape": false,
    "theme": "blueprint",
    "lettering": "didone",
    "verified": "2026-12-31",
    "note": "Winter luxury season 1929.",
    "sources": [
      {
        "name": "Wikipedia (en), Le Train Bleu (train)",
        "url": "https://en.wikipedia.org/wiki/Le_Train_Bleu_%28train%29",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Natural Earth 1:10m coastlines & borders",
        "url": "https://www.naturalearthdata.com/",
        "licence": "public domain"
      }
    ]
  },
  {
    "id": "california-zephyr-1949",
    "collection": "legendary",
    "era": "1946-1979",
    "year": 1949,
    "country": "USA",
    "mode": "rail",
    "title": "California Zephyr",
    "subtitle": "Chicago — Oakland, 1949",
    "file": "history/p19/legendary/california-zephyr-1949.json",
    "landscape": true,
    "theme": "ivory",
    "lettering": "grotesk",
    "verified": "2026-12-31",
    "note": "Inaugural run 20 March 1949.",
    "sources": [
      {
        "name": "Wikipedia (en), California Zephyr (1949–1970)",
        "url": "https://en.wikipedia.org/wiki/California_Zephyr_%281949%E2%80%931970%29",
        "licence": "CC BY-SA 4.0"
      }
    ]
  },
  {
    "id": "warsaw-trams-1908",
    "collection": "historical-network",
    "era": "1900-1919",
    "year": 1908,
    "country": "Poland",
    "mode": "tram",
    "title": "Warsaw Electric Trams",
    "subtitle": "First electric network, 1908",
    "file": "history/p19/networks/warsaw-trams-1908.json",
    "landscape": false,
    "theme": "atlas",
    "lettering": "didone",
    "verified": "2026-12-31",
    "note": "7 lines · 1525 mm broad gauge. Schematic reconstruction.",
    "sources": [
      {
        "name": "Trasbus, line histories 1, 2, 3, 4, 7, 9 and 22 (1908)",
        "url": "https://www.trasbus.com/",
        "licence": "historical archive reference"
      },
      {
        "name": "Tramwar, first electric tramway 26 March 1908",
        "url": "https://tramwar.pl/",
        "licence": "editorial reference"
      },
      {
        "name": "Wikipedia (pl), Tramwaje w Warszawie (1525 mm gauge)",
        "url": "https://pl.wikipedia.org/wiki/Tramwaje_w_Warszawie",
        "licence": "CC BY-SA 4.0"
      }
    ]
  },
  {
    "id": "helsinki-trams-1913",
    "collection": "historical-network",
    "era": "1900-1919",
    "year": 1913,
    "country": "Finland",
    "mode": "tram",
    "title": "Helsinki Electric Trams",
    "subtitle": "Pre-number colour system, 1913",
    "file": "history/p19/networks/helsinki-trams-1913.json",
    "landscape": false,
    "theme": "atlas",
    "lettering": "didone",
    "verified": "2026-12-31",
    "note": "4 lines · 1000 mm metre gauge. Schematic reconstruction.",
    "sources": [
      {
        "name": "Suomen Raitiotieseura (raitio.org), line histories of Helsinki tram routes",
        "url": "https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiolinjastohistoriikki/",
        "licence": "historical society reference"
      },
      {
        "name": "Wikipedia (en), History of trams in Helsinki",
        "url": "https://en.wikipedia.org/wiki/History_of_trams_in_Helsinki",
        "licence": "CC BY-SA 4.0"
      }
    ]
  },
  {
    "id": "london-underground-1908",
    "collection": "historical-network",
    "era": "1900-1919",
    "year": 1908,
    "country": "UK",
    "mode": "metro",
    "title": "London Underground",
    "subtitle": "First joint map era, 1908",
    "file": "history/p19/networks/london-underground-1908.json",
    "landscape": true,
    "theme": "ivory",
    "lettering": "grotesk",
    "verified": "2026-12-31",
    "note": "9 lines · 1435 mm standard gauge. Schematic reconstruction.",
    "sources": [
      {
        "name": "Wikipedia (en), London Underground (1908 joint map & lines)",
        "url": "https://en.wikipedia.org/wiki/London_Underground",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), City and South London Railway",
        "url": "https://en.wikipedia.org/wiki/City_and_South_London_Railway",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Great Northern and City Railway",
        "url": "https://en.wikipedia.org/wiki/Great_Northern_and_City_Railway",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Tube map (1908 joint map)",
        "url": "https://en.wikipedia.org/wiki/Tube_map",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Charing Cross, Euston and Hampstead Railway",
        "url": "https://en.wikipedia.org/wiki/Charing_Cross%2C_Euston_and_Hampstead_Railway",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Baker Street and Waterloo Railway",
        "url": "https://en.wikipedia.org/wiki/Baker_Street_and_Waterloo_Railway",
        "licence": "CC BY-SA 4.0"
      }
    ]
  },
  {
    "id": "paris-metro-1910",
    "collection": "historical-network",
    "era": "1900-1919",
    "year": 1910,
    "country": "France",
    "mode": "metro",
    "title": "Paris Métro",
    "subtitle": "First Seine crossing, 1910",
    "file": "history/p19/networks/paris-metro-1910.json",
    "landscape": true,
    "theme": "ivory",
    "lettering": "grotesk",
    "verified": "2026-12-31",
    "note": "6 lines · 1435 mm standard gauge. Schematic reconstruction.",
    "sources": [
      {
        "name": "Wikipedia (en), Paris Métro Line 4 (9 Jan 1910 Seine crossing)",
        "url": "https://en.wikipedia.org/wiki/Paris_M%C3%A9tro_Line_4",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Paris Métro Line 5 & Line 6 (pre-1942 layout)",
        "url": "https://en.wikipedia.org/wiki/Paris_M%C3%A9tro_Line_6",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Paris Métro Line 3 (May 1910 Pereire ext.)",
        "url": "https://en.wikipedia.org/wiki/Paris_M%C3%A9tro_Line_3",
        "licence": "CC BY-SA 4.0"
      },
      {
        "name": "Wikipedia (en), Paris Métro Line 5 (Étoile – Gare du Nord from 1907)",
        "url": "https://en.wikipedia.org/wiki/Paris_M%C3%A9tro_Line_5",
        "licence": "CC BY-SA 4.0"
      }
    ]
  }
];
