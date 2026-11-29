import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { crearConfig } from '../src/config.js'
import { crearDependencias } from '../src/dependencias.js'
import { crearApp } from '../src/app.js'
import { crearAlmacenamientoLocal, crearAlmacenamientoSupabase, validarArchivoCv } from '../src/services/almacenamiento.js'
import { anonimizar, calcularPuntaje, construirPrompt } from '../src/services/ia.js'
import { crearDb, prepararEsquemaLocal } from '../src/db/index.js'
import { sembrarUsuarios } from '../src/db/semilla.js'
import { formatearRut, slugNombre, validarEntrevista, validarInforme } from '../src/utils/validaciones.js'
import { mapSolicitud } from '../src/utils/mapeos.js'
import { SECRETO, crearEntorno } from './helpers.js'

describe('Sistema, Swagger y dashboard', () => {
  let entorno
  beforeAll(async () => { entorno = await crearEntorno() })

  it('responde el estado del servicio y publica la especificación OpenAPI', async () => {
    expect((await entorno.api().get('/api/salud')).body).toMatchObject({ estado: 'ok', baseDeDatos: 'pglite' })
    const spec = await entorno.api().get('/api/openapi.json')
    expect(spec.body.openapi).toBe('3.0.3')
    expect(Object.keys(spec.body.paths)).toEqual(expect.arrayContaining(['/auth/login', '/public/ofertas', '/ofertas', '/solicitudes']))
    const ui = await entorno.api().get('/api/docs/')
    expect(ui.text).toMatch(/swagger/i)
  })

  it('agrega cabeceras de seguridad y responde 404 en rutas inexistentes', async () => {
    const res = await entorno.api().get('/api/salud')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-powered-by']).toBeUndefined()
    const analista = await entorno.como('analista')
    expect((await analista.get('/api/no-existe')).body.codigo).toBe('RUTA_NO_ENCONTRADA')
  })

  it('responde 400 cuando el JSON está mal formado', async () => {
    const res = await entorno.api().post('/api/auth/login').set('Content-Type', 'application/json').send('{"correo":')
    expect(res.status).toBe(400)
  })

  it('entrega los indicadores con los estados de referencia', async () => {
    const jefatura = await entorno.como('jefatura')
    const res = await jefatura.get('/api/dashboard')
    expect(res.body.solicitudes.porEstadoGeneral).toEqual({ Pendiente: 3, 'En proceso': 4, Finalizada: 3 })
    expect(res.body.ofertas).toMatchObject({ publicadas: 5, total: 6 })
    expect(res.body.solicitudes.diasPromedioHastaInforme).toBeGreaterThan(0)
    const evaluador = await entorno.como('evaluador')
    expect((await evaluador.get('/api/dashboard')).status).toBe(403)
  })
})

describe('Reenvío seguro a Resend y Google Calendar', () => {
  it('agrega las claves del servidor y devuelve la respuesta del servicio', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: 'correo-1' }), { status: 200, headers: { 'content-type': 'application/json' } }))
    const entorno = await crearEntorno({ fetchImpl, env: { RESEND_API_KEY: 're_test', GOOGLE_ACCESS_TOKEN: 'ya29.test', GOOGLE_CALENDAR_ID: 'equipo@aquadata.cl' } })
    const evaluador = await entorno.como('evaluador')
    const correo = await evaluador.post('/api/resend/emails').send({ to: ['a@b.cl'] })
    expect(correo.body).toEqual({ id: 'correo-1' })
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.resend.com/emails')
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer re_test')

    await evaluador.post('/api/google-calendar/calendars/primary/events').send({ summary: 'Entrevista' })
    expect(fetchImpl.mock.calls[1][0]).toBe('https://www.googleapis.com/calendar/v3/calendars/equipo%40aquadata.cl/events')
    expect((await entorno.api().post('/api/resend/emails')).status).toBe(401)
  })

  it('avisa si la integración no está configurada o no responde', async () => {
    const entorno = await crearEntorno({ fetchImpl: async () => { throw new Error('sin red') }, env: { RESEND_API_KEY: 're_test' } })
    const evaluador = await entorno.como('evaluador')
    expect((await evaluador.post('/api/google-calendar/calendars/primary/events').send({})).status).toBe(503)
    expect((await evaluador.get('/api/resend/emails')).body.mensaje).toMatch(/conectar con Resend/)
  })
})

