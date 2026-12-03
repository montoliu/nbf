# NBF Castelló · Partidos y estadísticas

Web: **https://montoliu.github.io/nbf/**

Calendarios, resultados y estadísticas de los equipos del NBF Castelló en la
temporada 2026/27, con datos oficiales de la FBCV.

## Cómo se actualiza

GitHub Actions ([.github/workflows/update.yml](.github/workflows/update.yml))
ejecuta `scripts/update.py`, que descarga los datos de la FBCV y genera
`site/data.json`. Después publica la carpeta `site/` en GitHub Pages.

- Fines de semana: cada 15 minutos (de 8:00 a 23:00 aprox.).
- Tardes de lunes a viernes: cada 30 minutos.
- Resto del tiempo: cada 3 horas.
- Al hacer push a `main` y a mano, desde *Actions → Actualizar datos y publicar → Run workflow*.

GitHub puede retrasar los cron unos minutos. La página abierta vuelve a leer
`data.json` cada 5 minutos, así que no hace falta recargarla.

Si la FBCV falla parcialmente, se publican los datos que sí se han descargado y
la web muestra las incidencias. Si falla por completo, se conserva lo publicado
y la ejecución aparece en rojo en *Actions*; GitHub te avisa por correo.

## Lanzador externo (cron-job.org)

GitHub descarta muchas ejecuciones programadas, sobre todo en horas punta. Por
eso cron-job.org lanza la actualización a la hora indicada. Los cron de GitHub
se mantienen como respaldo.

### 1. Token de GitHub

En *GitHub → Settings → Developer settings → Personal access tokens →
Fine-grained tokens → Generate new token*:

- **Repository access**: *Only select repositories* → `nbf`.
- **Permissions → Repository permissions → Actions**: *Read and write*.
  No hace falta ningún otro permiso.
- **Expiration**: la máxima que permita. Apuntar la fecha: cuando caduque,
  hay que generar otro token y cambiarlo en los dos trabajos de cron-job.org.

Comprobarlo desde un terminal (debe responder `HTTP/2 204` y aparecer una
ejecución nueva en *Actions*):

```sh
read -s TOKEN   # pegar el token y pulsar Enter; no queda en el historial
curl -i -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -H "X-GitHub-Api-Version: 2022-11-28" \
  https://api.github.com/repos/montoliu/nbf/actions/workflows/update.yml/dispatches \
  -d '{"ref":"main"}'
```

### 2. Trabajos en cron-job.org

Crear dos trabajos (*Create cronjob*) con la zona horaria **Europe/Madrid**.
Los dos usan esta configuración:

- **URL**: `https://api.github.com/repos/montoliu/nbf/actions/workflows/update.yml/dispatches`
- **Advanced → Request method**: `POST`
- **Advanced → Headers**:
  - `Authorization`: `Bearer <TOKEN>`
  - `Accept`: `application/vnd.github+json`
  - `X-GitHub-Api-Version`: `2022-11-28`
  - `Content-Type`: `application/json`
- **Advanced → Request body**: `{"ref":"main"}`
- **Notifications**: avisar si falla. Un 401 indica que el token ha caducado o
  es incorrecto.

Horarios (*Execution schedule → Custom*):

| Trabajo | Días | Horas | Minutos |
|---|---|---|---|
| NBF fin de semana | sábado, domingo | 8–23 | 5, 20, 35, 50 |
| NBF tardes | lunes a viernes | 17–23 | 7, 37 |

Durante el resto del tiempo bastan los cron de GitHub, cada 3 horas. Si
coinciden dos ejecuciones, la segunda espera a que termine la primera.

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
