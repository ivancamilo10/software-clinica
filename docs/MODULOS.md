> Documento histórico de planeación. El estado actual de los módulos está en el [README](../README.md).

# Mapa de módulos: el sistema del video vs. Clínica+

Fuente: el video "Cómo organizar un consultorio médico…" (DotsCom Group), el resumen del video y la captura del menú lateral del sistema de referencia.
Leyenda: ✅ hecho · 🟡 parcial · ⬜ falta.

---

## 1. Inventario completo

### A. Organización y plataforma (menú superior del video)
| Módulo del video | Qué hace | Clínica+ |
|---|---|---|
| Inicio | Panel del día | ✅ Panel |
| Mi Organización | Datos de la empresa dueña de una o varias clínicas (sedes) | ✅ Organización y sedes |
| Métricas Globales | Indicadores de todas las sedes juntas | ⬜ |
| Módulos | Activar/desactivar rubros: médico, odontología, estética, kinesiología | ⬜ |
| Personalización | Logo, colores, dominio propio del portal | ⬜ |
| Admin → Usuarios | Usuarios, clínicas asignadas y especialidades | ✅ usuarios, roles y sedes asignadas |
| Precios | Valores de cada prestación, por obra social/plan y con vigencia | ✅ Convenios y tarifas (aseguradoras, planes, nomenclador, vigencias) |
| Bloqueos | Feriados nacionales, cierres de clínica, licencias de médicos | ✅ (festivos de Colombia calculados) |

### B. Gestión clínica
| Módulo | Qué hace | Clínica+ |
|---|---|---|
| Turnos | Estados, confirmación, sala de espera | ✅ (estados, sala de espera, sin superposición) |
| Pacientes | Ficha de admisión | ✅ |
| Packs de sesiones | Paquetes de N sesiones (kinesiología/odontología) que generan turnos automáticamente | ✅ |
| Calendario | Vista semanal/mensual por profesional | ✅ vista semanal (falta mensual) |
| Disponibilidad | Horarios por día y médico, duración de slots, sobreturnos | ✅ |
| Portal de turnos online | El paciente reserva solo, con consentimiento de datos | ✅ /reservar + enlace secreto para confirmar o cancelar |
| Recordatorios WhatsApp | Confirmación automática del turno | 🟡 cola, consentimiento y textos listos; envío simulado hasta conectar proveedor |

### C. Finanzas
| Módulo | Qué hace | Clínica+ |
|---|---|---|
| Caja | Apertura y cierre diario, cobros, coseguros, métodos de pago | ✅ apertura, arqueo ciego, cierre con reporte, cobro por tarifario |
| Egresos | Gastos de la clínica (insumos, alquiler, sueldos) | ✅ por categoría; en efectivo salen de la caja |
| Facturación | Facturar a obras sociales/EPS según nomenclador | ✅ factura por periodo, radicación, pago y glosa, cartera por días, RIPS JSON (falta envío DIAN) |
| Contabilidad | Ingresos − egresos, liquidación de honorarios médicos por % | ✅ resultado del mes + honorarios liquidados y pagados como egreso |
| Exportar | Descarga a Excel | ✅ CSV de cobros, egresos, facturas y honorarios |
| Mercado Pago / pasarela | Cobro online | ⬜ |
| Analíticas de ausentismo | Indicadores por médico, día, hora | 🟡 tasa de asistencia en el panel |

### D. Clínica (historia clínica)
| Módulo | Qué hace | Clínica+ |
|---|---|---|
| Historia clínica | Evoluciones, signos vitales | ✅ SOAP + CIE-10 + signos vitales; firma con huella y enmiendas; sólo médico tratante |
| Firma e inmodificabilidad | La evolución firmada no se edita; se agregan enmiendas | 🟡 no se puede editar (faltan firma explícita y enmiendas) |
| Auditoría HC | Registro inamovible de quién vio o cambió qué (usuario, IP, acción) | ✅ trigger de sólo agregar + acceso de emergencia + integridad |
| Bloqueo por profesional + "Breaking Glass" | Sólo el médico tratante ve la HC; acceso de emergencia con motivo, que queda auditado | ⬜ |
| Cifrado de HC | Datos clínicos cifrados en la base | ⬜ |
| Resumen con IA | Resume la HC existente sin inventar diagnósticos | ⬜ |
| Recetas electrónicas + vademécum | Receta digital válida legalmente, catálogo de medicamentos | ⬜ (hoy: texto libre) |

### E. Rubros especializados
| Módulo | Qué hace | Clínica+ |
|---|---|---|
| Odontología | Odontograma (temporaria, mixta, adulta) y presupuestos | ⬜ |
| Estética | Fichas por tratamiento, fotos antes/después, salas y equipos como recursos | ⬜ |
| Kinesiología | Packs de sesiones, evolución por sesión | 🟡 |

### F. Roles del video
| Rol | Clínica+ |
|---|---|
| Admin de organización | ✅ "Administrador" (ve todas las sedes) |
| Admin de clínica | ⬜ |
| Médico | ✅ |
| Recepcionista | ✅ |
| Contador | ✅ panel y caja de sus sedes |

**Resumen:** hay unos 40 módulos. Tenemos completos 6, parciales 6 y faltan unos 28.

---

## 2. La decisión más importante: multiclínica **ahora**

