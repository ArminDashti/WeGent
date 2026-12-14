# Wegent — AI (LLM) vs Deterministic Consensus Comparison

- Cities compared: 18 (LLM applied in 18)
- Avg time per city: deterministic 8.1s vs with-AI 17.9s
- Current weather code agreement: 18/18
- Daily code agreement: 75/126 exact WMO code
- Confidence: {'high': 1, 'medium': 17, 'low': 0, 'null': 0}

## Current conditions: deterministic -> AI

| City | Temp C | Feels | Humidity % | Wind km/h | Wind dir | Pressure | Vis km | UV | Code |
|---|---|---|---|---|---|---|---|---|---|
| tehran | 8.3 -> 8.4 | 4.8 -> 4.3 | 19.9 -> 20.0 | 17.1 -> 14.0 | 260.3 -> 265.0 | 1020.3 -> 1020.4 | 10.0 -> 10.0 | 2.1 -> 1.4 | 0 -> 0 (Clear) |
| mashhad | 5.8 -> 6.1 | 4.2 -> 3.5 | 52.8 -> 55.0 | 7.4 -> 7.4 | 36.3 -> 45.0 | 1022.5 -> 1022.3 | 10.0 -> 10.0 | 1.3 -> 0.8 | 2 -> 2 (Partly cloudy) |
| isfahan | 9.6 -> 9.6 | 6.8 -> 5.3 | 13.2 -> 15.0 | 5.4 -> 5.4 | 106.6 -> 110.0 | 1020.0 -> 1020.0 | 10.0 -> 10.0 | 3.2 -> 3.0 | 0 -> 0 (Clear) |
| shiraz | 11.6 -> 11.4 | 9.4 -> 8.0 | 22.8 -> 24.0 | 3.6 -> 4.0 | 77.4 -> 140.0 | 1019.5 -> 1019.5 | 10.0 -> 10.0 | 2.6 -> 1.7 | 0 -> 0 (Clear) |
| tabriz | 2.1 -> 2.7 | -2.4 -> -2.4 | 46.5 -> 44.0 | 13.9 -> 15.9 | 269.2 -> 270.0 | 1022.8 -> 1022.8 | 10.0 -> 10.0 | 2.1 -> 1.4 | 3 -> 3 (Overcast) |
| ahvaz | 16.6 -> 16.6 | 14.6 -> 13.5 | 30.4 -> 30.0 | 12.6 -> 12.5 | 318.3 -> 315.0 | 1023.0 -> 1023.0 | 10.0 -> 10.0 | 2.6 -> 2.0 | 0 -> 0 (Clear) |
| karaj | 6.8 -> 6.8 | 4.1 -> 3.9 | 31.0 -> 31.0 | 13.7 -> 13.7 | 313.1 -> 313.0 | 1021.2 -> 1021.2 | 10.0 -> 10.0 | 2.1 -> 1.5 | 0 -> 0 (Clear) |
| qom | 10.2 -> 10.2 | 8.1 -> 7.4 | 26.9 -> 27.0 | 6.5 -> 6.5 | 101.3 -> 101.0 | 1021.0 -> 1021.0 | 17.1 -> 24.1 | 2.1 -> 1.4 | 0 -> 0 (Clear) |
| kermanshah | 4.1 -> 5.0 | 2.1 -> 1.5 | 48.8 -> 50.0 | 7.7 -> 9.5 | 291.1 -> 310.0 | 1025.0 -> 1025.0 | 10.0 -> 10.5 | 2.3 -> 1.8 | 0 -> 0 (Clear) |
| rasht | 13.9 -> 14.1 | 12.4 -> 12.4 | 40.6 -> 39.0 | 4.3 -> 4.3 | 12.2 -> 352.0 | 1018.0 -> 1018.0 | 10.0 -> 10.0 | 1.8 -> 1.3 | 3 -> 3 (Overcast) |
| zahedan | 12.1 -> 12.1 | 9.6 -> 8.0 | 28.8 -> 29.0 | 14.3 -> 14.4 | 35.2 -> 35.0 | 1019.5 -> 1019.5 | 10.0 -> 10.0 | 1.7 -> 1.3 | 1 -> 1 (Mainly clear) |
| yazd | 12.9 -> 13.0 | 10.1 -> 9.5 | 11.9 -> 12.0 | 6.8 -> 6.5 | 103.5 -> 105.0 | 1019.6 -> 1019.6 | 10.0 -> 10.0 | 2.8 -> 2.0 | 0 -> 0 (Clear) |
| kerman | 10.6 -> 10.8 | 9.0 -> 8.0 | 17.9 -> 16.0 | 6.3 -> 6.6 | 281.1 -> 270.0 | 1019.2 -> 1019.2 | 12.0 -> 12.0 | 1.7 -> 1.0 | 0 -> 0 (Clear) |
| urmia | 2.9 -> 3.0 | -0.1 -> -0.3 | 43.6 -> 45.0 | 9.5 -> 9.5 | 150.0 -> 150.0 | 1022.9 -> 1022.8 | 12.0 -> 12.0 | 0.8 -> 0.6 | 3 -> 3 (Overcast) |
| bandar-abbas | 23.9 -> 23.7 | 23.3 -> 23.0 | 23.3 -> 23.0 | 8.2 -> 7.6 | 194.6 -> 210.0 | 1016.4 -> 1016.8 | 10.0 -> 10.8 | 0.8 -> 0.8 | 3 -> 3 (Overcast) |
| bushehr | 17.2 -> 17.4 | 15.6 -> 15.0 | 41.1 -> 43.0 | 25.4 -> 26.5 | 330.7 -> 331.0 | 1021.4 -> 1021.5 | 10.7 -> 11.5 | 1.0 -> 1.0 | 1 -> 1 (Mainly clear) |
| arak | 6.7 -> 6.7 | 3.9 -> 3.0 | 20.3 -> 24.0 | 7.0 -> 7.0 | 284.2 -> 280.0 | 1020.0 -> 1020.0 | 16.7 -> 20.0 | 2.0 -> 1.0 | 0 -> 0 (Clear) |
| hamadan | 4.0 -> 4.5 | 0.6 -> 0.8 | 34.2 -> 34.0 | 11.2 -> 12.0 | 263.2 -> 280.0 | 1022.0 -> 1022.0 | 10.5 -> 10.5 | 1.5 -> 1.0 | 0 -> 0 (Clear) |

