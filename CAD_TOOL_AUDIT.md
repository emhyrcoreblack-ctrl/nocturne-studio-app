# Auditoría técnica de NOCTURNE STUDIO CAD

**Fecha:** 2026-11-30  
**Repositorio:** `emhyrcoreblack-ctrl/nocturne-studio-app`  
**Rama revisada:** `fix/dimension-complete-tool`  
**Entrada de esta rama:** `Index.html`

## Alcance y nivel de evidencia

Esta auditoría combina inspección estática del código y ejecución de la suite automatizada en GitHub Actions. No equivale a una prueba manual del navegador ni de Android. Por tanto, una herramienta puede tener una ruta de código y pruebas unitarias, pero sigue como **NO VERIFICADA** hasta probarla en escritorio y dispositivo táctil y registrar evidencia.

## Estructura que debe conservarse

- `Index.html`: portal de proyectos y espacio CAD en el mismo documento.
- `cad-geometry.mjs`: funciones geométricas auxiliares.
- `parametric-sketch.mjs`: modelo de croquis, restricciones y solver paramétrico.
- `dimension-expression.mjs`: parser seguro de expresiones y unidades.
- `tests/`: pruebas de geometría, expresiones, solver, cotas y aceptación estructural.
- `vercel.json`: dirige la raíz a `/Index.html`.

Los tres módulos locales son dependencias directas del módulo principal. No deben eliminarse ni renombrarse sin actualizar sus importaciones y validaciones.

## Estado funcional observado en el código

### Croquis 2D

Hay rutas de construcción/edición para línea, rectángulo por esquina y centro, círculo por centro y tres puntos, polígono, elipse, arco de tres puntos, ranura, Bézier, recortar, extender, partir, equidistancia, redondeo, chaflán, simetría y patrones lineal/circular.

La existencia de una ruta de código no demuestra que cada herramienta sea correcta en todos los casos geométricos ni que su interacción táctil esté aprobada.

### Cotas

El subsistema actual incluye:

- Cota lineal entre dos puntos o sobre un segmento.
- Modos horizontal, vertical y alineado/diagonal.
- Cota de diámetro para círculos y radio para arcos.
- Cota angular seleccionando dos segmentos; el botón angular dedicado sigue deshabilitado.
- Líneas de cota, extensiones, flechas y etiquetas editables/arrastrables.
- Calculadora integrada con expresiones y unidades de longitud.
- Edición que llama al solver y revierte el valor si hay conflicto.
- Serialización de cotas en el proyecto y en el historial.

Se corrigió la validación de unidades para que la calculadora interprete expresiones angulares como ángulos cuando se edita una cota angular. La cobertura automatizada comprueba el parser, el flujo estructural y el solver; no sustituye la prueba visual real.

**Pendiente de validación manual de Cota:** activar/desactivar repetidamente, crear varias cotas seguidas, horizontal/vertical/diagonal, radio/diámetro, edición sin deformaciones ajenas, ubicación de etiquetas, persistencia tras reabrir y selección con dedo en Android.

### Restricciones y solver

El código combina el solver de croquis paramétrico y el solucionador de cotas. Las restricciones incompatibles deben devolver conflicto y la edición de una cota debe restaurar el valor anterior si la solución falla. La suite automatizada cubre geometría, restricciones, radio, diámetro y cotas lineales. Falta la validación de extremo a extremo dentro del canvas.

### Modelado 3D

Extruir, revolución, barrido, loft, operaciones booleanas y otras operaciones de sólido continúan pendientes/deshabilitadas. No deben presentarse como funciones operativas hasta contar con representación de sólidos y operaciones geométricas reales.

## Validación automatizada

El flujo `.github/workflows/validate-cad.yml` ahora:
1. Se ejecuta al hacer push a `fix/dimension-complete-tool`, en PR hacia `main` o manualmente.
2. Comprueba que `Index.html` contiene exactamente un módulo JavaScript.
3. Comprueba que los tres módulos locales importados existen y tienen sintaxis válida.
4. Comprueba la sintaxis del módulo principal.
5. Ejecuta `node --test tests/*.test.mjs`.

Última ejecución registrada durante esta consolidación: **67 pruebas aprobadas, 0 fallidas**. Esto certifica las pruebas automatizadas existentes, no la interacción en navegador ni en Android.

## Integración y despliegue

- Se trabajó solo en `fix/dimension-complete-tool`; `main` no fue modificado.
- En `main`, el árbol revisado contiene `index.html` y `studio-3d.html`, pero no los tres módulos locales que importa el `index.html`. Es una incidencia de integración que debe resolverse mediante una revisión/PR controlada; no se copió código a producción durante esta tarea.
- El flujo GitHub Pages está configurado para `main`, no para esta rama de desarrollo.
- La conexión Vercel no identificó un proyecto enlazado a este repositorio, por lo que no se pudo verificar un despliegue preview desde aquí.

## Orden de trabajo recomendado

1. Probar el arranque y el flujo completo del proyecto en navegador de escritorio.
2. Ejecutar la matriz manual de Cota en escritorio y Android; corregir cualquier regresión antes de habilitar aprobación.
3. Probar las herramientas 2D con ratón y tacto y registrar resultados por herramienta.
4. Resolver la integración de los módulos faltantes en `main` mediante PR, sin sobrescribir la versión de producción.
5. Continuar con operaciones 3D solo después de definir el núcleo geométrico de sólidos.

## Regla de aprobación

Ninguna herramienta pasa a **APROBADA** por aparecer en pantalla, por superar una prueba de sintaxis o por tener pruebas unitarias. Se exige prueba funcional reproducible en escritorio y Android, guardado/reapertura, undo/redo y ausencia de regresiones.
