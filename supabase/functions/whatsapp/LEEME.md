# WhatsApp → BACO Obra (novedades + pedidos de inventario)

Todo lo que alguien autorizado escribe por WhatsApp queda registrado solo en las mismas tablas que usa la app
(`novedades`, `pedidos_inventario`) y en `wa_mensajes` (rastro). La app lo muestra en tiempo real en **Bandeja**,
**Inventario**, **Novedades** y en el inicio del celular.

**Estado: NADA de esto está desplegado.** Hasta que lo actives, la pantalla *Bandeja* tiene un simulador que usa el mismo clasificador.

## Qué necesitas (una sola vez)
1. **Número de WhatsApp Business dedicado** (no puede estar activo en la app normal) y una cuenta en
   <https://developers.facebook.com> → app tipo *Business* → producto *WhatsApp* → *API Setup*.
   Anota: `Phone number ID`, un *token permanente* (usuario del sistema) y el `App Secret` (Settings → Basic).
2. **Supabase**: aplicar `supabase/migrations/20261230_whatsapp_inventario.sql` (editor SQL).
3. **Secretos** de la función (Supabase → Edge Functions → Secrets, o `supabase secrets set`):
   - `WHATSAPP_TOKEN` · `WHATSAPP_PHONE_NUMBER_ID` · `WHATSAPP_APP_SECRET`
   - `WHATSAPP_VERIFY_TOKEN` (una frase larga que inventes tú)
   - `ANTHROPIC_API_KEY` (opcional: sin ella clasifica con reglas)
4. **Desplegar**: `supabase functions deploy whatsapp --no-verify-jwt` (Meta no manda JWT de Supabase; la seguridad es la firma HMAC).
5. En Meta → WhatsApp → *Configuration* → Webhook:
   - Callback URL: `https://<tu-proyecto>.supabase.co/functions/v1/whatsapp`
   - Verify token: el mismo `WHATSAPP_VERIFY_TOKEN` → suscribirse al campo **messages**.
6. **Autorizar números**: una fila por persona en `wa_numeros` (ejemplo al final de la migración). Un número que no esté ahí
   no registra nada: queda en *Bandeja* como «revisión».

## Qué entiende
- «Hab 216: el enchape del baño no ha llegado» → **novedad** (retraso, hab. 216, arquitectura).
- «Necesito 20 bultos de cemento para la 218, urgente» → **pedido** (20 bulto · cemento · hab. 218 · prioridad alta).
- Una foto con texto → novedad/pedido con la foto adjunta. Audios: por ahora se pide escribirlo.
- Responde al remitente con el código: «✅ Novedad N-0012 registrada…» / «📦 Pedido P-0003 registrado…».

## Seguridad
Firma `X-Hub-Signature-256` obligatoria · solo números autorizados · un mensaje no se registra dos veces (`wa_id` único) ·
la clave de Anthropic y el token de Meta solo viven en los secretos de la función.