El video es **multiclínica**: una *organización* tiene varias *clínicas* (sedes) que comparten pacientes y profesionales. Eso cambia casi todas las tablas, porque turnos, caja, bloqueos y precios pasan a pertenecer a **una sede**.

Si se agrega después, hay que migrar todos los datos y revisar cada consulta. Si se agrega ahora, con pocos datos de ejemplo, el costo es bajo. Por eso va primero.

```
organizacion 1──< clinica 1──< turnos, caja, bloqueos, horarios, precios
             1──< pacientes   (compartidos entre sedes: continuidad de atención)
             1──< profesionales >──< clinicas (un médico atiende en varias sedes)
usuarios >──< clinicas (a qué sedes puede entrar cada usuario)
```

---

## 3. Hoja de ruta propuesta (un paso = un módulo que se entiende y se prueba)

| Paso | Módulo | Por qué en este orden |
|---|---|---|
| 1 ✅ | Pacientes, agenda, HC SOAP, profesionales, caja básica, panel | La base del ciclo de atención |
| 2 ✅ | Login, sesiones, roles, usuarios, pantalla completa | Sin esto no se pueden cargar datos reales |
| 3 ✅ | Organización y sedes (multiclínica), catálogo de especialidades, rol contador | Cambia el modelo de datos: cuanto antes, más barato |
| 4 ✅ | **Disponibilidad y bloqueos**: horarios por médico y sede, duración de slots, sobreturnos, feriados, licencias + **calendario semanal** | Hoy la agenda acepta cualquier hora; los turnos deben salir de huecos reales |
| 5 ✅ | **Obras sociales / EPS, planes y precios** con vigencia (nomenclador) | Lo necesitan la caja, la facturación y el portal |
| 6 ✅ | **Caja diaria completa**: apertura, cierre, arqueo, coseguros, **egresos** | Control del dinero de cada día |
| 7 ✅ | **Seguridad de la HC**: auditoría inamovible, firma + enmiendas, bloqueo por profesional, breaking glass | Requisito legal antes de producción |
| 8 ✅ | **Facturación a EPS (RIPS), liquidación de honorarios, contabilidad, exportar a Excel** | Cierre financiero del mes |
| 9 ✅ | **Portal de turnos online** + consentimiento de datos + recordatorios por WhatsApp/email | Reduce llamadas y ausentismo |
| 10 ✅ | Packs de sesiones (kinesiología) | Depende de disponibilidad y precios |
| 11 ✅ | Puesta en producción: ver [DESPLIEGUE.md](DESPLIEGUE.md) (falta publicar y conectar WhatsApp/correo) | Antes de usar datos reales |
| **12** | **Odontología**: odontograma y presupuestos | Rubro especializado |
| 13 | **Estética**: fichas, fotos antes/después, salas y equipos | Rubro especializado (necesita almacenamiento de archivos) |
| 14 | **Recetas electrónicas + vademécum** | Depende de la habilitación legal del país |
| 15 | **Resumen de HC con IA**, métricas globales, personalización y módulos activables | Valor agregado sobre una base sólida |

---

## 4. Lectura crítica del sistema del video

**a) Puntos ciegos operativos y de flujo de caja**
- Sin **arqueo con diferencia** (lo que dice el sistema contra lo que hay en el cajón), la caja diaria no detecta faltantes.
- Las obras sociales pagan a 30–90 días y **rechazan (debitan) prestaciones**. Hace falta seguir lo facturado, lo cobrado y lo debitado; si no, la clínica cree tener plata que no tiene.
- Los packs de sesiones se cobran por adelantado: debe quedar registrado el **saldo de sesiones** y qué pasa si el paciente abandona el tratamiento (reintegros).
- **Lista de espera**: cuando alguien cancela, ofrecer ese hueco automáticamente recupera ingresos.

**b) Riesgos legales y de seguridad**
- La auditoría debe ser de **solo agregar**: nadie, ni el administrador, puede borrarla. En Postgres se logra con permisos o triggers, no sólo con código de la app.
- El *breaking glass* sin revisión posterior es una puerta trasera. Cada uso debe notificar al responsable y revisarse.
- La **IA** sobre datos clínicos implica enviar datos de salud a un tercero. Hace falta consentimiento, un proveedor sin retención de datos y que el resumen quede marcado como "generado por IA, revisar".
- Las **recetas electrónicas** sólo valen con un proveedor habilitado por la autoridad sanitaria. Hasta entonces deben marcarse como "no válidas como receta".
- El **portal público** necesita protección contra bots y no debe revelar si un documento ya está registrado.
- El tratamiento de datos de salud cambia según el país: Argentina (Ley 25.326 y Ley 26.529), Colombia (Ley 1581/2012 y Res. 866/2021), México (LFPDPPP y NOM-024).

**c) Experiencia de uso**
- *Recepción*: hacer las cosas en menos clics (buscar paciente → dar turno → cobrar), con atajos de teclado y la sala de espera siempre visible.
- *Médico*: al abrir la consulta, ver un resumen previo (alergias, medicación actual, última evolución) y usar plantillas por especialidad.
- *Paciente*: reprogramar o cancelar desde el link del WhatsApp, sin llamar.

**d) Prioridad:** la tabla de la sección 3. Primero lo que cambia el modelo de datos (multiclínica), después lo que impide errores diarios (disponibilidad, caja) y por último los rubros y los extras.
