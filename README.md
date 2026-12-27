# Pollo Brasil — sitio web + Brasil-IA

Sitio de **Pollo Brasil** (pollo a la brasa y hamburguesas, Santa Cruz de la Sierra, Bolivia): pedidos por WhatsApp, promos del día y un asistente de pedidos (Brasil-IA) con texto y voz.

## Stack

- HTML + CSS + JavaScript sin build (`index.html`, `css/styles.css`, `js/app.js`). Hero "bento": el restaurante en una pantalla, en tiles: el asador en video, el más pedido y una hamburguesa con botón "Agregar", abierto/cerrado con la hora de Santa Cruz, la promo de hoy (o la próxima), el WhatsApp con su QR y las sucursales. Los tiles en vivo se arman en `renderBento()` desde `js/data.js`.
- Todo el contenido (menú, precios, promos, sucursales, reels) vive en **`js/data.js`**, con la fuente de cada dato en un comentario.
- Asistente: función serverless de Vercel `api/brasilia.js` (Anthropic o NVIDIA NIM), con streaming NDJSON.
- Modo backend: `none`. No hay Supabase, panel `/admin` ni página de seguimiento. Los pedidos salen por WhatsApp a la sucursal elegida.

## Funciones

- Hero bento con estado abierto/cerrado y la promo de hoy en vivo, promos por día (martes / jueves / viernes, horario America/La_Paz), la carta con tarjetas grandes por categoría (fotos recortadas en `assets/menu/`, precio en sticker, botón "Agregar" que pasa a − n + cuando el plato ya está en el pedido, y "¿Y para tomar?" con las sodas), combos, reels de TikTok y sucursales con estado abierto/cerrado.
- Carrito en `localStorage` (`pb_cart`), compartido entre el sitio y el asistente. "Mi pedido" guarda los últimos 3 pedidos (`pb_orders`).
- Embudo de 4 pasos que arma el mensaje y abre `wa.me` con el número de la sucursal.
- Brasil-IA: busca en el menú, arma el carrito, confirma y genera el enlace de WhatsApp. **Los precios y totales los calcula el código, nunca el modelo.** El pedido solo se envía cuando el cliente responde "sí" a la lectura final, y esto lo verifica el servidor.
- Modo voz (Web Speech API, es-BO) con lectura de precios en "bolivianos".

## Variables de entorno (Vercel → Project → Settings → Environment Variables)

| Variable | Uso |
|---|---|
| `ANTHROPIC_API_KEY` | Activa Brasil-IA con Claude |
| `NVIDIA_API_KEY` | Opcional, proveedor alternativo (NVIDIA NIM) |
| `BRASILIA_PROVIDER` | Opcional: `anthropic` o `nvidia` para forzar uno |
| `BRASILIA_MODEL` / `BRASILIA_VOICE_MODEL` / `BRASILIA_NVIDIA_MODEL` | Opcional: cambiar modelos |

- Sin clave, el chat muestra "Estoy preparándome… muy pronto" y el resto del sitio funciona igual.
- **Después de agregar una clave hay que hacer Redeploy.**
- Las claves nunca van en el código ni en el repo.

## Enseñarle palabras nuevas

Cuando Brasil-IA no entiende un producto, registra en los logs de Vercel una línea `{"evt":"brasilia_miss", ...}`. Para enseñarle:

1. Revisá esas líneas.
2. Agregá el sinónimo al mapa `SYNONYMS` en `api/_tools.js`.
3. Agregá una prueba en `tests/tools.test.js`.

## Desarrollo local

```bash
npm install
```

```bash
npm test
```

```bash
npx vercel dev
```

Para ver solo el sitio estático sirve cualquier servidor, por ejemplo `python3 -m http.server`.

## Actualizar contenido

Editá `js/data.js` (precios, promos, sucursales, números de WhatsApp) y anotá la fuente en un comentario. Las imágenes y videos son del propio restaurante (TikTok, catálogo de WhatsApp y PedidosYa) y están descargados en `assets/`.

## Falta confirmar con el dueño

- **Precios:** los del sitio son los de PedidosYa. Los carteles del local parecen distintos (Cajita Feliz Bs 35, hamburguesa simple Bs 30).
- **WhatsApp de la sucursal 4to Anillo Radial 13:** no está publicado; hoy se deriva al 74965650.
- **Números sin sucursal asignada:** 61360936 ("nueva sucursal") y 76257716 (bio de @pollo_brasil).
- **Pagos y entregas:** costo de delivery, zonas de cobertura y medios de pago (QR, efectivo, tarjeta).
- **Información de producto:** alérgenos, y qué guarnición lleva el Combo Brasil del martes.
- **Sucursales:** direcciones exactas con pin de mapa, y horario de cada una (se publicó 11:00–23:00).
- **Redes:** Instagram/Facebook oficiales.
- **Quinta sucursal:** ubicación y fecha.
- **Promos:** confirmar que martes, jueves y viernes siguen vigentes. La promo "Miércoles de nombres" no se incluyó.
