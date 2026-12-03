# NBF Castelló · Partidos y estadísticas

Web: **https://montoliu.github.io/nbf/**

Calendarios, resultados y estadísticas de los equipos del NBF Castelló en la
temporada 2026/27, con datos oficiales de la FBCV.

## Cómo se actualiza

GitHub Actions ([.github/workflows/update.yml](.github/workflows/update.yml))
ejecuta `scripts/update.py`, que descarga los datos de la FBCV y genera
`site/data.json`. Después publica la carpeta `site/` en GitHub Pages.

- Lunes a viernes: una vez al día, a las 22:00.
- Sábados y domingos: cada hora en punto, de 8:00 a 23:00.
- Respaldo diario a las 6:17 (7:17 en verano), por si alguna ejecución no se ha lanzado.
- Al hacer push a `main` y a mano, desde *Actions → Actualizar datos y publicar → Run workflow*.

Las ejecuciones de lunes a domingo las lanza cron-job.org (ver más abajo); el
respaldo es un cron de GitHub. La página abierta vuelve a leer `data.json`
cada 5 minutos, así que no hace falta recargarla.

Si la FBCV falla parcialmente, se publican los datos que sí se han descargado y
la web muestra las incidencias. Si falla por completo, se conserva lo publicado
y la ejecución aparece en rojo en *Actions*; GitHub te avisa por correo.

## Lanzador externo (cron-job.org)

GitHub descarta muchas ejecuciones programadas y sus cron van en hora UTC, así
que con el cambio de hora se desplazan. Por eso las actualizaciones las lanza
cron-job.org en hora de Castelló. El cron de GitHub queda como respaldo diario.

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
| NBF entre semana | lunes a viernes | 22 | 0 |
| NBF fin de semana | sábado, domingo | 8–23 | 0 |

Si coinciden dos ejecuciones, la segunda espera a que termine la primera.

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
