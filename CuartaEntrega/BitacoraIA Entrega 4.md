| Proyecto | Sistema de Gestión de Inventarios – MotoPartes Andina S.A.S. |
|-----------|-----------|
| Equipo / integrantes | Manuela Palacio Diaz, Cristian Camilo Echeverry Sánchez |
| Entrega N° | 4 |
| Periodo cubierto | 24/11/2026 - 12/12/2026 |

| Fecha | Integrante | Herramienta de IA | Tarea / Actividad apoyada | Prompt Utilizado (resumen) | Nivel de intervención humana | Resultado / Aprendizaje |
|-----------|-----------|-----------|-----------|-----------|-----------|-----------|
| 10/12/2026 | Manuela Palacio Díaz | Claude | Planeación de la Entrega 4 | Se pidió revisar el enunciado, lo pendiente de la Entrega 3 y el estado del repositorio (incluido lo que subió Cristian) para priorizar con dos días disponibles. | Alto | Se priorizó lo que pide el enunciado: interfaz web para las pruebas E2E, optimizaciones con comparación antes/después y documentación final. Se detectó que el despliegue en Kubernetes ya usa una base MySQL por servicio y había que actualizar la documentación. |
| 10/12/2026 | Manuela Palacio Díaz | Claude | Interfaz web (descartada) | Se pidió una interfaz sencilla servida por el Gateway, preparada para pruebas con Cypress. | Bajo | La IA generó una interfaz, pero no se subió a tiempo al repositorio y Cristian desarrolló la suya en paralelo. El equipo se quedó con la de Cristian y la generada por la IA se descartó. Aprendizaje: hay que subir y comunicar el avance a tiempo para no duplicar trabajo. |
| 10/12/2026 | Manuela Palacio Díaz | Claude | Optimización del dashboard | Con los resultados de MP-11 de la Entrega 3 se pidió proponer y medir una optimización. | Medio | Primero se repitió la prueba "antes" en el mismo entorno. Con el catálogo pequeño el dashboard no fallaba, así que se cargaron 600 productos para reproducir el escenario real. La optimización (consultas en paralelo, solo productos necesarios y caché de 30 s) bajó el p95 de 8.1 s a 9 ms. Se comprobó que el dashboard devolviera exactamente los mismos valores. |
| 10/12/2026 | Manuela Palacio Díaz | Claude | Análisis del login (MP-08) | Se pidió validar si agregar procesos mejoraba el login. | Medio | Con 1 y 2 procesos el resultado fue igual (~20 logins/s): el límite es la CPU de la máquina por el algoritmo scrypt. Se decidió no debilitar el cifrado y escalar con réplicas en Kubernetes (HPA). Aprendizaje: no todo cuello de botella se resuelve con código. |
| 12/12/2026 | Manuela Palacio Díaz | Claude | Pruebas E2E MP-12 a MP-15 sobre la interfaz de Cristian | Se pidió revisar la interfaz que subió Cristian y escribir las pruebas Cypress del plan de la Entrega 2 sobre ella. | Medio | La IA leyó el código de la interfaz y escribió las 4 pruebas (13 casos) con los elementos reales de la página. Cypress no se pudo descargar en el entorno de la IA, así que los mismos casos se verificaron en Chrome automatizado: 13 de 13 correctos. |
| 12/12/2026 | Manuela Palacio Díaz | Claude | Interfaz en Kubernetes | Se pidió revisar si la interfaz estaba en el despliegue de Kubernetes. | Medio | Solo estaba en Docker Compose. Se agregó una imagen con nginx que reenvía `/api/` al Service del Gateway y su manifiesto (NodePort 30081), sin modificar los archivos de Cristian. Se validó la configuración de nginx y el manifiesto. |
| 10/12/2026 | Manuela Palacio Díaz | Claude | Documentación final | Se pidió la arquitectura final, el manual de instalación y la documentación de la API exportada de cada servicio. | Bajo | Se generaron los documentos y se exportó la especificación OpenAPI de cada servicio. Se revisó que la arquitectura reflejara el cambio de Cristian a una base de datos por servicio. |

## Reflexión final del proyecto (Manuela)

A lo largo de las cuatro entregas la IA pasó de ser un apoyo para investigar y redactar (Entregas 1 y 2) a escribir
la mayor parte del código (Entregas 3 y 4). Delegamos la implementación porque el diseño ya estaba decidido y el
tiempo era corto; lo que no delegamos fue decidir qué construir, comparar lo generado con nuestro diseño y comprobar
que funcionara. Esa comprobación fue lo que más nos enseñó: el código de la IA casi siempre se veía correcto, pero las
pruebas reales encontraron problemas que una lectura no mostraba (deadlocks con ventas simultáneas, conexiones
cerradas por keep-alive, endpoints con nombres distintos a los del plan). También vivimos el costo de no coordinar: la
interfaz se hizo dos veces porque un avance no se subió a tiempo al repositorio.
También aprendimos a medir antes de optimizar: la primera medición del dashboard con pocos datos no mostraba el
problema, y hubo que recrear un catálogo realista para que la comparación antes/después fuera honesta. Como
limitaciones, la IA no tenía acceso a nuestro entorno real (no pudo construir las imágenes ni ejecutar Cypress), y en
varias explicaciones usó términos técnicos sin definirlos, así que tuvimos que pedirle que explicara cada concepto para
entender y poder sustentar el trabajo. La principal lección es que la IA acelera mucho la construcción, pero la
responsabilidad de verificar, entender y justificar cada decisión sigue siendo del equipo.

<!-- Cristian: agregar aquí tus filas de la Entrega 4 y tu reflexión final. -->