describe('Configuración y dependencias', () => {
  let carpeta
  beforeAll(async () => { carpeta = await mkdtemp(path.join(os.tmpdir(), 'aquadata-')) })
  afterAll(async () => { await rm(carpeta, { recursive: true, force: true }) })

  it('exige un JWT_SECRET largo y aplica valores por defecto', () => {
    expect(() => crearConfig({ JWT_SECRET: 'corto' })).toThrow(/32 caracteres/)
    const config = crearConfig({ JWT_SECRET: SECRETO, NODE_ENV: 'production', CORS_ORIGIN: 'https://a.cl, https://b.cl' })
    expect(config).toMatchObject({ produccion: true, cookieSegura: true, puerto: 3000, origenesCors: ['https://a.cl', 'https://b.cl'] })
    expect(config.db.driver).toBe('pglite')
    expect(crearConfig({ JWT_SECRET: SECRETO, DATABASE_URL: 'postgres://x' }).db.driver).toBe('postgres')
  })

  it('crea la base local y el almacenamiento en disco, y sirve el frontend compilado', async () => {
    const dist = path.join(carpeta, 'dist')
    await import('node:fs/promises').then((fs) => fs.mkdir(dist))
    await writeFile(path.join(dist, 'index.html'), '<html>AquaData</html>')
    const config = crearConfig({ JWT_SECRET: SECRETO, PGLITE_DIR: path.join(carpeta, 'db'), STORAGE_DIR: path.join(carpeta, 'cvs'), FRONTEND_DIST: dist })
    const deps = await crearDependencias(config)
    expect(deps.almacenamiento.tipo).toBe('local')
    const app = crearApp({ ...deps, config })
    expect((await request(app).get('/empleos/123')).text).toMatch(/AquaData/)
    await deps.db.cerrar()
    await expect(crearDependencias({ ...config, almacenamiento: { driver: 'supabase' } })).rejects.toThrow(/SUPABASE_URL/)
  })

  it('el almacenamiento local guarda, lee y bloquea rutas fuera de su carpeta', async () => {
    const local = crearAlmacenamientoLocal(path.join(carpeta, 'local'))
    const ruta = await local.guardar({ carpeta: 'Ana_1', nombreArchivo: 'cv.pdf', contenido: Buffer.from('%PDF-1') })
    expect((await local.leer(ruta)).toString()).toBe('%PDF-1')
    await expect(local.leer('../../etc/passwd')).rejects.toThrow(/no permitida/)
  })

  it('el almacenamiento en Supabase informa los errores del bucket', async () => {
    const supa = crearAlmacenamientoSupabase({ url: 'http://127.0.0.1:9', claveServicio: 'x' })
    expect(supa.tipo).toBe('supabase')
    await expect(supa.guardar({ carpeta: 'a', nombreArchivo: 'b.pdf', contenido: Buffer.from('x') })).rejects.toThrow(/guardar el CV/)
    await expect(supa.leer('a/b.pdf')).rejects.toThrow(/leer el CV/)
  })

  it('valida el archivo del CV', () => {
    expect(validarArchivoCv(null)).toMatch(/Adjunta/)
    expect(validarArchivoCv({ originalname: 'a.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-'), size: 6 * 1024 * 1024 })).toMatch(/5 MB/)
    expect(validarArchivoCv({ originalname: 'a.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-'), size: 10 })).toBeNull()
  })

  it('las cuentas de demo exigen una contraseña de al menos 8 caracteres', async () => {
    const db = await crearDb({ driver: 'pglite' })
    await prepararEsquemaLocal(db)
    await expect(sembrarUsuarios(db, 'corta')).rejects.toThrow(/DEMO_PASSWORD/)
    await expect(crearDb({ driver: 'postgres' })).rejects.toThrow(/DATABASE_URL/)
    const pg = await crearDb({ driver: 'postgres', url: 'postgresql://u:p@127.0.0.1:1/db' })
    await expect(pg.query('select 1')).rejects.toThrow()
    await expect(pg.transaccion(async () => 1)).rejects.toThrow()
    await pg.cerrar()
    await expect(prepararEsquemaLocal(pg)).rejects.toThrow(/base local/)
  })
})

describe('Utilidades de negocio e IA', () => {
  it('anonimiza contacto y RUT antes de enviar a la IA', () => {
    expect(anonimizar('ana@correo.cl, +56 9 1234 5678, 12.345.678-5')).toBe('[correo], [telefono], [rut]')
  })

  it('calcula el puntaje con pesos fijos aunque falten criterios', () => {
    const { puntaje, criterios } = calcularPuntaje([{ nombre: 'Experiencia relacionada con el cargo', cumplimiento: 150, evidencia: 'x' }])
    expect(puntaje).toBe(40)
    expect(criterios[1].evidencia).toBe('Sin evidencia en el CV.')
    expect(calcularPuntaje(undefined).puntaje).toBe(0)
  })

  it('el prompt incluye la oferta, los criterios y las reglas de no decidir', () => {
    const prompt = construirPrompt({ oferta: { cargo: 'Analista', familia_cargo: 'Profesional A', modalidad: 'Remota', ubicacion: 'Oficina Central', funciones: 'f', requisitos: 'r' }, textoCv: 'texto' })
    expect(prompt).toMatch(/no recomiendes contratar ni descartar/)
    expect(prompt).toMatch(/peso 40%/)
  })

  it('formatea RUT, nombres de carpeta y valida entrevista e informe', () => {
    expect(formatearRut('172345670')).toBe('17.234.567-0')
    expect(slugNombre('José Ñúñez  (prueba)')).toBe('Jose_Nunez_prueba')
    expect(slugNombre('***')).toBe('Postulante')
    expect(validarEntrevista({ fecha: '2026-12-01', hora: '10:30' })).toEqual({})
    expect(validarInforme({ fecha: 'x', competencias: 'no' })).toHaveProperty('competencias')
  })

  it('mapea solicitudes sin entrevista ni informe', () => {
    const s = mapSolicitud({ id: '1', estado: 'Otra', created_at: new Date('2026-11-01T10:00:00Z') }, { conContacto: false })
    expect(s).toMatchObject({ entrevista: null, informe: null, estadoGeneral: 'Pendiente', fechaSolicitud: '2026-11-01' })
  })
})
