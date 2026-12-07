import { beforeAll, describe, expect, it } from 'vitest'
import jwt from 'jsonwebtoken'
import { CLAVE, SECRETO, crearEntorno } from './helpers.js'

describe('Autenticación con JWT', () => {
  let entorno
  beforeAll(async () => { entorno = await crearEntorno({ env: { MAX_INTENTOS_LOGIN: '50' } }) })

  it('inicia sesión, entrega un JWT firmado y deja la cookie httpOnly', async () => {
    const res = await entorno.api().post('/api/auth/login').send({ correo: 'ANALISTA@aquachile.cl', password: CLAVE })
    expect(res.status).toBe(200)
    expect(res.body.usuario).toMatchObject({ correo: 'analista@aquachile.cl', rol: 'analista' })
    const datos = jwt.verify(res.body.token, SECRETO)
    expect(datos.rol).toBe('analista')
    const cookie = res.headers['set-cookie'][0]
    expect(cookie).toMatch(/aquadata_sesion=/)
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Strict/)
  })

  it('rechaza credenciales incorrectas con el mismo mensaje', async () => {
    const malaClave = await entorno.api().post('/api/auth/login').send({ correo: 'analista@aquachile.cl', password: 'otra-clave' })
    const noExiste = await entorno.api().post('/api/auth/login').send({ correo: 'nadie@aquachile.cl', password: 'otra-clave' })
    expect(malaClave.status).toBe(401)
    expect(noExiste.status).toBe(401)
    expect(malaClave.body.mensaje).toBe(noExiste.body.mensaje)
  })

  it('valida los campos obligatorios del login', async () => {
    const res = await entorno.api().post('/api/auth/login').send({})
    expect(res.status).toBe(400)
    expect(res.body.detalles).toHaveProperty('correo')
    expect(res.body.detalles).toHaveProperty('password')
  })

  it('/auth/me responde con cookie o con Authorization: Bearer', async () => {
    const agente = await entorno.como('evaluador')
    expect((await agente.get('/api/auth/me')).body.usuario.rol).toBe('evaluador')
    const res = await entorno.api().get('/api/auth/me').set('Authorization', `Bearer ${agente.token}`)
    expect(res.status).toBe(200)
  })

  it('exige token en las rutas internas y rechaza tokens inválidos o vencidos', async () => {
    expect((await entorno.api().get('/api/solicitudes')).status).toBe(401)
    const invalido = await entorno.api().get('/api/solicitudes').set('Authorization', 'Bearer abc.def.ghi')
    expect(invalido.status).toBe(401)
    expect(invalido.body.mensaje).toMatch(/no es válido/)
    const vencido = jwt.sign({ sub: 'x' }, SECRETO, { expiresIn: -10, issuer: 'aquadata-api', audience: 'aquadata-web' })
    const res = await entorno.api().get('/api/solicitudes').set('Authorization', `Bearer ${vencido}`)
    expect(res.body.mensaje).toMatch(/expiró/)
  })

  it('un usuario desactivado no puede entrar ni usar su token', async () => {
    const agente = await entorno.como('jefatura')
    const { rows } = await entorno.db.query(
      "insert into perfiles (nombre, correo, rol, activo, password_hash) select 'Temporal', 'temporal@aquachile.cl', 'analista', true, password_hash from perfiles where correo = 'analista@aquachile.cl' returning id")
    const login = await entorno.api().post('/api/auth/login').send({ correo: 'temporal@aquachile.cl', password: CLAVE })
    expect(login.status).toBe(200)
    await agente.patch(`/api/usuarios/${rows[0].id}/activo`).send({ activo: false })
    const conToken = await entorno.api().get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`)
    expect(conToken.status).toBe(401)
    const denuevo = await entorno.api().post('/api/auth/login').send({ correo: 'temporal@aquachile.cl', password: CLAVE })
    expect(denuevo.body.mensaje).toMatch(/desactivado/)
  })

  it('cierra sesión borrando la cookie', async () => {
    const res = await entorno.api().post('/api/auth/logout')
    expect(res.status).toBe(204)
    expect(res.headers['set-cookie'][0]).toMatch(/aquadata_sesion=;/)
  })
})

describe('Límite de intentos de login', () => {
  it('responde 429 al superar el máximo', async () => {
    const entorno = await crearEntorno({ env: { MAX_INTENTOS_LOGIN: '2' } })
    const intento = () => entorno.api().post('/api/auth/login').send({ correo: 'x@aquachile.cl', password: 'y' })
    await intento()
    // Un login correcto reinicia el contador: los usuarios legítimos no quedan bloqueados.
    await entorno.api().post('/api/auth/login').send({ correo: 'analista@aquachile.cl', password: CLAVE })
    await intento()
    await intento()
    const res = await intento()
    expect(res.status).toBe(429)
    expect(res.body.codigo).toBe('DEMASIADOS_INTENTOS')
  })
})