## Daily forecast differences (only days with any difference)

| City | Date | temp_max det -> AI | temp_min det -> AI | precip det -> AI | prob% det -> AI | code det -> AI |
|---|---|---|---|---|---|---|
| tehran | 2026-12-12 | 10.9 -> 11.0 | 1.3 -> 1.3 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| tehran | 2026-12-13 | 8.7 -> 9.0 | -0.7 -> 0.2 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 2 (cloudy) |
| tehran | 2026-12-14 | 8.7 -> 10.6 | 0.5 -> 0.5 | 0.0 -> 0.0 | 12 -> 12 | 2 (cloudy) -> 2 (cloudy) |
| tehran | 2026-12-15 | 8.0 -> 9.2 | 0.2 -> 0.6 | 0.3 -> 0.4 | 34 -> 34 | 0 (clear) -> 0 (clear) |
| tehran | 2026-12-16 | 8.2 -> 10.3 | 0.5 -> 0.6 | 0.0 -> 0.0 | 10 -> 10 | 2 (cloudy) -> 2 (cloudy) |
| tehran | 2026-12-17 | 5.3 -> 8.9 | -0.3 -> -0.3 | 2.8 -> 6.3 | 74 -> 77 | 63 (rain) -> 63 (rain) |
| mashhad | 2026-12-11 | 6.0 -> 6.3 | -0.9 -> -1.1 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| mashhad | 2026-12-12 | 9.7 -> 9.7 | -1.0 -> -1.2 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| mashhad | 2026-12-13 | 4.3 -> 5.3 | -1.6 -> -1.3 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| mashhad | 2026-12-14 | 10.5 -> 10.5 | -1.2 -> -0.3 | 0.0 -> 0.0 | 1 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| mashhad | 2026-12-15 | 10.3 -> 10.3 | 0.5 -> 0.5 | 0.0 -> 0.0 | 15 -> 15 | 0 (clear) -> 3 (cloudy) |
| mashhad | 2026-12-17 | 9.6 -> 10.1 | 0.1 -> 0.1 | 0.4 -> 0.4 | 23 -> 23 | 0 (clear) -> 2 (cloudy) |
| isfahan | 2026-12-12 | 11.3 -> 11.3 | -1.3 -> -1.3 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| shiraz | 2026-12-12 | 13.6 -> 13.6 | 1.4 -> 1.0 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 2 (cloudy) |
| shiraz | 2026-12-13 | 14.8 -> 15.0 | 3.3 -> 3.0 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 2 (cloudy) |
| shiraz | 2026-12-14 | 13.8 -> 13.8 | 6.1 -> 5.5 | 1.1 -> 1.1 | 35 -> 35 | 2 (cloudy) -> 61 (rain) |
| shiraz | 2026-12-15 | 14.1 -> 14.1 | 4.8 -> 4.8 | 0.1 -> 0.1 | 20 -> 20 | 0 (clear) -> 3 (cloudy) |
| shiraz | 2026-12-16 | 14.1 -> 14.5 | 3.2 -> 3.2 | 0.0 -> 0.0 | 2 -> 2 | 2 (cloudy) -> 2 (cloudy) |
| shiraz | 2026-12-17 | 15.2 -> 15.2 | 6.0 -> 6.0 | 1.0 -> 1.0 | 46 -> 46 | 63 (rain) -> 61 (rain) |
| tabriz | 2026-12-11 | 2.2 -> 3.8 | -4.2 -> -4.2 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| tabriz | 2026-12-12 | 3.8 -> 3.9 | -2.7 -> -2.7 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| tabriz | 2026-12-13 | 5.4 -> 5.6 | -1.7 -> -1.7 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| tabriz | 2026-12-14 | 5.5 -> 5.5 | -1.9 -> -1.9 | 0.0 -> 0.0 | 3 -> 3 | 2 (cloudy) -> 3 (cloudy) |
| tabriz | 2026-12-15 | 5.8 -> 5.8 | -1.9 -> -1.9 | 0.0 -> 0.0 | 7 -> 7 | 0 (clear) -> 2 (cloudy) |
| tabriz | 2026-12-16 | 5.7 -> 5.7 | -1.6 -> -1.6 | 0.0 -> 0.0 | 9 -> 9 | 2 (cloudy) -> 3 (cloudy) |
| tabriz | 2026-12-17 | 1.1 -> 1.5 | -1.7 -> -0.5 | 2.5 -> 3.2 | 55 -> 55 | 73 (snow) -> 73 (snow) |
| ahvaz | 2026-12-11 | 16.4 -> 16.6 | 7.8 -> 7.8 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| ahvaz | 2026-12-12 | 16.9 -> 17.0 | 7.0 -> 7.0 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 2 (cloudy) |
| ahvaz | 2026-12-13 | 15.9 -> 16.0 | 8.9 -> 8.9 | 0.2 -> 0.2 | 26 -> 26 | 2 (cloudy) -> 2 (cloudy) |
| ahvaz | 2026-12-14 | 18.5 -> 18.5 | 11.6 -> 11.3 | 0.3 -> 0.3 | 28 -> 28 | 2 (cloudy) -> 2 (cloudy) |
| ahvaz | 2026-12-17 | 20.5 -> 20.5 | 13.7 -> 13.0 | 2.2 -> 2.2 | 54 -> 54 | 2 (cloudy) -> 2 (cloudy) |
| karaj | 2026-12-11 | 6.8 -> 6.8 | 0.0 -> -0.8 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| karaj | 2026-12-13 | 7.4 -> 8.5 | 1.0 -> 1.0 | 0.0 -> 0.0 | 3 -> 3 | 2 (cloudy) -> 3 (cloudy) |
| karaj | 2026-12-14 | 8.3 -> 9.7 | 2.9 -> 2.9 | 0.0 -> 0.0 | 18 -> 18 | 2 (cloudy) -> 3 (cloudy) |
| karaj | 2026-12-15 | 7.6 -> 8.8 | -0.9 -> -0.9 | 0.9 -> 0.9 | 43 -> 43 | 2 (cloudy) -> 2 (cloudy) |
| karaj | 2026-12-16 | 8.2 -> 9.2 | 0.3 -> 0.3 | 0.0 -> 0.0 | 14 -> 14 | 0 (clear) -> 3 (cloudy) |
| qom | 2026-12-11 | 10.2 -> 10.4 | 3.1 -> 2.7 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| kermanshah | 2026-12-11 | 4.3 -> 5.3 | -2.5 -> -2.9 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| kermanshah | 2026-12-12 | 7.8 -> 7.8 | -2.3 -> -2.3 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| kermanshah | 2026-12-13 | 7.3 -> 7.6 | -0.3 -> -0.3 | 0.2 -> 0.2 | 28 -> 24 | 2 (cloudy) -> 2 (cloudy) |
| kermanshah | 2026-12-14 | 8.2 -> 8.9 | 1.6 -> 1.6 | 0.9 -> 1.9 | 58 -> 57 | 63 (rain) -> 61 (rain) |
| kermanshah | 2026-12-15 | 8.4 -> 8.9 | -0.2 -> 0.1 | 1.5 -> 0.4 | 48 -> 37 | 2 (cloudy) -> 3 (cloudy) |
| kermanshah | 2026-12-16 | 10.7 -> 10.9 | -0.3 -> -0.3 | 0.0 -> 0.0 | 34 -> 37 | 0 (clear) -> 3 (cloudy) |
| kermanshah | 2026-12-17 | 6.3 -> 6.8 | 1.1 -> 1.4 | 4.2 -> 2.0 | 72 -> 75 | 63 (rain) -> 61 (rain) |
| rasht | 2026-12-11 | 13.7 -> 14.0 | 4.5 -> 1.8 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| rasht | 2026-12-12 | 12.1 -> 12.2 | 3.0 -> 2.5 | 0.0 -> 0.0 | 2 -> 2 | 2 (cloudy) -> 3 (cloudy) |
| rasht | 2026-12-13 | 12.9 -> 12.8 | 4.7 -> 4.7 | 0.0 -> 0.0 | 0 -> 0 | 45 (fog) -> 45 (fog) |
| rasht | 2026-12-14 | 13.9 -> 14.0 | 6.0 -> 5.5 | 0.4 -> 0.3 | 28 -> 23 | 2 (cloudy) -> 51 (drizzle) |
| rasht | 2026-12-15 | 13.6 -> 13.6 | 9.8 -> 9.7 | 0.1 -> 0.1 | 46 -> 46 | 2 (cloudy) -> 3 (cloudy) |
| rasht | 2026-12-16 | 14.0 -> 14.0 | 7.8 -> 7.7 | 0.0 -> 0.0 | 12 -> 8 | 2 (cloudy) -> 3 (cloudy) |
| rasht | 2026-12-17 | 11.0 -> 10.1 | 7.7 -> 6.5 | 7.4 -> 7.4 | 80 -> 81 | 63 (rain) -> 63 (rain) |
| zahedan | 2026-12-11 | 12.6 -> 12.6 | 4.6 -> 4.6 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| zahedan | 2026-12-12 | 14.9 -> 15.0 | 2.4 -> 2.4 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| zahedan | 2026-12-13 | 14.3 -> 14.3 | 2.5 -> 2.5 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| zahedan | 2026-12-15 | 17.4 -> 17.4 | 5.4 -> 5.4 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| zahedan | 2026-12-16 | 14.1 -> 14.1 | 2.9 -> 2.9 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| zahedan | 2026-12-17 | 17.7 -> 17.7 | 4.0 -> 4.0 | 0.0 -> 0.0 | 1 -> 1 | 0 (clear) -> 1 (clear) |
| yazd | 2026-12-11 | 12.9 -> 13.0 | 2.7 -> 2.7 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| yazd | 2026-12-12 | 15.0 -> 15.0 | 1.8 -> 1.8 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| yazd | 2026-12-16 | 15.8 -> 15.8 | 2.6 -> 2.6 | 0.0 -> 0.0 | 1 -> 1 | 0 (clear) -> 2 (cloudy) |
| kerman | 2026-12-11 | 10.5 -> 10.6 | 1.9 -> 1.5 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| kerman | 2026-12-12 | 12.5 -> 12.5 | 0.8 -> 0.7 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| kerman | 2026-12-15 | 15.1 -> 15.1 | 5.7 -> 5.6 | 0.3 -> 0.3 | 13 -> 13 | 0 (clear) -> 0 (clear) |
| kerman | 2026-12-16 | 12.7 -> 12.7 | 2.3 -> 2.2 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| urmia | 2026-12-11 | 3.1 -> 3.4 | -5.4 -> -5.4 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| urmia | 2026-12-12 | 7.1 -> 7.1 | -3.3 -> -2.6 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| urmia | 2026-12-13 | 5.8 -> 6.3 | -2.6 -> -1.0 | 0.0 -> 0.0 | 2 -> 2 | 2 (cloudy) -> 3 (cloudy) |
| urmia | 2026-12-14 | 6.1 -> 6.2 | -3.1 -> -1.5 | 0.0 -> 0.0 | 2 -> 2 | 2 (cloudy) -> 3 (cloudy) |
| urmia | 2026-12-15 | 5.2 -> 5.7 | -3.0 -> -1.0 | 0.0 -> 0.0 | 2 -> 2 | 2 (cloudy) -> 3 (cloudy) |
| urmia | 2026-12-16 | 4.3 -> 4.6 | -2.6 -> -1.5 | 0.0 -> 0.0 | 15 -> 10 | 2 (cloudy) -> 3 (cloudy) |
| urmia | 2026-12-17 | 0.8 -> 1.5 | -0.9 -> -0.5 | 3.8 -> 3.8 | 58 -> 58 | 73 (snow) -> 73 (snow) |
| bandar-abbas | 2026-12-11 | 23.7 -> 23.9 | 15.0 -> 14.0 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 3 (cloudy) |
| bandar-abbas | 2026-12-12 | 24.9 -> 25.0 | 14.5 -> 14.5 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| bandar-abbas | 2026-12-13 | 26.8 -> 26.8 | 15.1 -> 15.1 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 1 (clear) |
| bandar-abbas | 2026-12-14 | 25.0 -> 25.6 | 15.7 -> 15.9 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| bandar-abbas | 2026-12-15 | 25.7 -> 25.7 | 15.8 -> 16.0 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| bushehr | 2026-12-11 | 17.3 -> 17.5 | 11.7 -> 10.0 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| bushehr | 2026-12-12 | 18.1 -> 18.1 | 13.5 -> 13.0 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 3 (cloudy) |
| bushehr | 2026-12-13 | 19.5 -> 19.5 | 13.5 -> 13.0 | 0.0 -> 0.0 | 0 -> 0 | 2 (cloudy) -> 2 (cloudy) |
| bushehr | 2026-12-14 | 21.5 -> 21.5 | 15.4 -> 14.5 | 0.6 -> 0.6 | 18 -> 18 | 2 (cloudy) -> 2 (cloudy) |
| bushehr | 2026-12-15 | 21.9 -> 22.0 | 16.7 -> 16.7 | 0.0 -> 0.0 | 4 -> 4 | 0 (clear) -> 2 (cloudy) |
| bushehr | 2026-12-17 | 24.1 -> 24.1 | 20.1 -> 20.0 | 0.9 -> 0.9 | 44 -> 44 | 2 (cloudy) -> 2 (cloudy) |
| arak | 2026-12-11 | 6.6 -> 6.6 | -2.5 -> -2.8 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| arak | 2026-12-12 | 8.9 -> 8.9 | -2.5 -> -2.5 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 2 (cloudy) |
| hamadan | 2026-12-11 | 3.5 -> 4.6 | -4.8 -> -4.8 | 0.0 -> 0.0 | 0 -> 0 | 0 (clear) -> 0 (clear) |
| hamadan | 2026-12-13 | 6.8 -> 7.0 | -1.1 -> -0.7 | 0.3 -> 0.3 | 16 -> 16 | 2 (cloudy) -> 2 (cloudy) |
| hamadan | 2026-12-15 | 4.1 -> 4.1 | -1.8 -> -1.5 | 1.8 -> 1.8 | 48 -> 48 | 0 (clear) -> 0 (clear) |
| hamadan | 2026-12-17 | 2.6 -> 3.2 | -0.4 -> -0.4 | 2.9 -> 2.9 | 69 -> 69 | 73 (snow) -> 73 (snow) |

