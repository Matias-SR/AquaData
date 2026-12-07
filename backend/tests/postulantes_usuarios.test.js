import { beforeAll, describe, expect, it } from 'vitest'
import { CLAVE, crearEntorno } from './helpers.js'

const candidato = {
  rut: '20.111.222-3', nombre: 'Ignacio Torres Gallardo', correo: 'ignacio.torres@ejemplo.cl', telefono: '+56 9 1111 2222',
  cargo: 'Operario de Planta', familiaCargo: 'Operario Calificado', origen: 'Interno', ubicacion: 'Planta Pargua', referido: true,
}

describe('Postulantes', () => {
  let entorno
  let analista
  beforeAll(async () => {
    entorno = await crearEntorno()
    analista = await entorno.como('analista')
    const { rutValido } = await import('../src/utils/validaciones.js')
    for (const dv of '0123456789K') if (rutValido(`20.111.222-${dv}`)) candidato.rut = `20.111.222-${dv}`
  })

  it('el Analista registra, consulta y edita candidatos', async () => {
    const creado = await analista.post('/api/postulantes').send({ ...candidato, rut: candidato.rut.replace(/\./g, '') })
    expect(creado.status).toBe(201)
    expect(creado.body.rut).toBe(candidato.rut)
    expect((await analista.get(`/api/postulantes/${creado.body.id}`)).body.nombre).toBe('Ignacio Torres Gallardo')
    const editado = await analista.put(`/api/postulantes/${creado.body.id}`).send({ ...candidato, ubicacion: 'Planta Calbuco' })
    expect(editado.body.ubicacion).toBe('Planta Calbuco')
    expect((await analista.put('/api/postulantes/00000000-0000-4000-8000-999999999999').send(candidato)).status).toBe(404)
  })

  it('no duplica el RUT y valida los campos', async () => {
    expect((await analista.post('/api/postulantes').send(candidato)).status).toBe(409)
    const invalido = await analista.post('/api/postulantes').send({ rut: '1-1' })
    expect(Object.keys(invalido.body.detalles)).toEqual(expect.arrayContaining(['rut', 'nombre', 'correo', 'telefono', 'cargo', 'familiaCargo', 'ubicacion', 'origen']))
  })

  it('el Evaluador ve solo los postulantes de sus solicitudes y Jefatura no accede', async () => {
    const evaluador = await entorno.como('evaluador')
    const lista = await evaluador.get('/api/postulantes')
    expect(lista.body).toHaveLength(6)
    const ajeno = (await analista.get('/api/postulantes')).body.find((p) => p.nombre === 'Ignacio Torres Gallardo')
    expect((await evaluador.get(`/api/postulantes/${ajeno.id}`)).status).toBe(403)
    expect((await evaluador.get(`/api/postulantes/${lista.body[0].id}`)).status).toBe(200)
    expect((await evaluador.post('/api/postulantes').send(candidato)).status).toBe(403)
    const jefatura = await entorno.como('jefatura')
    expect((await jefatura.get('/api/postulantes')).status).toBe(403)
    expect((await analista.get('/api/postulantes/00000000-0000-4000-8000-999999999999')).status).toBe(404)
  })
})

describe('Usuarios internos (Jefatura)', () => {
  let entorno
  let jefatura
  beforeAll(async () => {
    entorno = await crearEntorno()
    jefatura = await entorno.como('jefatura')
  })

  it('cualquier usuario interno consulta el directorio; solo Jefatura administra', async () => {
    const analista = await entorno.como('analista')
    const directorio = await analista.get('/api/usuarios/directorio')
    expect(directorio.body[0]).not.toHaveProperty('correo')
    expect((await analista.get('/api/usuarios')).status).toBe(403)
    expect((await jefatura.get('/api/usuarios')).body.length).toBeGreaterThanOrEqual(3)
  })

  it('crea usuarios con clave cifrada y permite cambiarla', async () => {
    const creado = await jefatura.post('/api/usuarios').send({ nombre: 'Nueva Analista', correo: 'Nueva@AquaChile.cl', rol: 'analista', password: CLAVE })
    expect(creado.status).toBe(201)
    expect(creado.body.correo).toBe('nueva@aquachile.cl')
    const { rows } = await entorno.db.query('select password_hash from perfiles where id = $1', [creado.body.id])
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/)
    expect((await jefatura.post('/api/usuarios').send({ nombre: 'Repetida', correo: 'nueva@aquachile.cl', rol: 'analista', password: CLAVE })).status).toBe(409)

    const editado = await jefatura.put(`/api/usuarios/${creado.body.id}`).send({ nombre: 'Nueva Analista 2', correo: 'nueva@aquachile.cl', rol: 'evaluador', password: 'OtraClave2026' })
    expect(editado.body).toMatchObject({ nombre: 'Nueva Analista 2', rol: 'evaluador' })
    const login = await entorno.api().post('/api/auth/login').send({ correo: 'nueva@aquachile.cl', password: 'OtraClave2026' })
    expect(login.status).toBe(200)
  })

  it('valida datos y protege la última cuenta de Jefatura', async () => {
    expect((await jefatura.post('/api/usuarios').send({ nombre: 'X', correo: 'y', rol: 'admin', password: '1' })).body.detalles).toHaveProperty('password')
    // Las cuentas internas deben usar el dominio corporativo @aquachile.cl.
    const externo = await jefatura.post('/api/usuarios').send({ nombre: 'Persona Externa', correo: 'persona@gmail.com', rol: 'analista', password: CLAVE })
    expect(externo.body.detalles.correo).toMatch(/@aquachile\.cl/)
    expect((await jefatura.put(`/api/usuarios/${jefatura.usuario.id}`).send({ nombre: 'Jefa', correo: 'jefatura@aquachile.cl', rol: 'analista', password: 'corta' })).status).toBe(400)
    expect((await jefatura.put(`/api/usuarios/${jefatura.usuario.id}`).send({ nombre: 'Jefa', correo: 'jefatura@aquachile.cl', rol: 'analista' })).status).toBe(409)
    expect((await jefatura.patch(`/api/usuarios/${jefatura.usuario.id}/activo`).send({ activo: false })).body.mensaje).toMatch(/propia/)
    expect((await jefatura.patch(`/api/usuarios/${jefatura.usuario.id}/activo`).send({ activo: 'no' })).status).toBe(400)
    expect((await jefatura.patch('/api/usuarios/00000000-0000-4000-8000-999999999999/activo').send({ activo: true })).status).toBe(404)
    expect((await jefatura.put('/api/usuarios/00000000-0000-4000-8000-999999999999').send({ nombre: 'Nadie Nadie', correo: 'nadie@aquachile.cl', rol: 'analista' })).status).toBe(404)
  })

  it('desactiva y reactiva usuarios', async () => {
    const analista = (await jefatura.get('/api/usuarios')).body.find((u) => u.correo === 'analista@aquachile.cl')
    expect((await jefatura.patch(`/api/usuarios/${analista.id}/activo`).send({ activo: false })).body.activo).toBe(false)
    expect((await jefatura.patch(`/api/usuarios/${analista.id}/activo`).send({ activo: true })).body.activo).toBe(true)
  })
})
