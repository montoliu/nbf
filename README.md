# NBF Castelló · Partidos y estadísticas

Web: **https://montoliu.github.io/nbf/**

Calendarios, resultados y estadísticas de los equipos del NBF Castelló en la
temporada 2026/27, con datos oficiales de la FBCV.

## Cómo se actualiza

GitHub Actions ([.github/workflows/update.yml](.github/workflows/update.yml))
ejecuta `scripts/update.py`, que descarga los datos de la FBCV y genera
`site/data.json`. Después publica la carpeta `site/` en GitHub Pages.

- Lunes a viernes: una vez al día, hacia las 22:00.
- Sábados y domingos: cada hora, de 8:00 a 23:00 aprox.
- Respaldo diario hacia las 6:00, por si alguna ejecución no se ha lanzado.
- Al hacer push a `main` y a mano, desde *Actions → Actualizar datos y publicar → Run workflow*.

Los horarios de GitHub van en hora UTC: en horario de verano todo se ejecuta
una hora más tarde. Además, GitHub puede retrasar o saltarse alguna ejecución
programada; si hace falta, se lanza a mano. La página abierta vuelve a leer
`data.json` cada 5 minutos, así que no hace falta recargarla.

Si la FBCV falla parcialmente, se publican los datos que sí se han descargado y
la web muestra las incidencias. Si falla por completo, se conserva lo publicado
y la ejecución aparece en rojo en *Actions*; GitHub te avisa por correo.

## Añadir o cambiar competiciones

Editar `competiciones.txt` (directamente en github.com sirve) con una línea
por competición:

```text
Nombre de competición, NOMBRE EXACTO DEL EQUIPO, https://www.fbcv.es/competiciones/competicion?id=...&cat=...
```

Al guardar el cambio en `main` se ejecuta la actualización y se publica.

## Desarrollo local

```sh
python3 scripts/update.py
python3 -m http.server 8080 --directory site
python3 -m unittest discover -s tests -p 'test_*.py'
node --test tests/core.test.mjs
```