88 of 126 city-days differ in some field; the rest are identical.

## LLM reasoning per city

- **tehran** (medium): Discounted 7timer (far too cold) and stale NASA-POWER reference, and trimmed GFS's warm minimums; blended the agreeing open-meteo/ECMWF/ICON/OpenWeatherMap/MET Norway/wttr values, keeping the deterministic consensus as the anchor. Rain on the 17th is supported by most models, though ECMWF's 20mm total was treated as an outlier.
- **mashhad** (medium): Weighted the agreeing open-meteo/icon, visualcrossing, wttr and met-norway clusters for temperature and wind; discounted the stale nasa-power reference (low pressure, old timestamp) and the divergent gfs humidity/uv. Precipitation kept near zero except a slight chance on the 17th where open-meteo/icon show light rain.
- **isfahan** (medium): Current conditions are tightly clustered among the reliable models (open-meteo, ECMWF, GFS, ICON, wttr, met-norway) around 9-10C and clear skies, so I used the consensus; NASA-POWER was discounted as stale reanalysis and visualcrossing's extreme min was an outlier. Daily values follow the trimmed consensus, with the ECMWF snow/drizzle outlier on 12-15 down-weighted in favor of the majority clear/drizzle signal.
- **shiraz** (medium): Weighted the agreeing open-meteo/ECMWF/ICON and met-norway members most, discounted the stale nasa-power reference and the divergent GFS warm minimums, and kept values within the provider ranges for each date.
- **tabriz** (medium): Weighted the agreeing open-meteo/ECMWF/ICON/OpenWeatherMap/MET Norway cluster and discounted the cold 7timer and stale NASA-POWER outliers; 7timer's flat -1C values and NASA's 3-day-old reanalysis were down-weighted. Snow on 12-17 is supported by most models, though GFS suggests drizzle instead, lowering confidence.
- **ahvaz** (medium): Current conditions are tightly clustered around 16-18C, clear, ~1023 hPa, so I used the consensus; wttr's storm group and nasa-power's stale reanalysis were discounted. Daily values follow the multi-model trimmed mean, keeping the wetter 12-17 signal from open-meteo/ECMWF while trimming GFS's warm minimums and the outlier rain codes.
- **karaj** (medium): Weighted the agreeing open-meteo/ECMWF/ICON/OpenWeatherMap/MET Norway cluster most heavily, discounted the stale NASA-POWER reanalysis and the low-resolution 7timer, and kept values inside the provider ranges while moderating GFS's warm outliers.
- **qom** (medium): Most providers agree on clear, dry, mild conditions; I discounted the stale NASA-POWER reference and the ECMWF snow outlier, and trimmed the warm GFS/ICON maxima toward the multi-model consensus.
- **kermanshah** (medium): Weighted the agreeing open-meteo/ECMWF/GFS/ICON and met-norway members most, discounted the stale NASA-POWER reanalysis and the sparse openweathermap/7timer/visualcrossing reports, and trimmed GFS's extreme precipitation outliers on 12-15/12-17.
- **rasht** (medium): Current conditions cluster tightly around 13-15C with cloudy skies; I favored the multi-model open-meteo/ECMWF agreement and discounted the stale NASA-POWER reanalysis and the clear-sky outliers. For daily, I kept values within provider ranges, using the deterministic trimmed mean where models agreed and moderating the extreme 33mm rain outlier on the 17th toward the consensus.
- **zahedan** (high): All active providers agree on dry, mostly clear conditions; I discounted the stale NASA-POWER reanalysis (wrong pressure/humidity, historical dates) and the low-bias 7timer/wttr temps, keeping values within the provider ranges and near the trimmed consensus.
- **yazd** (medium): Current conditions are tightly clustered among the high-resolution models (open-meteo, ECMWF, GFS, ICON, OpenWeatherMap, MET Norway, wttr), so I used the trimmed consensus and discounted the stale NASA POWER reanalysis and the low-bias 7timer. Daily values follow the multi-model trimmed mean, with the GFS/ECMWF warm minima and the ICON/ECMWF outlier cold minima trimmed; the 2026-12-17 warm outlier from open-meteo/ICON was capped toward the GFS/MET Norway range.
- **kerman** (medium): Most providers cluster tightly on clear, dry, cold-morning conditions; GFS ran warm on minima and ECMWF/7timer were minor outliers, while stale NASA-POWER was discounted. Kept values within the provider envelope and favored the multi-model agreement.
- **urmia** (medium): Current conditions and most days cluster tightly among the high-resolution models (open-meteo/icon/ecmwf, met-norway, wttr), so I used those and discounted the stale NASA-POWER reanalysis and 7timer's cold bias; the 17th is uncertain, with ECMWF showing heavy snow (20.9mm) versus lighter amounts elsewhere, so I kept a moderate snow value within the reported range.
- **bandar-abbas** (medium): Weighted the agreeing ECMWF/ICON/Open-Meteo and OpenWeatherMap/Tomorrow/Met-Norway clusters for temperature and dry conditions, while discounting the stale NASA-POWER reanalysis and the low-biased 7timer; GFS ran warm on minima and was down-weighted. Current conditions favor the cloudy consensus with humidity near 23% and light westerly winds.
- **bushehr** (medium): Current conditions cluster tightly around 17C, light NW winds and ~1021 hPa, so I used the multi-model mean and discounted the stale NASA-POWER reanalysis and the low-wind Tomorrow outlier. Daily values follow the trimmed consensus, keeping the colder ECMWF/GFS minima in check and treating the single-model rain signal on the 17th as low-confidence.
- **arak** (medium): Current conditions cluster tightly around 6-7.5C and clear skies, so I used the consensus and discounted the stale NASA-POWER reanalysis (Dec 8, low pressure) and the outlier humidity/UV values. Daily values follow the trimmed consensus; the GFS snow and ECMWF drizzle outliers for Dec 15-17 were down-weighted in favor of the majority clear/cloudy/rain signal.
- **hamadan** (medium): Weighted the tightly clustered open-meteo/ECMWF/GFS/ICON and surface networks for current conditions, discounting the stale NASA-POWER reanalysis and the low-bias 7timer; daily values follow the multi-model consensus, trimming the divergent Tomorrow.io precipitation outliers and the sparse Visual Crossing/wttr rows.
