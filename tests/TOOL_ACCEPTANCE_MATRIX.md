# Matriz de aceptación funcional — NOCTURNE STUDIO

**Rama de validación:** `fix/dimension-complete-tool`  
**Estado global:** NO APROBADO PARA CERTIFICACIÓN MANUAL  
**Última actualización:** 2026-11-30

## Regla de aprobación

Una herramienta solo puede pasar a **APROBADA** cuando:
1. Sus pruebas automatizadas aplicables pasan en CI.
2. Se ejecutan y documentan sus escenarios manuales obligatorios.
3. Se verifica en navegador de escritorio y Android táctil; stylus cuando esté disponible.
4. No quedan defectos bloqueantes ni regresiones abiertas.
5. Se registra commit, navegador/dispositivo, resultado y evidencia reproducible.

La presencia de un botón, una ruta de código o una prueba unitaria no equivale a aprobación funcional.

## Criterios comunes

- Exactitud geométrica y dimensional.
- Snap e inferencias correctas.
- Respeto al plano de trabajo activo.
- Aislamiento de selección y edición.
- Deshacer/rehacer fiel.
- Guardado y reapertura sin pérdida.
- Interacción coherente con ratón y tacto.
- Sin errores de consola ni estados de puntero bloqueados.
- Sin regresiones en otras herramientas.

## Inventario de aceptación

Todas las herramientas del inventario permanecen en **NO VERIFICADO** hasta completar pruebas manuales.

| Herramienta | Escenarios mínimos |
|---|---|
| Seleccionar | Seleccionar/deseleccionar, mover, borrar solo el objeto elegido, ratón y táctil |
| Línea | Horizontal, vertical, diagonal, longitud/ángulo, snap, cadena, ratón y táctil |
| Rectángulo | Cuatro sentidos de arrastre, cierre, dimensiones, restricciones y undo |
| Rectángulo por centro | Centro exacto, cuatro cuadrantes, dimensiones simétricas, guardado y undo |
| Círculo | Centro/radio, selección, edición, guardado y reapertura |
| Círculo por 3 puntos | Tres puntos no alineados, casos degenerados, selección y guardado |
| Polígono / elipse | Cierre, orientación, dimensiones, selección, recorte y guardado |
| Arco | Inicio, punto de curva y final; sentido, extremos, casos degenerados y táctil |
| Ranura / Bézier | Secuencia de puntos, previsualización, cierre/cancelación y guardado |
| Recortar / extender | Líneas abiertas y perfiles, intersecciones, plano activo, undo/redo y táctil |
| Partir / equidistancia | Selección, punto o distancia, geometría resultante, metadatos y undo/redo |
| Redondeo / chaflán | Vértices válidos e inválidos, radio/distancia, perfiles resultantes y undo |
| Simetría / patrones | Eje o dirección, cantidad, separación, copias, plano e historial |
| Restricciones | Horizontal, vertical, paralela, perpendicular, igual, coincidente, fija, concéntrica y conflicto |
| **Cota** | Activar/desactivar repetidamente; varias cotas seguidas; horizontal, vertical y diagonal; radio/diámetro; edición paramétrica; etiquetas arrastrables; persistencia; ratón y Android táctil |

## Cota — comprobación específica

El código contempla cotas lineales, de radio, diámetro y ángulo (este último por selección de dos segmentos). La calculadora usa un parser seguro de expresiones; la edición aplica el solver y debe revertir cambios incompatibles.

Casos manuales obligatorios:
1. Activar y desactivar Cota repetidamente desde la barra y la paleta.
2. Crear varias cotas seguidas sin salir del modo.
3. Acotar una línea horizontal, vertical y diagonal.
4. Acotar radio y diámetro de círculos y radio de arcos.
5. Editar medidas y comprobar que solo cambie la geometría restringida.
6. Arrastrar etiquetas sin perder legibilidad ni generar líneas auxiliares innecesarias.
7. Guardar, cerrar y reabrir; comprobar valores y geometría.
8. Repetir selección y edición con dedo en Android.

## Pruebas automatizadas

La suite se ejecuta con `node --test tests/*.test.mjs`. La ejecución satisfactoria confirma pruebas de módulos y comprobaciones estructurales; no certifica la interacción visual ni el comportamiento táctil.

## Registro de ejecución manual

Añadir una fila por herramienta y entorno:

| Fecha | Commit | Herramienta | Entorno/dispositivo | Resultado | Evidencia / incidencia |
|---|---|---|---|---|---|
| Pendiente | — | — | — | — | — |

## Fuera del alcance aprobado

Las operaciones de sólidos (extruir, revolución, barrido, loft, booleanas, shell y draft) siguen pendientes/deshabilitadas. El botón Punto también permanece deshabilitado. No deben contarse como funciones aprobadas.
